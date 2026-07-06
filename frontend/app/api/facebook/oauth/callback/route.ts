import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  listUserPages,
  exchangeForLongLivedToken,
  subscribePageToWebhooks,
  refreshPageToken,
} from "@/lib/facebook/graph";
import { encrypt } from "@/lib/security/encryption";
import { logger } from "@/lib/security/logger";

export const dynamic = "force-dynamic";

const STATE_TTL_MS = 5 * 60_000;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const errorParam = url.searchParams.get("error");

  if (errorParam) {
    logger.warn("Facebook OAuth error", { error: errorParam });
    return NextResponse.redirect(
      new URL(`/dashboard/pages?fb=error&reason=${encodeURIComponent(errorParam)}`, req.url),
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(new URL("/dashboard/pages?fb=missing", req.url));
  }

  let statePayload: { uid: string; nonce: string; exp: number };
  try {
    statePayload = JSON.parse(Buffer.from(state, "base64url").toString("utf8"));
  } catch {
    return NextResponse.redirect(new URL("/dashboard/pages?fb=state", req.url));
  }
  if (!statePayload?.uid || statePayload.exp < Date.now()) {
    return NextResponse.redirect(new URL("/dashboard/pages?fb=state_expired", req.url));
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.id !== statePayload.uid) {
    return NextResponse.redirect(new URL("/dashboard/pages?fb=auth", req.url));
  }

  const redirectUri = process.env.FB_OAUTH_REDIRECT_URI;
  if (!redirectUri) {
    logger.error("Missing FB_OAUTH_REDIRECT_URI");
    return NextResponse.redirect(new URL("/dashboard/pages?fb=server", req.url));
  }

  try {
    // 1. Exchange code -> short-lived user token
    const tokenRes = await fetch(
      `https://graph.facebook.com/${process.env.FB_API_VERSION ?? "v19.0"}/oauth/access_token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: process.env.FB_APP_ID ?? "",
          client_secret: process.env.FB_APP_SECRET ?? "",
          redirect_uri: redirectUri,
          code,
        }),
      },
    );
    if (!tokenRes.ok) {
      logger.warn("OAuth code exchange failed", { status: tokenRes.status });
      return NextResponse.redirect(new URL("/dashboard/pages?fb=token_exchange", req.url));
    }
    const { access_token: shortLived } = (await tokenRes.json()) as {
      access_token: string;
    };

    // 2. Upgrade to long-lived user token
    const longLived = await exchangeForLongLivedToken(shortLived);

    // 3. List the user's pages
    const pages = await listUserPages(longLived.access_token);

    let connected = 0;
    for (const p of pages) {
      if (!p.access_token) continue;
      // Each page token may need refresh anyway
      const refreshed = await refreshPageToken(p.id, p.access_token).catch(
        () => ({ access_token: p.access_token!, expires_in: 60 * 24 * 3600 }),
      );

      const payload = encrypt(refreshed.access_token);
      const [iv, ciphertext, authTag] = payload.split(".");
      const expiresAt = new Date(
        Date.now() + refreshed.expires_in * 1000,
      ).toISOString();

      const avatar =
        p.picture?.data?.url ?? `https://graph.facebook.com/${p.id}/picture?type=square`;

      const { error } = await supabase.from("facebook_pages").upsert(
        {
          user_id: user.id,
          page_id: p.id,
          page_name: p.name,
          page_avatar: avatar,
          token_iv: iv,
          token_ciphertext: ciphertext,
          token_auth_tag: authTag,
          token_expires_at: expiresAt,
          ai_enabled: true,
          auto_reply_messages: true,
          auto_reply_comments: true,
          webhook_verified: false,
        },
        { onConflict: "user_id,page_id" },
      );
      if (error) {
        logger.warn("Supabase upsert failed for page", { page: p.id, error: error.message });
        continue;
      }

      // Subscribe to webhooks
      try {
        await subscribePageToWebhooks(p.id, refreshed.access_token);
      } catch (e) {
        logger.warn("Webhook subscribe failed", { page: p.id });
      }

      // Mark webhook verified (best-effort; verified flag maintained by webhook receiver)
      await supabase
        .from("facebook_pages")
        .update({ webhook_verified: true })
        .eq("user_id", user.id)
        .eq("page_id", p.id);

      connected += 1;
    }

    await supabase.from("activity_logs").insert({
      user_id: user.id,
      action: "facebook_oauth_completed",
      entity: "facebook_pages",
      metadata: { connected, total: pages.length },
    });

    return NextResponse.redirect(
      new URL(`/dashboard/pages?fb=connected&count=${connected}`, req.url),
    );
  } catch (e: any) {
    logger.error("Facebook OAuth callback failed", { error: e.message });
    return NextResponse.redirect(new URL("/dashboard/pages?fb=unknown", req.url));
  }
}
