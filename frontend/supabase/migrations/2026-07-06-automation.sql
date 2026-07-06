-- =====================================================================
-- SellMind AI — Automation engine migrations
-- Run after the base schema.sql
-- =====================================================================

-- ai_settings: per-user AI configuration. Independent from profiles so
-- we can keep tight RLS and add fields freely.
create table if not exists public.ai_settings (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  business_name    text,
  business_description text,
  language         text default 'en',
  tone             text default 'friendly',
  emoji_enabled    boolean default true,
  business_hours   jsonb default '{"enabled": false, "tz": "UTC", "schedule": []}'::jsonb,
  holiday_mode     boolean default false,
  holiday_message  text,
  auto_reply_messenger boolean default true,
  auto_reply_comments  boolean default true,
  fallback_message text default 'Thanks! A teammate will reply shortly.',
  reply_delay_ms   int default 1200,
  typing_indicator boolean default true,
  human_handoff_keywords text[] default '{}',
  min_confidence   numeric(4, 2) default 0.55,
  updated_at       timestamptz default now()
);
alter table public.ai_settings enable row level security;
create policy "ai_settings_all_own" on public.ai_settings
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());

drop trigger if exists ai_settings_updated on public.ai_settings;
create trigger ai_settings_updated
  before update on public.ai_settings
  for each row execute function public.tg_set_updated_at();

-- auto-create ai_settings on signup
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

  insert into public.ai_settings (user_id)
  values (new.id)
  on conflict do nothing;
  return new;
end;
$$;

-- conversation memory (sender-scoped per page)
create table if not exists public.conversations (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  page_id     uuid not null references public.facebook_pages(id) on delete cascade,
  sender_id   text not null,
  sender_name text,
  role        text not null,        -- user | assistant | system
  content     text not null,
  created_at  timestamptz default now()
);
create index if not exists conversations_lookup_idx
  on public.conversations(user_id, page_id, sender_id, created_at desc);
alter table public.conversations enable row level security;
create policy "conversations_all_own" on public.conversations
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());

-- dedup index for inbound messages
create unique index if not exists messages_dedup_idx
  on public.messages(page_id, sender_id, content, created_at);

-- comment approval queue
create table if not exists public.comments_queue (
  id           uuid primary key default uuid_generate_v4(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  page_id      uuid references public.facebook_pages(id) on delete cascade,
  comment_id   text not null,
  post_id      text,
  author_id    text,
  author_name  text,
  content      text not null,
  ai_suggested text,
  confidence   numeric(4, 2),
  status       text default 'pending',     -- pending | approved | rejected | sent
  created_at   timestamptz default now(),
  updated_at   timestamptz default now(),
  unique (page_id, comment_id)
);
alter table public.comments_queue enable row level security;
create policy "comments_queue_all_own" on public.comments_queue
  for all using (user_id = public.current_user_id()) with check (user_id = public.current_user_id());
create index if not exists comments_queue_status_idx
  on public.comments_queue(user_id, status, created_at desc);

drop trigger if exists comments_queue_updated on public.comments_queue;
create trigger comments_queue_updated
  before update on public.comments_queue
  for each row execute function public.tg_set_updated_at();

-- refresh tokens tracking (for encrypted refresh)
alter table public.facebook_pages
  add column if not exists token_iv text,
  add column if not exists token_ciphertext text,
  add column if not exists token_auth_tag text,
  add column if not exists token_expires_at timestamptz,
  add column if not exists comments_auto_mode text default 'auto', -- auto | manual
  add column if not exists comments_cooldown_seconds int default 60,
  add column if not exists spam_filter_enabled boolean default true;
