import type { SupabaseClient } from "@supabase/supabase-js";
import { logger } from "@/lib/security/logger";
import {
  AiSettings,
  buildSystemPrompt,
  detectHandoff,
  isSpam,
  isWithinBusinessHours,
  loadAiSettings,
  loadKnowledge,
} from "./prompt";
import { generate, scoreConfidence } from "./context";
import { hideComment, replyToComment } from "@/lib/facebook/graph";
import { decryptPageToken } from "./messenger";

export type CommentChange = {
  field: string;
  value: Record<string, any>;
};

const COOLDOWN_KEY_PREFIX = "comment-cooldown";

/**
 * Handle a `changes[]` entry that contains comment events. We accept:
 *  - field = "feed" with value.item = "comment"
 *  - field = "comments"
 */
export async function handleCommentChange(
  supabase: SupabaseClient,
  pageFbId: string,
  change: CommentChange,
): Promise<void> {
  if (change.field !== "comments" && change.field !== "feed") return;
  const v = change.value as any;
  const verb = v?.verb ?? "add";
  const item = v?.item ?? "";
  if (item !== "comment" && item !== "status") {
    if (verb !== "add") return;
  }
  if (item !== "comment") return; // only respond to comments
  if (verb !== "add") return;

  const commentId: string | undefined = v?.comment_id;
  const postId: string | undefined = v?.post_id;
  const authorId: string | undefined = v?.from?.id;
  const authorName: string | undefined = v?.from?.name;
  const message: string | undefined = v?.message;
  const parentId: string | undefined = v?.parent_id;

  if (!commentId || !message || message.length === 0) return;

  // skip our page's own comments / echoed events
  if (String(authorId ?? "") === String(pageFbId)) {
    logger.info("Ignored comment from page itself", { commentId });
    return;
  }

  // 1. find the page
  const { data: page, error } = await supabase
    .from("facebook_pages")
    .select("*")
    .eq("page_id", pageFbId)
    .eq("ai_enabled", true)
    .eq("auto_reply_comments", true)
    .maybeSingle();
  if (error || !page) {
    logger.info("Comment for unknown / disabled page", { pageFbId });
    return;
  }

  const userId = (page as any).user_id as string;
  const pageId = (page as any).id as string;

  // 2. ignore replies to comments we already replied to (don't loop)
  if (parentId) {
    const { data: prev } = await supabase
      .from("comments_queue")
      .select("status")
      .eq("user_id", userId)
      .eq("comment_id", parentId)
      .maybeSingle();
    if (prev && (prev as any).status === "sent") {
      logger.info("Skipping reply under already-replied comment", { parentId });
      return;
    }
  }

  // 3. dedup
  const recent = new Date(Date.now() - 5 * 60_000).toISOString();
  const { data: existing } = await supabase
    .from("comments_queue")
    .select("id,status")
    .eq("user_id", userId)
    .eq("comment_id", commentId)
    .gte("created_at", recent)
    .maybeSingle();
  if (existing) {
    logger.info("Duplicate comment already queued", { commentId });
    return;
  }

  // 4. log to the comments table
  await supabase.from("comments").insert({
    user_id: userId,
    page_id: pageId,
    post_id: postId ?? null,
    comment_id: commentId,
    author_id: authorId ?? null,
    author_name: authorName ?? null,
    content: message,
    is_ai_replied: false,
    status: "open",
  });

  const settings = await loadAiSettings(supabase, userId);

  // 5. spam filter
  if ((page as any).spam_filter_enabled !== false && isSpam(message)) {
    const token = await decryptPageToken(page);
    if (token) await hideComment(commentId, token, true).catch(() => {});
    await supabase.from("comments_queue").insert({
      user_id: userId,
      page_id: pageId,
      comment_id: commentId,
      post_id: postId ?? null,
      author_id: authorId ?? null,
      author_name: authorName ?? null,
      content: message,
      ai_suggested: null,
      confidence: 0,
      status: "rejected",
    });
    await supabase
      .from("comments")
      .update({ status: "hidden" })
      .eq("user_id", userId)
      .eq("comment_id", commentId);
    logger.info("Spam hidden", { commentId });
    return;
  }

  const mode = (page as any).comments_auto_mode ?? "auto";
  const cooldown = Number((page as any).comments_cooldown_seconds ?? 60);
  if (mode === "auto" && cooldown > 0) {
    const sinceCooldown = new Date(Date.now() - cooldown * 1000).toISOString();
    const { count: recentCount } = await supabase
      .from("comments_queue")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("page_id", pageId)
      .gte("created_at", sinceCooldown);
    if ((recentCount ?? 0) > 5) {
      logger.warn("Comment cooldown exceeded — dropping", { pageId });
      return;
    }
  }

  // 6. generate AI suggestion
  const knowledge = await loadKnowledge(supabase, userId);
  const systemPrompt = buildSystemPrompt(settings, knowledge);
  const provider = (process.env.AI_PROVIDER as "gemini" | "groq") ?? "gemini";

  let reply = settings.fallback_message;
  let aiModel = provider;
  let latency = 0;
  let confidence = 0.5;
  try {
    const out = await generate({
      systemPrompt,
      userMessage: message,
      provider,
      temperature: 0.5,
    });
    reply = out.text.trim() || settings.fallback_message;
    aiModel = out.provider;
    latency = out.latencyMs;
    confidence = scoreConfidence(out.text, knowledge.raw);
  } catch (e: any) {
    logger.warn("Comment AI failed", { error: e.message });
  }

  // 7. handoff keyword short-circuit
  if (detectHandoff(message, settings.human_handoff_keywords ?? [])) {
    reply = "Our team will follow up here shortly 👋";
  }
  if (!isWithinBusinessHours(settings)) {
    reply = "Our team is offline right now — we will reply soon!";
  }

  // 8. queue the suggestion
  const { data: queue } = await supabase
    .from("comments_queue")
    .insert({
      user_id: userId,
      page_id: pageId,
      comment_id: commentId,
      post_id: postId ?? null,
      author_id: authorId ?? null,
      author_name: authorName ?? null,
      content: message,
      ai_suggested: reply,
      confidence,
      status: mode === "manual" ? "pending" : "pending",
    })
    .select("id")
    .single();

  await supabase.from("reply_logs").insert({
    user_id: userId,
    page_id: pageId,
    source: "comment",
    source_id: commentId,
    ai_model: aiModel,
    prompt: message,
    reply,
    tokens_used: 0,
    latency_ms: latency,
    status: "success",
  });

  // 9. if auto mode, send the suggestion
  if (mode === "auto") {
    const token = await decryptPageToken(page);
    if (token) {
      try {
        await replyToComment(commentId, reply, token);
        await supabase
          .from("comments_queue")
          .update({ status: "sent" })
          .eq("id", (queue as any)?.id);
        await supabase
          .from("comments")
          .update({ is_ai_replied: true, status: "replied" })
          .eq("user_id", userId)
          .eq("comment_id", commentId);
        await supabase.from("activity_logs").insert({
          user_id: userId,
          action: "comment_auto_replied",
          entity: "comments",
          entity_id: commentId,
        });
      } catch (e: any) {
        logger.error("Reply to comment failed", { error: e.message });
        await supabase
          .from("comments_queue")
          .update({ status: "rejected" })
          .eq("id", (queue as any)?.id);
      }
    }
  } else {
    await supabase.from("activity_logs").insert({
      user_id: userId,
      action: "comment_queued_for_review",
      entity: "comments",
      entity_id: commentId,
    });
  }
}
