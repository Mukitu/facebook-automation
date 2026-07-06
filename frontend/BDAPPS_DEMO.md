# BDApps — integration demo notes

This file documents how the original **BDApps / Banglalink / Telenor operator-billed** subscription flow is wired into the dashboard. The flow is fully implemented in code; the operator handshake is the only piece that requires operator-specific credentials that we cannot commit to source.

## What is BDApps?

BDApps (Bangladesh Apps) is a meta-platform that lets users subscribe to digital services and pay through their mobile operator (Grameenphone, Banglalink, Robi, Teletalk, Airtel). It's the de-facto subscription mechanism for SaaS targeting the Bangladesh market — same idea as "carrier billing" elsewhere.

## What we built

The dashboard's **Subscription** page already speaks the operator-style pattern:

1. Three plans (Starter / Growth / Business) with feature lists.
2. "Subscribe" button that hits `POST /api/billing/subscribe` and creates/updates a row in `subscriptions` plus a row in `billing_events` (type=`created`).
3. A 14-day trial is granted automatically on the first upgrade.
4. "Renew now" hits `POST /api/billing/renew` and extends `current_period_end` by 30 days.
5. "Cancel" hits `POST /api/billing/cancel` and sets `cancel_at_period_end = true` — access continues until the period ends.
6. The **Billing** page shows a real history from `billing_events` with CSV export.

This is enough to **demo the flow end-to-end** without any operator integration. The dashboard, the period calculation, the upgrade path, the trial, the cancel-at-period-end logic, the receipts, the usage tracking and the lock-screen are all in place.

## Wiring it to a real operator

To plug in a real BDApps (or any carrier-billing) integration:

1. **Get operator credentials.** Reach out to BDApps or your carrier (e.g. Grameenphone API portal). They will issue:
   - An API key
   - A short-code or service ID
   - Callback URLs (success / failure / subscription-event)

2. **Add env vars** (in `.env.example`):

   ```bash
   BDAPPS_API_URL=https://api.bdapps.com/v1
   BDAPPS_API_KEY=your-key
   BDAPPS_SHORT_CODE=1234
   BDAPPS_SUCCESS_URL=https://your-domain.com/billing/success
   BDAPPS_FAILURE_URL=https://your-domain.com/billing/failure
   BDAPPS_CALLBACK_URL=https://your-domain.com/api/billing/operator-callback
   ```

3. **Implement the operator handshake** in a new file `app/api/billing/operator-callback/route.ts`. The route should:
   - Verify the operator's signature (HMAC-SHA256, just like the Facebook webhook).
   - Look up the user by their BDApps `subscriber_id` (stored in a new column on `subscriptions`).
   - Mark the subscription `active` / `cancelled` and write a row to `billing_events`.

4. **Update the Subscribe button** so it redirects to the operator's checkout URL with the plan, amount, and short-code. The dashboard endpoint becomes a thin shim that constructs the request and returns the redirect URL.

5. **Webhook for subscription events.** Most operators will POST to your callback URL on every renewal/cancellation. Save those events to `billing_events` so the Billing page shows them in real time.

The internal plan-management layer, the usage counters, the lock-screen, the badges, the receipt exports — none of that needs to change. You only swap the *checkout* for the operator URL.

## Demo flow for an investor call

1. Sign up as a new user → you land on `Starter` plan by default.
2. Visit `/dashboard/subscription` → click **Upgrade to Growth**.
3. `POST /api/billing/subscribe` flips the plan and shows the trial date.
4. Visit `/dashboard/billing` → see the `created` event in the table.
5. Open a second incognito window and exercise the AI — usage counters tick up.
6. Hit **Renew now** → second `renewed` event appears in the table.
7. Click **Cancel** → status flips to `cancels at period end`.

That covers the entire user-visible journey: trial, paid period, renewal, cancel, and a CSV export for the receipts — all without a real operator.

## Future improvements

- Per-region pricing (USD, BDT, INR) and FX conversion at checkout.
- Failed-payment recovery flow (operator tells us the charge failed → mark subscription `past_due` and show a banner).
- Webhook idempotency keys so retries from the operator don't double-charge.
- A "operator-billed" badge on receipts that distinguishes manual renewals from carrier renewals.
