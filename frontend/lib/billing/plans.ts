/**
 * Plan limits & feature gating — mirrors PRICING_PLANS in lib/config.ts.
 * Used by server-side middleware, server actions, and the dashboard UI
 * to lock/upgrade features based on the user's current plan.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export type PlanId = "free" | "pro" | "business";

export type PlanLimits = {
  maxPages: number;
  maxRepliesPerMonth: number;
  maxScheduledPosts: number;
  maxProducts: number;
  maxFaq: number;
  maxKnowledge: number;
  analyticsRetentionDays: number;
  customBranding: boolean;
  teamAccess: boolean;
  prioritySupport: boolean;
  advancedAnalytics: boolean;
};

export type CounterKey =
  | "maxPages"
  | "maxRepliesPerMonth"
  | "maxScheduledPosts"
  | "maxProducts"
  | "maxFaq"
  | "maxKnowledge";

export const COUNTER_TO_USAGE: Record<CounterKey, Counter> = {
  maxPages: "pages",
  maxRepliesPerMonth: "replies",
  maxScheduledPosts: "scheduledPosts",
  maxProducts: "products",
  maxFaq: "faq",
  maxKnowledge: "knowledge",
};

export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  free: {
    maxPages: 1,
    maxRepliesPerMonth: 100,
    maxScheduledPosts: 10,
    maxProducts: 25,
    maxFaq: 20,
    maxKnowledge: 20,
    analyticsRetentionDays: 7,
    customBranding: false,
    teamAccess: false,
    prioritySupport: false,
    advancedAnalytics: false,
  },
  pro: {
    maxPages: 5,
    maxRepliesPerMonth: 5_000,
    maxScheduledPosts: 200,
    maxProducts: 500,
    maxFaq: 500,
    maxKnowledge: 500,
    analyticsRetentionDays: 90,
    customBranding: true,
    teamAccess: false,
    prioritySupport: true,
    advancedAnalytics: true,
  },
  business: {
    maxPages: Number.POSITIVE_INFINITY,
    maxRepliesPerMonth: Number.POSITIVE_INFINITY,
    maxScheduledPosts: Number.POSITIVE_INFINITY,
    maxProducts: Number.POSITIVE_INFINITY,
    maxFaq: Number.POSITIVE_INFINITY,
    maxKnowledge: Number.POSITIVE_INFINITY,
    analyticsRetentionDays: 365,
    customBranding: true,
    teamAccess: true,
    prioritySupport: true,
    advancedAnalytics: true,
  },
};

export const PLAN_ORDER: PlanId[] = ["free", "pro", "business"];

export function limitsFor(plan: PlanId | null | undefined): PlanLimits {
  return PLAN_LIMITS[(plan ?? "free") as PlanId] ?? PLAN_LIMITS.free;
}

export type Counter = "pages" | "replies" | "scheduledPosts" | "products" | "faq" | "knowledge";

export type Usage = Record<Counter, number>;

/**
 * Look up the user's current subscription and current usage counts.
 * Usage is computed live from the relevant tables for the current user.
 */
export async function loadUsage(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ plan: PlanId; status: string; limits: PlanLimits; usage: Usage; limitsReached: Counter[] }> {
  const [{ data: sub }, counts] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("plan,status")
      .eq("user_id", userId)
      .maybeSingle(),
    Promise.all([
      supabase
        .from("facebook_pages")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId),
      supabase
        .from("scheduled_posts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .neq("status", "published"),
      supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .neq("status", "archived"),
      supabase
        .from("faq")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId),
      supabase
        .from("knowledge")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("is_active", true),
      supabase
        .from("reply_logs")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", startOfMonth()),
    ]),
  ]);

  const plan: PlanId = (sub?.plan as PlanId) ?? "free";
  const status = sub?.status ?? "active";
  const limits = limitsFor(plan);

  const usage: Usage = {
    pages: counts[0].count ?? 0,
    scheduledPosts: counts[1].count ?? 0,
    products: counts[2].count ?? 0,
    faq: counts[3].count ?? 0,
    knowledge: counts[4].count ?? 0,
    replies: counts[5].count ?? 0,
  };

  const limitsReached: Counter[] = [];
  (Object.keys(COUNTER_TO_USAGE) as CounterKey[]).forEach((key) => {
    const counter = COUNTER_TO_USAGE[key];
    const cap = limits[key];
    if (Number.isFinite(cap) && usage[counter] >= cap) {
      limitsReached.push(counter);
    }
  });

  return { plan, status, limits, usage, limitsReached };
}

function startOfMonth(): string {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}

/**
 * Returns true if the user can perform the action. Pass the counter to
 * check, e.g. "pages" → makes sure connected pages < maxPages.
 */
export async function canUse(
  supabase: SupabaseClient,
  userId: string,
  counter: Counter,
): Promise<{ allowed: boolean; plan: PlanId; limit: number; used: number }> {
  const { plan, limits, usage } = await loadUsage(supabase, userId);
  const key = ({
    pages: "maxPages",
    replies: "maxRepliesPerMonth",
    scheduledPosts: "maxScheduledPosts",
    products: "maxProducts",
    faq: "maxFaq",
    knowledge: "maxKnowledge",
  } as const)[counter] as CounterKey;
  const limit = limits[key];
  return {
    allowed: !Number.isFinite(limit) || usage[counter] < limit,
    plan,
    limit,
    used: usage[counter],
  };
}
