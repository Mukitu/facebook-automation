import type { SupabaseClient } from "@supabase/supabase-js";
import { logger } from "@/lib/security/logger";
import {
  AiSettings,
  buildSystemPrompt,
  detectHandoff,
  isWithinBusinessHours,
  KnowledgeContext,
  loadAiSettings,
  loadKnowledge,
} from "./prompt";
import { generate, scoreConfidence } from "./context";
import {
  decrypt,
} from "@/lib/security/encryption";
import {
  sendMessengerMessage,
  sendTypingIndicator,
} from "@/lib/facebook/graph";

const RECENT_HISTORY = 12;

export type IncomingMessage = {
  sender: { id: string };
  recipient: { id: string };
  timestamp?: number;
  message?: { mid?: string; text?: string; is_echo?: boolean };
  postback?: { payload?: string; title?: string };
};

/**
 * Handle a single Messenger `messaging` entry.
 */
export async function handleMessengerEvent(
  supabase: SupabaseClient,
  pageFbId: string,
  evt: IncomingMessage,
): Promise<void> {
  // skip echos (we sent this message ourselves)
  if (evt.message?.is_echo) return;

  const senderId = evt.sender?.id;
  const recipientId = evt.recipient?.id; // page-scoped id
  const text = (evt.message?.text ?? "").trim() || (evt.postback?.title ?? "").trim();
  if (!senderId || !recipientId || !text) return;

  // 1. Look up the connected page
  const { data: page, error: pageErr } = await supabase
    .from("facebook_pages")
    .select("*")
    .eq("page_id", recipientId)
    .eq("ai_enabled", true)
    .eq("auto_reply_messages", true)
    .maybeSingle();
  if (pageErr || !page) {
    logger.info("Messenger event for unknown / disabled page", { recipientId });
    return;
  }

  // 2. Look up the user (page owner)
  const userId = (page as any).user_id as string;

  // 3. Rate limit per sender
  const recentCount = await countRecentInbound(supabase, userId, (page as any).id, senderId, 5);
  if (recentCount > 4) {
    logger.warn("Sender hit rate limit", { senderId, recentCount });
    return;
  }

  // 4. Dedup (same content within last 30s)
  if (await isDuplicate(supabase, userId, (page as any).id, senderId, text)) {
    logger.info("Duplicate Messenger message ignored", { senderId });
    return;
  }

  // 5. Log inbound message
  await logMessage(supabase, userId, (page as any).id, {
    senderId,
    content: text,
    direction: "inbound",
    isAi: false,
  });

  // 6. Load AI settings + knowledge + history
  const settings = await loadAiSettings(supabase, userId);
  if (settings.holiday_mode && settings.holiday_message) {
    await replyWith(supabase, page, senderId, settings.holiday_message, settings, "holiday");
    return;
  }
  if (!isWithinBusinessHours(settings)) {
    await replyWith(
      supabase,
      page,
      senderId,
      settings.fallback_message,
      settings,
      "off-hours",
    );
    return;
  }

  // 7. handoff check
  if (detectHandoff(text, settings.human_handoff_keywords ?? [])) {
    await replyWith(
      supabase,
      page,
      senderId,
      "Got it — I'll hand this over to a teammate. Hang tight!",
      settings,
      "handoff",
    );
    return;
  }

  const [knowledge, history] = await Promise.all([
    loadKnowledge(supabase, userId),
    recentHistory(supabase, userId, (page as any).id, senderId, RECENT_HISTORY),
  ]);

  const systemPrompt = buildSystemPrompt(settings, knowledge);
  const provider = (process.env.AI_PROVIDER as "gemini" | "groq") ?? "gemini";

  // 8. typing indicator
  const token = await decryptPageToken(page);
  if (!token) {
    logger.warn("Could not decrypt page token; skipping AI reply", { pageId: (page as any).id });
    return;
  }
  if (settings.typing_indicator) {
    await sendTypingIndicator(senderId, token, "typing_on");
  }

  // 9. reply delay (capped to keep webhook fast)
  const delay = Math.min(Math.max(settings.reply_delay_ms ?? 0, 0), 4000);
  if (delay > 0) await new Promise((r) => setTimeout(r, delay));

  let replyText = "";
  let aiModel = provider;
  let latency = 0;
  let tokensIn: number | undefined;
  let tokensOut: number | undefined;
  let confidence = 0.5;

  try {
    const out = await generate({
      systemPrompt,
      userMessage: text,
      history,
      provider,
      temperature: pickTemperature(settings.tone),
    });
    replyText = sanitize(out.text) || settings.fallback_message;
    aiModel = out.provider;
    latency = out.latencyMs;
    tokensIn = out.tokensIn;
    tokensOut = out.tokensOut;
    confidence = scoreConfidence(out.text, knowledge.raw);
  } catch (e: any) {
    logger.error("AI generation failed", { error: e.message });
    replyText = settings.fallback_message;
  }

  // 10. low confidence -> handoff
  if (confidence < Number(settings.min_confidence ?? 0.55)) {
    replyText = settings.fallback_message;
  }

  if (settings.typing_indicator) {
    await sendTypingIndicator(senderId, token, "typing_off");
  }

  await replyWith(supabase, page, senderId, replyText, settings, "ai", {
    prompt: text,
    aiModel,
    latencyMs: latency,
    tokensIn,
    tokensOut,
    confidence,
  });
}

async function countRecentInbound(
  supabase: SupabaseClient,
  userId: string,
  pageId: string,
  senderId: string,
  windowMinutes: number,
) {
  const since = new Date(Date.now() - windowMinutes * 60_000).toISOString();
  const { count } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("page_id", pageId)
    .eq("sender_id", senderId)
    .eq("direction", "inbound")
    .gte("created_at", since);
  return count ?? 0;
}

async function isDuplicate(
  supabase: SupabaseClient,
  userId: string,
  pageId: string,
  senderId: string,
  content: string,
) {
  const since = new Date(Date.now() - 30_000).toISOString();
  const { count } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("page_id", pageId)
    .eq("sender_id", senderId)
    .eq("direction", "inbound")
    .eq("content", content)
    .gte("created_at", since);
  return (count ?? 0) > 0;
}

async function logMessage(
  supabase: SupabaseClient,
  userId: string,
  pageId: string,
  m: {
    senderId: string;
    content: string;
    direction: "inbound" | "outbound";
    isAi: boolean;
  },
) {
  await supabase.from("messages").insert({
    user_id: userId,
    page_id: pageId,
    sender_id: m.senderId,
    content: m.content,
    direction: m.direction,
    is_ai_generated: m.isAi,
  });
  if (m.direction === "inbound") {
    await supabase.from("conversations").insert({
      user_id: userId,
      page_id: pageId,
      sender_id: m.senderId,
      role: "user",
      content: m.content,
    });
  }
}

async function recentHistory(
  supabase: SupabaseClient,
  userId: string,
  pageId: string,
  senderId: string,
  limit: number,
) {
  const { data } = await supabase
    .from("conversations")
    .select("role,content")
    .eq("user_id", userId)
    .eq("page_id", pageId)
    .eq("sender_id", senderId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return ((data ?? []) as any[]).reverse().map((d) => ({
    role: d.role === "user" ? "user" : "assistant",
    content: d.content,
  })) as { role: "user" | "assistant"; content: string }[];
}

function pickTemperature(tone: string): number {
  if (tone === "short") return 0.3;
  if (tone === "long") return 0.6;
  if (tone === "sales") return 0.85;
  if (tone === "professional") return 0.4;
  return 0.7;
}

function sanitize(reply: string): string {
  return reply.replace(/^"(.*)"$/s, "$1").trim();
}

async function replyWith(
  supabase: SupabaseClient,
  page: any,
  senderId: string,
  text: string,
  settings: AiSettings,
  kind: "ai" | "handoff" | "off-hours" | "holiday",
  meta?: {
    prompt?: string;
    aiModel?: string;
    latencyMs?: number;
    tokensIn?: number;
    tokensOut?: number;
    confidence?: number;
  },
) {
  const token = await decryptPageToken(page);
  if (!token) {
    logger.warn("Skipped reply — token unavailable", { pageId: page.id });
    return;
  }
  try {
    await sendMessengerMessage(senderId, text, token);
  } catch (e: any) {
    logger.error("Failed to send Messenger message", { error: e.message });
    return;
  }

  await logMessage(supabase, page.user_id, page.id, {
    senderId,
    content: text,
    direction: "outbound",
    isAi: kind === "ai",
  });
  await supabase.from("conversations").insert({
    user_id: page.user_id,
    page_id: page.id,
    sender_id: senderId,
    role: "assistant",
    content: text,
  });
  await supabase.from("reply_logs").insert({
    user_id: page.user_id,
    page_id: page.id,
    source: "message",
    source_id: senderId,
    ai_model: meta?.aiModel ?? null,
    prompt: meta?.prompt ?? null,
    reply: text,
    tokens_used: (meta?.tokensIn ?? 0) + (meta?.tokensOut ?? 0),
    latency_ms: meta?.latencyMs ?? 0,
    status: "success",
  });
  await supabase.from("activity_logs").insert({
    user_id: page.user_id,
    action: `messenger_reply_${kind}`,
    entity: "messages",
    metadata: {
      confidence: meta?.confidence,
      page_id: page.id,
    },
  });
}

export async function decryptPageToken(page: any): Promise<string | null> {
  const blob = `${page.token_iv ?? ""}.${page.token_ciphertext ?? ""}.${page.token_auth_tag ?? ""}`;
  if (blob === "..") return null;
  return decrypt(blob);
}
