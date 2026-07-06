import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { PLAN_LIMITS, type PlanId } from "@/lib/billing/plans";
import { logger } from "@/lib/security/logger";

const VALID_PLANS: PlanId[] = ["free", "pro", "business"];

/**
 * Subscribe / change plan. Sets `subscriptions` row, computes a 30-day
 * billing period, logs a `billing_events` row, and returns the new state.
 */
export async function POST(req: NextRequest) {
  try {
    const { plan } = (await req.json()) as { plan: PlanId };
    if (!VALID_PLANS.includes(plan)) {
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const now = new Date();
    const periodEnd = new Date(now.getTime() + 30 * 86_400_000).toISOString();

    const { data: existing } = await supabase
      .from("subscriptions")
      .select("id,plan")
      .eq("user_id", user.id)
      .maybeSingle();

    const features = PLAN_LIMITS[plan];
    const upsert = {
      user_id: user.id,
      plan,
      status: "active",
      current_period_start: now.toISOString(),
      current_period_end: periodEnd,
      period_start: now.toISOString(),
      period_end: periodEnd,
      cancel_at: null,
      trial_ends_at: plan === "pro" ? new Date(now.getTime() + 14 * 86_400_000).toISOString() : null,
      cancel_at_period_end: false,
      features: features as unknown as Record<string, unknown>,
    };

    if (existing?.id) {
      const { error } = await supabase
        .from("subscriptions")
        .update(upsert)
        .eq("id", existing.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("subscriptions").insert(upsert);
      if (error) throw error;
    }

    await supabase.from("billing_events").insert({
      user_id: user.id,
      type: existing?.plan === plan ? "renewed" : existing ? "upgrade" : "created",
      plan,
      amount: plan === "free" ? 0 : plan === "pro" ? 29 : 99,
      currency: "USD",
      metadata: { source: "dashboard" },
    });

    return NextResponse.json({ ok: true, plan });
  } catch (e: any) {
    logger.error("billing/subscribe failed", { err: e?.message });
    return NextResponse.json(
      { error: e?.message ?? "Internal error" },
      { status: 500 },
    );
  }
}
