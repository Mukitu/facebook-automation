# Supabase setup

This guide provisions the Postgres database, RLS, storage, and auth that SellMind AI depends on. Estimated time: 10 minutes.

## 1. Create a project

1. Sign in to <https://supabase.com/dashboard>.
2. Click **New project**.
3. Choose a name (e.g. `sellmind-prod`), a strong database password, and a region close to your users.
4. Wait ~2 minutes for provisioning.
5. Once ready, go to **Project Settings → API** and copy:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (server-side only)

## 2. Run the migrations

The SQL is split into four files. Run them in order in the **SQL editor** (Project → SQL → New query):

1. `supabase/schema.sql` — base tables, RLS, the `current_user_id()` helper
2. `supabase/migrations/2026-07-06-automation.sql` — AI engine (ai_settings, conversations, comments_queue)
3. `supabase/migrations/2026-07-06-scheduler-billing.sql` — scheduler recurrence fields, post_publish_log, billing_events, analytics_daily
4. `supabase/migrations/2026-07-06-seed.sql` — extra indexes, the `product-images` storage bucket, RLS for the bucket

> Each file is idempotent (`create … if not exists`, `add column if not exists`). Running them twice is safe.

## 3. Create the storage bucket

If step 4 didn't run for any reason, create the bucket manually:

1. **Storage → New bucket**
2. Name: `product-images`
3. Public: **yes** (URLs are embedded in Facebook posts)
4. File size limit: 10 MB
5. Allowed MIME types: `image/png, image/jpeg, image/webp, image/avif, image/gif`

Then add the four RLS policies from `2026-07-06-seed.sql` (they grant `read` to everyone, `write/update/delete` only to the file owner based on the path prefix `userId/`).

## 4. Configure auth

### Email

By default Supabase requires email confirmation. To allow immediate sign-in:

- **Authentication → Providers → Email** → toggle off **Confirm email** for development.
- For production, leave it on so users verify their address.

### Redirect URLs

In **Authentication → URL Configuration** add:

- `https://<your-domain>/auth/callback`
- `https://<your-domain>/login`
- `https://<your-domain>/dashboard`
- `http://localhost:3000/**` (dev)

### (Optional) OAuth providers

SellMind AI is email-first. If you want to add Google/GitHub login:

- **Authentication → Providers → Google** → paste OAuth client ID + secret.
- The login form already supports adding more providers in `app/(auth)/login/login-form.tsx`.

## 5. Verify RLS

Every public table has `enable row level security` and a `using (user_id = public.current_user_id())` policy. To verify in the SQL editor:

```sql
select schemaname, tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
```

You should see `rowsecurity = true` for every table.

## 6. Verify the helper

```sql
select public.current_user_id();
```

This returns `null` when called from an anon session, and the auth.uid() value when authenticated. The RLS policies depend on it.

## 7. Seed data (optional, dev only)

If you want a quick demo dataset:

```sql
set app.seed_demo = 'on';
\i supabase/migrations/2026-07-06-seed.sql
```

This creates a fake user (id `00000000-0000-0000-0000-000000000001`), a `pro` subscription, three products, three FAQ entries and the five reserved policies.

## 8. Backups

Supabase Pro plans include daily backups. For Free tier, schedule your own:

```bash
pg_dump "$DATABASE_URL" --no-owner --schema=public > backup-$(date +%F).sql
```

Replace `$DATABASE_URL` with the **Direct connection** string from Project Settings → Database.

## 9. Resetting

To wipe a project during dev:

1. SQL editor → drop everything:

   ```sql
   drop schema public cascade;
   create schema public;
   grant all on schema public to postgres;
   grant all on schema public to anon, authenticated, service_role;
   ```

2. Re-run all four migrations.
