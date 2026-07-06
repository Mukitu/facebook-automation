# Deployment

SellMind AI is a standard Next.js 15 application. It can be deployed to any platform that supports Node 20+ and edge functions. This guide covers Vercel (recommended), Netlify, and a brief note on InfinityFree.

> Before deploying, complete [INSTALL.md](./INSTALL.md) locally so you know the build works.

## 1. Vercel (recommended)

Vercel is what we ship to. It runs the Next.js runtime, gives us cron jobs for the scheduler, and manages preview deployments per branch.

### One-time setup

1. Push the `frontend/` directory to a Git repository (GitHub/GitLab/Bitbucket).
2. Visit <https://vercel.com/new> and import the repo.
3. Set the **Root Directory** to `frontend`.
4. Framework preset: **Next.js**.
5. Build command: `next build` (default).
6. Output directory: `.next` (default).
7. Install command: `npm install` (default).

### Environment variables

In the Vercel dashboard → Project → Settings → Environment Variables, add the variables from `.env.example`. **Do not** paste the dev `.env.local` — use production values:

- `NEXT_PUBLIC_APP_URL` → `https://<your-deployment>.vercel.app`
- All Supabase + Facebook + AI keys
- `APP_SECRET` and `CRON_SECRET` → strong random values

> Set `Environment` to **Production** for the live deployment, and **Preview** for staging/branch URLs.

### Cron (scheduler)

`vercel.json` at the project root configures the scheduler cron to hit `/api/scheduler/tick` every minute with the `CRON_SECRET` header. No further configuration is required.

### Deploy

Click **Deploy**. The first build runs `npm run build`. Each `git push` to the main branch deploys a new production build; every PR gets a preview URL.

### Custom domain

Vercel → Project → Settings → Domains → Add. Update your DNS as instructed. Then:

- Set `NEXT_PUBLIC_APP_URL` to the new domain.
- Update `FB_OAUTH_REDIRECT_URI` in Meta + the env var.

## 2. Netlify

`netlify.toml` is included at the project root. It installs the official Netlify Next.js plugin and sets the same security headers as Vercel.

### Setup

1. Push to Git.
2. New site from Git → choose the repo.
3. **Base directory:** `frontend`
4. **Build command:** `npm run build`
5. **Publish directory:** leave blank (the Netlify plugin handles it)
6. **Functions directory:** leave blank
7. Add the same env vars as Vercel in Site settings → Environment variables.

### Cron

Netlify doesn't have cron, so use an external service:

- <https://cron-job.org> (free) or <https://easycron.com>
- Endpoint: `https://<your-site>.netlify.app/api/scheduler/tick`
- Method: `POST`
- Header: `x-cron-secret: <your CRON_SECRET>`
- Schedule: every minute (`* * * * *`)

## 3. InfinityFree (static-only)

**InfinityFree does not support long-running Node servers or the App Router runtime** required by SellMind AI. You can still host the **marketing landing page** (which is mostly static) by:

1. Running `npm run build`.
2. Uploading the contents of `.next/static` and `public/` to `htdocs/` via FTP.
3. Re-creating the marketing-only HTML yourself in a static template (the current implementation uses RSC + cookies for the auth flow and won't work without Node).

For the **full app** (auth, dashboard, API) use Vercel or Netlify. Both have generous free tiers.

## 4. Self-hosted (Node)

Any VM with Node 20+ works.

```bash
git clone <your-repo> /opt/sellmind
cd /opt/sellmind/frontend
npm install --production
npm run build
NODE_ENV=production npm run start
```

Put nginx in front as a reverse proxy and use PM2 for process supervision:

```bash
npm i -g pm2
pm2 start "npm run start" --name sellmind
pm2 save
pm2 startup
```

For the scheduler cron, install a system crontab:

```cron
* * * * * curl -fsS -X POST -H "x-cron-secret: $CRON_SECRET" https://your-domain.com/api/scheduler/tick
```

## 5. Post-deploy checklist

- [ ] App URL set in env (`NEXT_PUBLIC_APP_URL`)
- [ ] Facebook OAuth callback URL updated in Meta + env
- [ ] Facebook webhook URL set in Meta; verify token matches `FB_VERIFY_TOKEN`
- [ ] Cron hitting `/api/scheduler/tick` every minute
- [ ] At least one AI provider key configured (`GEMINI_API_KEY` or `GROQ_API_KEY`)
- [ ] `APP_SECRET` set to a long random value (token encryption)
- [ ] SMTP / auth redirect URLs configured in Supabase for your production domain
- [ ] Storage bucket `product-images` created (run `supabase/migrations/2026-07-06-seed.sql`)
- [ ] Custom domain HTTPS active
- [ ] Cron logs clean (no 5xx)

## 6. Observability

The app emits structured JSON logs to `stdout` (via `lib/security/logger`). Pipe to any aggregator:

```bash
npm run start | tee -a /var/log/sellmind/app.log
```

For Vercel, logs are visible in the dashboard. For Netlify, use the Functions log.
