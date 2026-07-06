import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { verifyWebhookSignature } from "@/lib/security/webhook";
import { webhookBodySchema, type WebhookBody } from "@/lib/security/validation";
import { logger } from "@/lib/security/logger";
import { handleMessengerEvent } from "@/lib/automation/messenger";
import { handleCommentChange } from "@/lib/automation/comments";

export const dynamic = "force-dynamic";

/**
 * Facebook webhook verification (one-time setup handshake).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const verifyToken = process.env.FB_VERIFY_TOKEN ?? "";

  if (mode === "subscribe" && token && token === verifyToken && challenge) {
    logger.info("Webhook verified");
    return new Response(challenge, { status: 200 });
  }
  logger.warn("Webhook verification failed", { mode, hasToken: !!token });
  return new Response("Forbidden", { status: 403 });
}

/**
 * Real webhook event delivery. Facebook sends JSON with X-Hub-Signature-256.
 */
export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-hub-signature-256");
  const appSecret = process.env.FB_APP_SECRET ?? "";

  if (appSecret) {
    const ok = verifyWebhookSignature(rawBody, signature, appSecret);
    if (!ok) {
      logger.warn("Invalid webhook signature");
      return new Response("Forbidden", { status: 403 });
    }
  } else {
    logger.warn("FB_APP_SECRET missing — webhook signature NOT verified (dev mode)");
  }

  let parsed: WebhookBody;
  try {
    const json = JSON.parse(rawBody);
    parsed = webhookBodySchema.parse(json);
  } catch (e: any) {
    logger.warn("Invalid webhook payload", { error: e.message });
    return new Response("ok", { status: 200 }); // ack to avoid retries
  }

  const supabase = await createClient();

  for (const entry of parsed.entry) {
    // 1. messaging events
    if (entry.messaging?.length) {
      for (const evt of entry.messaging) {
        try {
          await handleMessengerEvent(supabase, entry.id, evt);
        } catch (e: any) {
          logger.error("Messenger handler error", { error: e.message, evt });
        }
      }
    }
    // 2. changes (comments, feed)
    if (entry.changes?.length) {
      for (const change of entry.changes) {
        try {
          await handleCommentChange(supabase, entry.id, change);
        } catch (e: any) {
          logger.error("Comment handler error", { error: e.message, change });
        }
      }
    }
  }

  return new Response("ok", { status: 200 });
}
