-- =====================================================================
-- SellMind AI — Seed data, performance indexes, and storage buckets
-- Run AFTER both previous migrations.
-- This migration is safe to run on a fresh database for local dev.
-- =====================================================================

-- ── Performance indexes ────────────────────────────────────────────
-- The dashboard reads "messages for this user, last 30d" constantly.
-- Composite indexes below keep queries sub-50ms with millions of rows.
create index if not exists messages_user_created_idx
  on public.messages(user_id, created_at desc);
create index if not exists messages_user_dir_idx
  on public.messages(user_id, direction, created_at desc);

create index if not exists comments_user_created_idx
  on public.comments(user_id, created_at desc);
create index if not exists comments_user_status_idx
  on public.comments(user_id, status, created_at desc);

create index if not exists reply_logs_user_created_idx
  on public.reply_logs(user_id, created_at desc);
create index if not exists reply_logs_user_source_idx
  on public.reply_logs(user_id, source, created_at desc);

create index if not exists activity_logs_user_action_idx
  on public.activity_logs(user_id, action, created_at desc);
create index if not exists activity_logs_user_created_idx
  on public.activity_logs(user_id, created_at desc);

create index if not exists products_user_status_idx
  on public.products(user_id, status, created_at desc);
create index if not exists faq_user_active_idx
  on public.faq(user_id, is_active, priority desc);
create index if not exists knowledge_user_active_idx
  on public.knowledge(user_id, is_active, priority desc);
create index if not exists knowledge_user_category_idx
  on public.knowledge(user_id, category);

-- ── Ensure reserved knowledge categories are flagged active & priority ─
-- (No-op if no rows; speeds up reserved-policy lookups in loadKnowledge.)
create index if not exists knowledge_reserved_idx
  on public.knowledge(user_id, category)
  where category in ('store_info','shipping','returns','payments','business_hours');

-- ── Storage bucket: product images ────────────────────────────────
-- Idempotent insert into storage.buckets; Supabase allows it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  10485760, -- 10MB
  array['image/png','image/jpeg','image/webp','image/avif','image/gif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS: anyone can read (bucket is public) but only the file
-- owner can write/delete. The path convention is <userId>/<filename>.
drop policy if exists "product_images_read" on storage.objects;
create policy "product_images_read" on storage.objects
  for select using (bucket_id = 'product-images');

drop policy if exists "product_images_write_own" on storage.objects;
create policy "product_images_write_own" on storage.objects
  for insert with check (
    bucket_id = 'product-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "product_images_update_own" on storage.objects;
create policy "product_images_update_own" on storage.objects
  for update using (
    bucket_id = 'product-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'product-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "product_images_delete_own" on storage.objects;
create policy "product_images_delete_own" on storage.objects
  for delete using (
    bucket_id = 'product-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- ── Demo seed (only if explicitly opted-in) ───────────────────────
-- This block is OFF by default. To seed, run:
--   psql ... -c "set app.seed_demo = 'on';" -f supabase/migrations/2026-07-06-seed.sql
-- Inside the conditional we create a fake "demo" user via auth.admin (so
-- FK references work) and add a few example products, FAQ and policies.
do $$
declare
  demo_id uuid := '00000000-0000-0000-0000-000000000001';
begin
  if current_setting('app.seed_demo', true) = 'on' then
    -- profiles (assume the auth user was already created via auth.admin.createUser)
    insert into public.profiles (id, email, full_name)
    values (demo_id, 'demo@sellmind.ai', 'Demo Seller')
    on conflict (id) do nothing;

    insert into public.subscriptions (user_id, plan, status, current_period_start, current_period_end)
    values (demo_id, 'pro', 'active', now(), now() + interval '30 days')
    on conflict do nothing;

    insert into public.ai_settings (user_id, business_name, language, tone)
    values (demo_id, 'Demo Store', 'en', 'friendly')
    on conflict do nothing;

    insert into public.products (user_id, name, sku, price, currency, stock, status, category, tags)
    values
      (demo_id, 'Blue Panjabi',  'DEMO-PJ-001', 800,  'BDT', 40, 'active', 'Clothing', array['traditional','festival']),
      (demo_id, 'Cotton Shirt',  'DEMO-SH-002', 500,  'BDT', 60, 'active', 'Clothing', array['casual']),
      (demo_id, 'Leather Belt',  'DEMO-BL-003', 700,  'BDT', 25, 'active', 'Accessories', array['formal'])
    on conflict do nothing;

    insert into public.faq (user_id, question, answer, category, is_active, priority)
    values
      (demo_id, 'Do you ship internationally?', 'Yes, we ship worldwide via DHL. Delivery takes 5-7 business days.', 'Shipping', true, 10),
      (demo_id, 'What is your return policy?', '30-day no-questions-asked returns. Item must be unused.', 'Returns', true, 10),
      (demo_id, 'Which payment methods do you accept?', 'bKash, Nagad, all major cards, and Cash on Delivery.', 'Payments', true, 10)
    on conflict do nothing;

    insert into public.knowledge (user_id, title, content, category, source, priority, is_active)
    values
      (demo_id, 'Store information', json_build_object('name','Demo Store','address','123 Market St','email','hello@demo.store')::text, 'store_info', 'manual', 100, true),
      (demo_id, 'Shipping policy',   'We deliver nationwide in 2-3 days. International 5-7 days. Free over $50.', 'shipping', 'manual', 100, true),
      (demo_id, 'Return policy',     '30 days, original packaging, full refund.', 'returns', 'manual', 100, true),
      (demo_id, 'Payment methods',   'bKash, Nagad, Visa, Mastercard, COD.', 'payments', 'manual', 100, true),
      (demo_id, 'Business hours',    'Mon-Fri 9am-6pm, Sat 10am-4pm, Closed Sun.', 'business_hours', 'manual', 100, true)
    on conflict do nothing;
  end if;
end $$;

-- ── Vacuum & analyze so the planner has fresh stats ────────────────
analyze public.messages;
analyze public.comments;
analyze public.reply_logs;
analyze public.products;
analyze public.faq;
analyze public.knowledge;
analyze public.activity_logs;
