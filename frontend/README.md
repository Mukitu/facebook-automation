# SellMind AI

> AI-powered Facebook business automation — reply to messages & comments, schedule posts, sell on autopilot.

SellMind AI is a production-grade SaaS that turns your Facebook page into a 24/7 salesperson. It connects to the Messenger + Comments APIs, ships an LLM-trained reply engine backed by your products, FAQ and policies, schedules posts, and unlocks analytics + billing for the whole funnel.

- **Stack:** Next.js 15 (App Router, RSC), TypeScript, Tailwind, Recharts, Framer Motion, Supabase, Facebook Graph v19, Gemini / Groq.
- **Database:** Postgres with Row Level Security on every table.
- **Deployment:** Vercel, Netlify, or any Node 20+ host.

## Features

| Area | What you get |
| --- | --- |
| Auth | Email/password, email verification, password reset, session refresh |
| Dashboard | Sidebar, topbar, dark mode, notifications, user menu |
| Facebook | Multi-page OAuth, encrypted long-lived tokens, page-level AI toggles, webhook verification (HMAC-SHA256), token refresh |
| Messenger | AI auto-reply with history, dedup, rate-limit, typing indicator, business-hours routing, handoff keywords, spam filter, holiday mode |
| Comments | Auto/manual modes, owner ignore, dedup, cooldown, spam detection, approve / reject queue |
| Scheduler | One-time / daily / weekly / monthly posts, weekday picker, timezone, drafts, pause/resume, retry with backoff, publish history |
| Knowledge | Products, FAQ, custom knowledge + 5 reserved priority policies (store info, shipping, returns, payments, business hours) — AI searches these first |
| Analytics | Messages handled, comments replied, AI accuracy, avg latency, saved time, top products, popular questions, daily/weekly/monthly charts, CSV export |
| Billing | Free / Growth / Business plans, live usage tracking, upgrade/downgrade, renew/cancel, billing history with CSV export |
| Security | AES-256-GCM token encryption, rate limiting, Zod input validation, structured logging, RLS, security headers |
| SEO | Metadata API, sitemap, robots, OpenGraph + Twitter cards, PWA manifest |

## Repository layout

```
frontend/                     # Next.js 15 SaaS (this folder)
├── app/                      # App Router routes (marketing + dashboard + API)
│   ├── (auth)/               # /login, /signup, /forgot-password, /reset-password
│   ├── api/                  # Server endpoints
│   ├── dashboard/            # Authenticated dashboard
│   └── page.tsx              # Marketing landing page
├── components/               # UI + dashboard components
├── lib/                      # Auth, billing, automation, security, Supabase helpers
├── supabase/migrations/      # SQL schema, automation, scheduler, seed
├── public/                   # Static assets
├── .env.example              # Documented environment variables
├── vercel.json               # Vercel cron + headers
└── netlify.toml              # Netlify build + headers
```

## Quick start (local)

```bash
cd frontend
cp .env.example .env.local
# Fill in Supabase + Facebook + AI keys (see INSTALL.md)

npm install
npm run dev
```

Open <http://localhost:3000>. The dashboard is at `/dashboard` after you sign up.

## Production build

```bash
npm run build      # type-checks and bundles
npm run start      # serves the production build
```

The first build produces 33+ routes with code-split chunks. Cold-start is sub-second on Vercel.

## Documentation

- [INSTALL.md](./INSTALL.md) — local setup walkthrough
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Vercel / Netlify / InfinityFree deployment
- [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) — database & RLS
- [FACEBOOK_SETUP.md](./FACEBOOK_SETUP.md) — Meta app, OAuth, webhooks
- [GEMINI_SETUP.md](./GEMINI_SETUP.md) — AI provider keys
- [BDAPPS_DEMO.md](./BDAPPS_DEMO.md) — BDApps integration demo notes

## License

Proprietary. © SellMind AI. All rights reserved.
