# Install — Local development

This guide gets SellMind AI running on your laptop in under 15 minutes.

## 1. Prerequisites

| Tool | Version | Why |
| --- | --- | --- |
| Node.js | 20.x or newer | Next.js 15 + Vercel runtime |
| npm | 10+ (or pnpm/yarn) | dependency manager |
| Supabase account | free tier is enough | Auth + Postgres + Storage |
| Facebook / Meta app | free | Graph API + webhooks |
| Gemini API key | free tier | primary AI provider |
| Groq API key | free tier | free fallback provider |

> Skip Meta / AI setup for the first run — the app boots without them, you simply can't use the corresponding features yet.

## 2. Clone & install

```bash
git clone <your-repo-url> sellmind
cd sellmind/frontend
npm install
```

## 3. Configure environment

```bash
cp .env.example .env.local
```

Open `.env.local` and fill in the values below. Anything you don't have yet can stay blank — the app will boot, but related features will be disabled.

| Variable | Where to get it |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same place |
| `SUPABASE_SERVICE_ROLE_KEY` | same place — never expose this in the browser |
| `FB_APP_ID` / `FB_APP_SECRET` | developers.facebook.com → your app → Settings → Basic |
| `FB_VERIFY_TOKEN` | any random string you choose (paste the same into the Webhook page) |
| `FB_OAUTH_REDIRECT_URI` | `http://localhost:3000/api/facebook/oauth/callback` |
| `GEMINI_API_KEY` | aistudio.google.com/app/apikey |
| `GROQ_API_KEY` | console.groq.com/keys |
| `APP_SECRET` | run `openssl rand -base64 48` |
| `CRON_SECRET` | any long random string |

> **Tip:** the app falls back to harmless placeholder Supabase values during `next build` so the production build never fails just because envs are missing. The real values are always used at runtime.

## 4. Provision the database

See [SUPABASE_SETUP.md](./SUPABASE_SETUP.md). Run the three migrations in order from the Supabase SQL editor:

1. `supabase/schema.sql` (base tables, RLS, current_user_id helper)
2. `supabase/migrations/2026-07-06-automation.sql` (AI engine + RLS)
3. `supabase/migrations/2026-07-06-scheduler-billing.sql` (scheduler + billing)
4. `supabase/migrations/2026-07-06-seed.sql` (indexes, storage bucket; demo seed is off by default)

## 5. Start the dev server

```bash
npm run dev
```

Open <http://localhost:3000>. Sign up, check your email, and start exploring the dashboard.

## 6. Optional: enable the scheduler

The post scheduler needs a cron pinger. In another terminal:

```bash
curl -X POST http://localhost:3000/api/scheduler/tick \
  -H "x-cron-secret: $CRON_SECRET"
```

Or use a service like [cron-job.org](https://cron-job.org) to hit it every minute. Production deployments on Vercel use `vercel.json` to wire the same endpoint.

## 7. Optional: enable Facebook webhooks

See [FACEBOOK_SETUP.md](./FACEBOOK_SETUP.md). Set the callback URL to `https://<your-domain>/api/facebook/webhook` and the verify token to whatever you put in `FB_VERIFY_TOKEN`. Subscribe to `messages`, `messaging_postbacks`, `comments` and `feed`.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Your project's URL and API key are required` at build | Fill `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local` |
| Login redirects in a loop | Make sure the Supabase URL in `.env.local` matches the project in `Site URL` / `Additional redirect URLs` |
| Messenger reply not sending | Check `page_access_token` is populated in `facebook_pages`; verify token decryption works (set `APP_SECRET`) |
| Gemini 400 | The key is invalid or restricted; re-create at aistudio.google.com |
| Webhook 403 | `FB_VERIFY_TOKEN` doesn't match the value in the Meta dashboard |
| Scheduler posts never publish | The cron hasn't been called; check `CRON_SECRET` and visit `/api/scheduler/tick` manually |
