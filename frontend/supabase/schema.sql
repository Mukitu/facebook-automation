-- =====================================================================
-- SellMind AI — Supabase Database Schema
-- =====================================================================
-- Run this in Supabase SQL editor to provision the production DB.
-- All tables have RLS enabled and policies for the owning user.
-- =====================================================================

-- Required extensions ----------------------------------------------------
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- Helper: get current authenticated user --------------------------------
create or replace function public.current_user_id()
returns uuid
language sql stable
as $$
  select auth.uid();
$$;

-- =====================================================================
-- 1) profiles
-- =====================================================================
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  email       text,
  avatar_url  text,
  company     text,
  phone       text,
  timezone    text default 'UTC',
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);
alter table public.profiles enable row level security;
create policy "profiles_select_own" on public.profiles
  for select using (id = public.current_user_id());
create policy "profiles_update_own" on public.profiles
  for update using (id = public.current_user_id());
create policy "profiles_insert_own" on public.profiles
  for insert with check (id = public.current_user_id());

-- =====================================================================
-- 2) subscriptions
-- =====================================================================
create table if not exists public.subscriptions (
  id                   uuid primary key default uuid_generate_v4(),
  user_id              uuid not null references auth.users(id) on delete cascade,
  plan                 text not null default 'free',  -- free | pro | business
  status               text not null default 'active',
  current_period_start timestamptz,
  current_period_end   timestamptz,
  cancel_at_period_end boolean default false,
  payment_provider     text,                            -- stripe | paypal | manual
  provider_customer_id text,
  provider_sub_id      text,
  created_at           timestamptz default now(),
  updated_at           timestamptz default now()
);
alter table public.subscriptions enable row level security;
create policy "subs_select_own" on public.subscriptions
  for select using (user_id = public.current_user_id());
create policy "subs_all_own" on public.subscriptions
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());

-- =====================================================================
-- 3) facebook_pages
-- =====================================================================
create table if not exists public.facebook_pages (
  id                  uuid primary key default uuid_generate_v4(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  page_id             text not null,
  page_name           text not null,
  page_avatar         text,
  page_access_token   text,
  webhook_verified    boolean default false,
  ai_enabled          boolean default true,
  auto_reply_comments boolean default true,
  auto_reply_messages boolean default true,
  connected_at        timestamptz default now(),
  created_at          timestamptz default now(),
  updated_at          timestamptz default now(),
  unique (user_id, page_id)
);
alter table public.facebook_pages enable row level security;
create policy "fb_pages_all_own" on public.facebook_pages
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());

-- =====================================================================
-- 4) products
-- =====================================================================
create table if not exists public.products (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  sku         text,
  price       numeric(12, 2) default 0,
  currency    text default 'USD',
  stock       int default 0,
  description text,
  image_url   text,
  status      text default 'active',  -- active | draft | archived
  metadata    jsonb default '{}'::jsonb,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);
alter table public.products enable row level security;
create policy "products_all_own" on public.products
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());
create index if not exists products_user_idx on public.products(user_id);
create index if not exists products_status_idx on public.products(user_id, status);

-- =====================================================================
-- 5) faq
-- =====================================================================
create table if not exists public.faq (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  question   text not null,
  answer     text not null,
  category   text,
  is_active  boolean default true,
  sort_order int default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.faq enable row level security;
create policy "faq_all_own" on public.faq
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());
create index if not exists faq_user_idx on public.faq(user_id);

-- =====================================================================
-- 6) knowledge
-- =====================================================================
create table if not exists public.knowledge (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  title      text not null,
  content    text not null,
  source     text default 'manual',  -- manual | url | file
  tags       text[] default '{}',
  is_active  boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.knowledge enable row level security;
create policy "knowledge_all_own" on public.knowledge
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());
create index if not exists knowledge_user_idx on public.knowledge(user_id);

-- =====================================================================
-- 7) scheduled_posts
-- =====================================================================
create table if not exists public.scheduled_posts (
  id            uuid primary key default uuid_generate_v4(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  page_id       uuid references public.facebook_pages(id) on delete cascade,
  title         text,
  content       text not null,
  media_urls    text[] default '{}',
  scheduled_at  timestamptz not null,
  status        text default 'pending',  -- pending | published | failed | cancelled
  error_message text,
  published_at  timestamptz,
  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);
alter table public.scheduled_posts enable row level security;
create policy "posts_all_own" on public.scheduled_posts
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());
create index if not exists posts_scheduled_idx on public.scheduled_posts(user_id, scheduled_at);

-- =====================================================================
-- 8) messages
-- =====================================================================
create table if not exists public.messages (
  id              uuid primary key default uuid_generate_v4(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  page_id         uuid references public.facebook_pages(id) on delete set null,
  sender_id       text,
  sender_name     text,
  direction       text not null,  -- inbound | outbound
  content         text not null,
  is_ai_generated boolean default false,
  status          text default 'delivered',  -- delivered | read | failed
  created_at      timestamptz default now()
);
alter table public.messages enable row level security;
create policy "messages_all_own" on public.messages
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());
create index if not exists messages_user_idx on public.messages(user_id, created_at desc);

-- =====================================================================
-- 9) comments
-- =====================================================================
create table if not exists public.comments (
  id              uuid primary key default uuid_generate_v4(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  page_id         uuid references public.facebook_pages(id) on delete set null,
  post_id         text,
  comment_id      text,
  author_name     text,
  author_id       text,
  content         text not null,
  is_ai_replied   boolean default false,
  status          text default 'open',  -- open | replied | hidden
  created_at      timestamptz default now()
);
alter table public.comments enable row level security;
create policy "comments_all_own" on public.comments
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());
create index if not exists comments_user_idx on public.comments(user_id, created_at desc);

-- =====================================================================
-- 10) reply_logs
-- =====================================================================
create table if not exists public.reply_logs (
  id            uuid primary key default uuid_generate_v4(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  page_id       uuid references public.facebook_pages(id) on delete set null,
  source        text not null,    -- message | comment
  source_id     text,
  ai_model      text,             -- gemini | groq
  prompt        text,
  reply        text not null,
  tokens_used   int default 0,
  latency_ms    int default 0,
  status        text default 'success', -- success | failed
  error         text,
  created_at    timestamptz default now()
);
alter table public.reply_logs enable row level security;
create policy "reply_logs_all_own" on public.reply_logs
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());
create index if not exists reply_logs_user_idx on public.reply_logs(user_id, created_at desc);

-- =====================================================================
-- 11) analytics
-- =====================================================================
create table if not exists public.analytics (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  metric      text not null,   -- messages | comments | replies | revenue
  value       numeric(14, 2) default 0,
  dimensions  jsonb default '{}'::jsonb,
  recorded_at date default current_date,
  created_at  timestamptz default now()
);
alter table public.analytics enable row level security;
create policy "analytics_all_own" on public.analytics
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());
create index if not exists analytics_user_idx on public.analytics(user_id, recorded_at desc);

-- =====================================================================
-- 12) activity_logs
-- =====================================================================
create table if not exists public.activity_logs (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  action     text not null,
  entity     text,
  entity_id  text,
  metadata   jsonb default '{}'::jsonb,
  ip_address text,
  created_at timestamptz default now()
);
alter table public.activity_logs enable row level security;
create policy "activity_logs_all_own" on public.activity_logs
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());
create index if not exists activity_user_idx on public.activity_logs(user_id, created_at desc);

-- =====================================================================
-- updated_at trigger
-- =====================================================================
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  for t in select unnest(array[
    'profiles','subscriptions','facebook_pages','products','faq',
    'knowledge','scheduled_posts'
  ])
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I
       for each row execute function public.tg_set_updated_at()', t);
  end loop;
end $$;

-- =====================================================================
-- Auto-create a profile on signup
-- =====================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;

  insert into public.subscriptions (user_id, plan, status)
  values (new.id, 'free', 'active')
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
