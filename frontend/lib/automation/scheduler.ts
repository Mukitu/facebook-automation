/**
 * Scheduler engine — compute next run, publish to FB, retry with backoff.
 *
 * Works for one-time, daily, weekly and monthly recurrences. Designed to be
 * called from a Vercel Cron / Supabase pg_cron endpoint `POST /api/scheduler/tick`
 * once per minute. Each call processes up to `BATCH` due posts.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decrypt } from "@/lib/security/encryption";
import { logger } from "@/lib/security/logger";
import {
  describeRecurrence as describeRecurrenceShared,
  nextRunAt as nextRunAtShared,
  type Recurrence,
} from "@/lib/automation/scheduler-shared";

export { describeRecurrenceShared as describeRecurrence, nextRunAtShared as nextRunAt };
export type { Recurrence };

export const BATCH = 25;

export type SchedulerTickResult = {
  processed: number;
  published: number;
  failed: number;
  requeued: number;
};

function toUtc(date: string | Date): Date {
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return new Date();
  return d;
}

// Internal aliases so the rest of the file can keep its existing call sites.
function nextRunAt(
  recurrence: Recurrence,
  base: Date,
  recurrenceDays: number[] = [],
): Date | null {
  return nextRunAtShared(recurrence, base, recurrenceDays);
}

function describeRecurrence(p: {
  recurrence: string;
  recurrence_days?: number[] | null;
  recurrence_end?: string | null;
  timezone?: string | null;
}): string {
  return describeRecurrenceShared(p);
}

type DueRow = {
  id: string;
  user_id: string;
  page_id: string | null;
  content: string;
  title: string | null;
  media_urls: string[];
  recurrence: string;
  recurrence_days: number[] | null;
  recurrence_end: string | null;
  retry_count: number;
  max_retries: number;
  timezone: string | null;
  scheduled_at: string;
  next_run_at: string | null;
  last_run_at: string | null;
};

/**
 * Pull `BATCH` due posts. Rows are picked up where:
 *  status = pending, not draft, not paused, and (scheduled_at <= now
 *  OR (next_run_at <= now AND recurrence <> 'one_time'))
 */
export async function fetchDuePosts(
  supabase: SupabaseClient,
  now = new Date(),
): Promise<DueRow[]> {
  const stamp = now.toISOString();
  const { data, error } = await supabase
    .from("scheduled_posts")
    .select(
      "id,user_id,page_id,content,title,media_urls,recurrence,recurrence_days,recurrence_end,retry_count,max_retries,timezone,scheduled_at,next_run_at,last_run_at",
    )
    .eq("status", "pending")
    .eq("is_draft", false)
    .eq("is_paused", false)
    .or(`scheduled_at.lte.${stamp}${",next_run_at.lte." + stamp}`)
    .limit(BATCH);
  if (error) {
    logger.error("Scheduler.fetchDuePosts failed", { err: error.message });
    return [];
  }
  return (data ?? []) as DueRow[];
}

/**
 * Publish a single post via the Graph API. The page access token is
 * stored encrypted; we decrypt here just before the HTTP call so it
 * never leaves server memory unencrypted for long.
 */
async function publishOne(
  supabase: SupabaseClient,
  row: DueRow,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (!row.page_id) return { ok: false, error: "No page_id" };

  const { data: page } = await supabase
    .from("facebook_pages")
    .select("page_id,page_access_token")
    .eq("id", row.page_id)
    .maybeSingle();
  if (!page) return { ok: false, error: "Page not found" };

  let token: string | null = null;
  if (page.page_access_token) token = decrypt(page.page_access_token);
  if (!token) return { ok: false, error: "Missing page access token" };

  try {
    const body: Record<string, unknown> = { message: row.content };
    if (row.media_urls && row.media_urls.length) {
      body.link = row.media_urls[0];
    }
    const url = new URL(`https://graph.facebook.com/${process.env.FB_API_VERSION ?? "v19.0"}/${page.page_id}/feed`);
    url.searchParams.set("access_token", token);
    const res = await fetch(url.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: any = text;
    try {
      json = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    if (!res.ok || json?.error) {
      const msg = json?.error?.message ?? `HTTP ${res.status}`;
      return { ok: false, error: msg };
    }
    return { ok: true, id: json?.id ?? "" };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? String(e) };
  }
}

export async function logPublish(
  supabase: SupabaseClient,
  row: DueRow,
  status: "published" | "failed",
  error: string | null,
  response: unknown,
): Promise<void> {
  try {
    await supabase.from("post_publish_log").insert({
      user_id: row.user_id,
      post_id: row.id,
      page_id: row.page_id,
      status,
      error,
      response: (response as any) ?? {},
    });
  } catch (e: any) {
    logger.warn("Failed to write publish_log", { err: e?.message });
  }
}

/**
 * Tick handler — invoke from cron, every minute.
 */
export async function tickScheduler(
  supabase: SupabaseClient,
  now = new Date(),
): Promise<SchedulerTickResult> {
  const due = await fetchDuePosts(supabase, now);
  let published = 0;
  let failed = 0;
  let requeued = 0;

  for (const row of due) {
    const result = await publishOne(supabase, row);
    const stamp = now.toISOString();

    if (result.ok) {
      await logPublish(supabase, row, "published", null, { id: result.id });

      // One-time posts just complete. Recurring posts advance next_run_at.
      if (row.recurrence === "one_time") {
        await supabase
          .from("scheduled_posts")
          .update({
            status: "published",
            published_at: stamp,
            last_run_at: stamp,
            next_run_at: null,
          })
          .eq("id", row.id);
      } else {
        const base =
          row.next_run_at ? toUtc(row.next_run_at) : toUtc(row.scheduled_at);
        const next = nextRunAt(
          row.recurrence as never,
          base,
          row.recurrence_days ?? [],
        );
        const updates: Record<string, unknown> = {
          last_run_at: stamp,
          next_run_at: next ? next.toISOString() : null,
        };
        if (
          row.recurrence_end &&
          next &&
          next.getTime() > new Date(row.recurrence_end).getTime()
        ) {
          updates.status = "published";
          updates.published_at = stamp;
        }
        await supabase
          .from("scheduled_posts")
          .update(updates)
          .eq("id", row.id);
        requeued++;
      }
      published++;
      continue;
    }

    // Failed: retry with backoff up to max_retries.
    const nextRetry = row.retry_count + 1;
    await logPublish(supabase, row, "failed", result.error, {});
    if (nextRetry >= (row.max_retries ?? 3)) {
      await supabase
        .from("scheduled_posts")
        .update({
          status: "failed",
          last_error: result.error,
          last_run_at: stamp,
          next_run_at: null,
          retry_count: nextRetry,
        })
        .eq("id", row.id);
    } else {
      // Exponential backoff: 30s, 2m, 8m
      const delaySec = 30 * Math.pow(4, nextRetry - 1);
      const next = new Date(Date.now() + delaySec * 1000);
      await supabase
        .from("scheduled_posts")
        .update({
          last_error: result.error,
          last_run_at: stamp,
          next_run_at: next.toISOString(),
          retry_count: nextRetry,
        })
        .eq("id", row.id);
      requeued++;
    }
    failed++;
  }

  return {
    processed: published + failed,
    published,
    failed,
    requeued,
  };
}
