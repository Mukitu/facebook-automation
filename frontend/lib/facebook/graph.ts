/**
 * Facebook Graph API helper — type-safe minimal wrapper.
 * Server-side only; never expose a page access token to the browser.
 */
import { logger } from "@/lib/security/logger";

export const FB_API_VERSION = process.env.FB_API_VERSION ?? "v19.0";
const BASE = `https://graph.facebook.com/${FB_API_VERSION}`;

export class FacebookGraphError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

async function call<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  const url = new URL(`${BASE}${path}`);
  url.searchParams.set("access_token", accessToken);
  const res = await fetch(url.toString(), {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  const text = await res.text();
  let json: unknown = text;
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    logger.warn("Facebook Graph error", { path, status: res.status, body: json });
    throw new FacebookGraphError(
      `Facebook API ${res.status}`,
      res.status,
      json,
    );
  }
  return json as T;
}

export type FbPage = {
  id: string;
  name: string;
  access_token?: string;
  picture?: { data?: { url?: string } };
  category?: string;
};

export type FbPageListResponse = {
  data: FbPage[];
  paging?: { cursors?: { after?: string }; next?: string };
};

export async function listUserPages(userAccessToken: string): Promise<FbPage[]> {
  const all: FbPage[] = [];
  let url: string | null = `/me/accounts?fields=id,name,access_token,picture.type=square,category&limit=100`;
  while (url) {
    const path: string = url;
    const res = await call<FbPageListResponse>(path, userAccessToken);
    all.push(...res.data);
    const next = res.paging?.next as string | undefined;
    url = next ? next.replace(BASE, "") : null;
  }
  return all;
}

export async function getPageInfo(pageId: string, pageToken: string): Promise<FbPage> {
  return call<FbPage>(`/${pageId}?fields=id,name,picture.type=square,category`, pageToken);
}

/**
 * Exchange a short-lived user token for a long-lived one (60 days).
 */
export async function exchangeForLongLivedToken(
  shortLivedToken: string,
): Promise<{ access_token: string; expires_in: number }> {
  const url = new URL(`${BASE}/oauth/access_token`);
  url.searchParams.set("grant_type", "fb_exchange_token");
  url.searchParams.set("client_id", process.env.FB_APP_ID ?? "");
  url.searchParams.set("client_secret", process.env.FB_APP_SECRET ?? "");
  url.searchParams.set("fb_exchange_token", shortLivedToken);
  const res = await fetch(url.toString(), { cache: "no-store" });
  if (!res.ok) {
    logger.warn("Long-lived token exchange failed", { status: res.status });
    throw new FacebookGraphError("Failed to upgrade token", res.status, await res.text());
  }
  return (await res.json()) as { access_token: string; expires_in: number };
}

/**
 * Refresh a long-lived page token (extends expiration by ~60 days).
 */
export async function refreshPageToken(
  pageId: string,
  pageToken: string,
): Promise<{ access_token: string; expires_in: number }> {
  // For page tokens the same /oauth/access_token endpoint works.
  const url = new URL(`${BASE}/oauth/access_token`);
  url.searchParams.set("grant_type", "fb_exchange_token");
  url.searchParams.set("client_id", process.env.FB_APP_ID ?? "");
  url.searchParams.set("client_secret", process.env.FB_APP_SECRET ?? "");
  url.searchParams.set("fb_exchange_token", pageToken);
  const res = await fetch(url.toString(), { cache: "no-store" });
  if (!res.ok) {
    throw new FacebookGraphError(
      "Failed to refresh page token",
      res.status,
      await res.text(),
    );
  }
  return (await res.json()) as { access_token: string; expires_in: number };
}

/**
 * Subscribe the page to receive webhook events.
 */
export async function subscribePageToWebhooks(
  pageId: string,
  pageToken: string,
): Promise<{ success: boolean }> {
  return call<{ success: boolean }>(
    `/${pageId}/subscribed_apps`,
    pageToken,
    {
      method: "POST",
      body: JSON.stringify({ subscribed_fields: "messages,messaging_postbacks,comments,feed" }),
    },
  );
}

/**
 * Send a Messenger text reply.
 */
export async function sendMessengerMessage(
  recipientId: string,
  text: string,
  pageToken: string,
  options?: { messaging_type?: string; tag?: string; reply_to?: string },
): Promise<{ message_id: string }> {
  return call<{ message_id: string }>(
    `/me/messages`,
    pageToken,
    {
      method: "POST",
      body: JSON.stringify({
        recipient: { id: recipientId },
        messaging_type: options?.messaging_type ?? "RESPONSE",
        tag: options?.tag,
        message: { text, reply_to: options?.reply_to },
      }),
    },
  );
}

/**
 * Show "typing…" indicator on Messenger.
 */
export async function sendTypingIndicator(
  recipientId: string,
  pageToken: string,
  action: "typing_on" | "typing_off" = "typing_on",
): Promise<void> {
  try {
    await call(`/me/messages`, pageToken, {
      method: "POST",
      body: JSON.stringify({
        recipient: { id: recipientId },
        sender_action: action,
      }),
    });
  } catch (e) {
    // typing indicator is best-effort; ignore failures
  }
}

/**
 * Reply to a comment on a post.
 */
export async function replyToComment(
  commentId: string,
  message: string,
  pageToken: string,
): Promise<{ id: string }> {
  return call<{ id: string }>(`/${commentId}/comments`, pageToken, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

/**
 * Hide a comment (mark as spam).
 */
export async function hideComment(
  commentId: string,
  pageToken: string,
  hide: boolean,
): Promise<{ success: boolean }> {
  return call<{ success: boolean }>(
    `/${commentId}`,
    pageToken,
    {
      method: "POST",
      body: JSON.stringify({ is_hidden: hide }),
    },
  );
}

export async function verifyWebhookChallenge({
  mode,
  token,
  challenge,
  verifyToken,
}: {
  mode: string | null;
  token: string | null;
  challenge: string | null;
  verifyToken: string;
}): Promise<string | null> {
  if (mode === "subscribe" && token === verifyToken && challenge) {
    return challenge;
  }
  return null;
}

export type IncomingChange = {
  field: string;
  value: Record<string, any>;
};

export type IncomingEntry = {
  id: string;
  time?: number;
  messaging?: any[];
  changes?: IncomingChange[];
};

export type IncomingEvent = {
  object: "page";
  entry: IncomingEntry[];
};
