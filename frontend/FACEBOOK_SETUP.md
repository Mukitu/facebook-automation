# Facebook / Meta setup

SellMind AI talks to the Graph API v19 for Messenger, comments, and scheduled posts. You need a Meta app and a verified Facebook Page.

## 1. Create the app

1. Visit <https://developers.facebook.com/apps/> and click **Create App**.
2. Type: **Business** (recommended) or **Other**.
3. App name: `SellMind AI` (anything works).
4. Business portfolio: optional.
5. Once created, you land on the **Add a Product** page.

## 2. Add products

Enable:

- **Facebook Login** — for OAuth
- **Messenger** — for messaging API
- **Webhooks** — for receiving events
- **Pages API** — for posting and managing pages

## 3. Configure Facebook Login

In the left sidebar → **Facebook Login → Settings**:

- **Valid OAuth Redirect URIs** — add every URL you deploy to, e.g.
  - `http://localhost:3000/api/facebook/oauth/callback`
  - `https://<your-domain>/api/facebook/oauth/callback`

Save. These are validated server-side during the OAuth handshake, so they must match exactly.

## 4. App credentials

In **Settings → Basic**:

- Copy **App ID** → `FB_APP_ID`
- Copy **App secret** (click *Show*) → `FB_APP_SECRET`

Set the env vars in your `.env.local` and your Vercel/Netlify project.

## 5. App permissions

Go to **App Review → Permissions and Features** and request:

- `pages_show_list`
- `pages_manage_metadata`
- `pages_messaging`
- `pages_manage_posts`
- `pages_read_engagement`
- `pages_manage_engagement`
- `pages_read_user_content`
- `business_management`

For an unpublished app you can test with **App Roles → Roles → Test Users** or by adding yourself as a test user / admin / developer.

> In a brand-new app most of these are available in **Development Mode** for the app admin and any test users. You only need **Live Mode** (which requires Business Verification) for real customer traffic.

## 6. Webhooks

In **Webhooks → Page**:

- **Callback URL:** `https://<your-domain>/api/facebook/webhook`
- **Verify Token:** paste the same value you set in `FB_VERIFY_TOKEN` (any random string you choose)

Subscribe to fields:

- `messages` — Messenger DMs
- `messaging_postbacks` — button taps
- `comments` — post comments
- `feed` — post lifecycle events (optional)

Click **Verify and Save**. The app will GET the callback URL with `?hub.mode=subscribe&hub.verify_token=…&hub.challenge=…`. The Next.js endpoint at `/api/facebook/webhook` handles the challenge reply.

## 7. Subscribe a page to your app

After a user completes OAuth, SellMind AI calls:

```
POST /{page-id}/subscribed_apps
  subscribed_fields=messages,messaging_postbacks,comments,feed
```

This wires the page up to start receiving events. The call is automatic — you don't need to do anything manually.

## 8. Long-lived tokens

OAuth gives you a short-lived user token (1-2 hours). We exchange it for a long-lived (60 days) page token via:

```
POST /oauth/access_token
  grant_type=fb_exchange_token
  client_id=$FB_APP_ID
  client_secret=$FB_APP_SECRET
  fb_exchange_token=$SHORT_LIVED_TOKEN
```

The long-lived token is then encrypted with AES-256-GCM (`APP_SECRET`) and stored in `facebook_pages.page_access_token`. The scheduler / cron job re-encrypts tokens on refresh.

## 9. Test it

After deploying:

1. Sign in.
2. Click **Connect Facebook Pages** in the dashboard.
3. Pick the page you admin.
4. Send a message to that page from another account.
5. Within a few seconds you should see:
   - a new row in `messages`
   - an outbound AI reply in the same thread
   - a row in `reply_logs` with latency

If nothing arrives:

- Check the **Webhooks** page in the Meta dashboard — failed events are listed there.
- Check the application logs (`/api/facebook/webhook` writes to `lib/security/logger`).
- Verify `FB_VERIFY_TOKEN` matches the value in the Meta dashboard.

## 10. Going live

- Complete **Business Verification** in the Meta dashboard to lift the rate limit and unblock end users.
- Move the app from **Development** to **Live** (Settings → Basic → App Mode → Live).
- Test again with a non-admin user.
