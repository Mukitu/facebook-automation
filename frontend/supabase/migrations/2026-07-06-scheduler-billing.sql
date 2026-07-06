-- =====================================================================
-- SellMind AI — Production extensions
-- Run after base schema + automation migration
-- =====================================================================

-- ── Products extensions ─────────────────────────────────────────────
alter table public.products
  add column if not exists category text,
  add column if not exists tags text[] default '{}',
  add column if not exists compare_at_price numeric(12, 2),
  add column if not exists weight numeric(10, 3),
  add column if not exists barcode text,
  add column if not exists low_stock_threshold int default 5;
create index if not exists products_category_idx
  on public.products(user_id, category);

-- ── FAQ extensions ──────────────────────────────────────────────────
alter table public.faq
  add column if not exists tags text[] default '{}',
  add column if not exists priority int default 0;
create index if not exists faq_category_idx
  on public.faq(user_id, category);

-- ── Knowledge extensions ───────────────────────────────────────────
alter table public.knowledge
  add column if not exists category text default 'general',
  add column if not exists priority int default 0;
create index if not exists knowledge_category_idx
  on public.knowledge(user_id, category);

-- Store info, shipping, return, payment knowledge is rendered as
-- "knowledge" rows with reserved category values. Reserved categories:
--   store_info, shipping, returns, payments, business_hours, custom

-- ── Scheduled posts extensions ──────────────────────────────────────
alter table public.scheduled_posts
  add column if not exists recurrence text default 'one_time',  -- one_time | daily | weekly | monthly
  add column if not exists recurrence_days int[] default '{}',  -- 0..6 for weekly, day-of-month for monthly
  add column if not exists recurrence_end timestamptz,
  add column if not exists is_paused boolean default false,
  add column if not exists is_draft boolean default false,
  add column if not exists retry_count int default 0,
  add column if not exists max_retries int default 3,
  add column if not exists next_run_at timestamptz,
  add column if not exists last_run_at timestamptz,
  add column if not exists last_error text,
  add column if not exists timezone text default 'UTC';

create index if not exists posts_pending_idx
  on public.scheduled_posts(status, is_paused, next_run_at);
create index if not exists posts_user_status_idx
  on public.scheduled_posts(user_id, status, scheduled_at);

-- ── Publishing history ─────────────────────────────────────────────
create table if not exists public.post_publish_log (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  post_id     uuid references public.scheduled_posts(id) on delete cascade,
  page_id     uuid references public.facebook_pages(id) on delete set null,
  status      text not null,        -- published | failed
  error       text,
  response    jsonb default '{}'::jsonb,
  published_at timestamptz default now()
);
alter table public.post_publish_log enable row level security;
create policy "publish_log_all_own" on public.post_publish_log
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());
create index if not exists publish_log_user_idx
  on public.post_publish_log(user_id, published_at desc);

-- ── Subscription / billing extensions ──────────────────────────────
alter table public.subscriptions
  add column if not exists period_start timestamptz,
  add column if not exists period_end timestamptz,
  add column if not exists cancel_at timestamptz,
  add column if not exists trial_ends_at timestamptz,
  add column if not exists features jsonb default '{}'::jsonb;

-- billing events
create table if not exists public.billing_events (
  id            uuid primary key default uuid_generate_v4(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  type          text not null,   -- created | renewed | cancelled | refunded | upgrade | downgrade
  plan          text,
  amount        numeric(12, 2) default 0,
  currency      text default 'USD',
  invoice_id    text,
  metadata      jsonb default '{}'::jsonb,
  occurred_at   timestamptz default now()
);
alter table public.billing_events enable row level security;
create policy "billing_events_all_own" on public.billing_events
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());
create index if not exists billing_events_user_idx
  on public.billing_events(user_id, occurred_at desc);

-- ── Analytics aggregates cache ─────────────────────────────────────
-- Daily metric rollups for fast dashboard reads
create table if not exists public.analytics_daily (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  day         date not null,
  messages    int default 0,
  comments    int default 0,
  ai_replies  int default 0,
  handoffs    int default 0,
  orders      int default 0,
  revenue     numeric(14, 2) default 0,
  latency_ms  int default 0,
  unique (user_id, day)
);
alter table public.analytics_daily enable row level security;
create policy "analytics_daily_all_own" on public.analytics_daily
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());
create index if not exists analytics_daily_user_day_idx
  on public.analytics_daily(user_id, day desc);

-- ── Storage bucket (run via dashboard or supabase-js storage API) ──
-- Create bucket "product-images" public so URLs can be embedded in FB posts.
-- This is intentionally a comment; create the bucket in the Supabase UI.
