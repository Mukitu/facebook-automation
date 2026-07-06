/**
 * Analytics aggregator — pulls live metrics from the database for a
 * given user and time range. Returns a single snapshot used by the
 * analytics dashboard. Cheap enough to call from a server component or
 * a client-side fetch.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type AnalyticsSnapshot = {
  range: { from: string; to: string };
  totals: {
    messages: number;
    comments: number;
    aiReplies: number;
    handoffs: number;
    aiAccuracy: number; // 0..1
    avgResponseMs: number;
    savedMinutes: number;
    conversionRate: number; // orders / aiReplies (0..1)
  };
  series: {
    day: string;
    messages: number;
    comments: number;
    aiReplies: number;
    handoffs: number;
    avgLatencyMs: number;
  }[];
  topProducts: { name: string; mentions: number; revenue: number }[];
  topQuestions: { question: string; hits: number }[];
  topFaq: { question: string; hits: number }[];
  bySource: { name: string; value: number }[];
};

export type AnalyticsRange = "24h" | "7d" | "30d" | "90d";

function startFor(range: AnalyticsRange): Date {
  const now = new Date();
  switch (range) {
    case "24h":
      return new Date(now.getTime() - 24 * 3_600_000);
    case "7d":
      return new Date(now.getTime() - 7 * 86_400_000);
    case "30d":
      return new Date(now.getTime() - 30 * 86_400_000);
    case "90d":
      return new Date(now.getTime() - 90 * 86_400_000);
  }
}

const SAVED_MIN_PER_AI = 4; // estimated minutes saved per AI reply

function isoDay(d: Date | string): string {
  const x = typeof d === "string" ? new Date(d) : d;
  return x.toISOString().slice(0, 10);
}

function diffDays(a: Date, b: Date): number {
  return Math.max(1, Math.round((b.getTime() - a.getTime()) / 86_400_000));
}

export async function computeAnalytics(
  supabase: SupabaseClient,
  userId: string,
  range: AnalyticsRange = "7d",
): Promise<AnalyticsSnapshot> {
  const from = startFor(range);
  const to = new Date();
  const fromIso = from.toISOString();

  // 1. Totals
  const [
    inboundMessages,
    comments,
    aiReplies,
    handoffActions,
    replyLogs,
  ] = await Promise.all([
    supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("direction", "inbound")
      .gte("created_at", fromIso),
    supabase
      .from("comments")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", fromIso),
    supabase
      .from("reply_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", "success")
      .gte("created_at", fromIso),
    supabase
      .from("activity_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .like("action", "messenger_reply_handoff%")
      .gte("created_at", fromIso),
    supabase
      .from("reply_logs")
      .select("latency_ms,tokens_used,status,created_at")
      .eq("user_id", userId)
      .gte("created_at", fromIso)
      .limit(5_000),
  ]);

  const messages = inboundMessages.count ?? 0;
  const commentsCount = comments.count ?? 0;
  const ai = aiReplies.count ?? 0;
  const handoffs = handoffActions.count ?? 0;
  const logs = (replyLogs.data ?? []) as Array<{
    latency_ms: number | null;
    tokens_used: number | null;
    status: string | null;
    created_at: string;
  }>;

  const successCount = logs.filter((l) => l.status === "success").length;
  const totalLogs = logs.length || 1;
  const aiAccuracy = successCount / totalLogs;
  const avgResponseMs = logs.length
    ? Math.round(
        logs.reduce((s, l) => s + (l.latency_ms ?? 0), 0) / logs.length,
      )
    : 0;
  const savedMinutes = ai * SAVED_MIN_PER_AI;
  const conversionRate = ai > 0 ? Math.min(1, messages / ai) : 0;

  // 2. Time series — bucket by day
  const days = diffDays(from, to);
  const seriesMap = new Map<string, AnalyticsSnapshot["series"][number]>();
  for (let i = 0; i <= days; i++) {
    const d = new Date(from.getTime() + i * 86_400_000);
    seriesMap.set(isoDay(d), {
      day: isoDay(d),
      messages: 0,
      comments: 0,
      aiReplies: 0,
      handoffs: 0,
      avgLatencyMs: 0,
    });
  }
  // We could fetch events one at a time per day, but for now
  // fetch a coarse per-day rollup from messages/comments/reply_logs.
  const [msgSeries, commentSeries, replySeries] = await Promise.all([
    supabase
      .from("messages")
      .select("created_at")
      .eq("user_id", userId)
      .eq("direction", "inbound")
      .gte("created_at", fromIso),
    supabase
      .from("comments")
      .select("created_at")
      .eq("user_id", userId)
      .gte("created_at", fromIso),
    supabase
      .from("reply_logs")
      .select("created_at,latency_ms,status")
      .eq("user_id", userId)
      .gte("created_at", fromIso),
  ]);
  (msgSeries.data ?? []).forEach((r: any) => {
    const k = isoDay(r.created_at);
    const row = seriesMap.get(k);
    if (row) row.messages++;
  });
  (commentSeries.data ?? []).forEach((r: any) => {
    const k = isoDay(r.created_at);
    const row = seriesMap.get(k);
    if (row) row.comments++;
  });
  (replySeries.data ?? []).forEach((r: any) => {
    const k = isoDay(r.created_at);
    const row = seriesMap.get(k);
    if (!row) return;
    row.aiReplies++;
    row.avgLatencyMs = (row.avgLatencyMs * (row.aiReplies - 1) + (r.latency_ms ?? 0)) / row.aiReplies;
  });
  const series = Array.from(seriesMap.values());

  // 3. Top questions / FAQ hits — best-effort: scan reply_logs prompts
  // for the most common FAQ match per prompt. If faq table has data
  // we attempt a simple keyword overlap.
  const [faqList, prompts] = await Promise.all([
    supabase
      .from("faq")
      .select("question")
      .eq("user_id", userId)
      .eq("is_active", true)
      .limit(200),
    supabase
      .from("reply_logs")
      .select("prompt")
      .eq("user_id", userId)
      .not("prompt", "is", null)
      .gte("created_at", fromIso)
      .limit(2_000),
  ]);
  const faqQuestions = (faqList.data ?? []).map((f: any) => f.question as string);
  const promptTexts = (prompts.data ?? [])
    .map((p: any) => (p.prompt as string) || "")
    .filter(Boolean);
  const topFaq: { question: string; hits: number }[] = faqQuestions
    .map((q) => {
      const kw = q
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 3);
      if (kw.length === 0) return { question: q, hits: 0 };
      let hits = 0;
      for (const p of promptTexts) {
        const lc = p.toLowerCase();
        if (kw.every((k) => lc.includes(k))) hits++;
      }
      return { question: q, hits };
    })
    .filter((r) => r.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 5);

  // Top questions from prompts (word frequency)
  const wordCounts = new Map<string, number>();
  for (const p of promptTexts) {
    const words = p
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4);
    for (const w of words) {
      wordCounts.set(w, (wordCounts.get(w) ?? 0) + 1);
    }
  }
  const topQuestions = Array.from(wordCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word, hits]) => ({ question: word, hits }));

  // 4. Top products by mentions in prompts (best-effort, scans product names)
  const { data: products } = await supabase
    .from("products")
    .select("name,price")
    .eq("user_id", userId)
    .neq("status", "archived")
    .limit(200);
  const topProducts = (products ?? [])
    .map((p: any) => {
      const name = (p.name as string) ?? "";
      const lc = name.toLowerCase();
      let mentions = 0;
      if (lc) {
        for (const prompt of promptTexts) {
          if (prompt.toLowerCase().includes(lc)) mentions++;
        }
      }
      return {
        name,
        mentions,
        revenue: mentions * Number(p.price ?? 0),
      };
    })
    .sort((a, b) => b.mentions - a.mentions)
    .slice(0, 5);

  // 5. By source — message vs comment
  const bySource = [
    { name: "Messenger", value: messages },
    { name: "Comments", value: commentsCount },
  ];

  return {
    range: { from: fromIso, to: to.toISOString() },
    totals: {
      messages,
      comments: commentsCount,
      aiReplies: ai,
      handoffs,
      aiAccuracy,
      avgResponseMs,
      savedMinutes,
      conversionRate,
    },
    series,
    topProducts,
    topQuestions,
    topFaq,
    bySource,
  };
}

export function toCsvExport(snap: AnalyticsSnapshot): string {
  const headers = ["day", "messages", "comments", "aiReplies", "avgLatencyMs"];
  const rows = snap.series.map((s) => ({
    day: s.day,
    messages: s.messages,
    comments: s.comments,
    aiReplies: s.aiReplies,
    avgLatencyMs: Math.round(s.avgLatencyMs),
  }));
  return [headers.join(","), ...rows.map((r) => Object.values(r).join(","))].join("\n");
}
