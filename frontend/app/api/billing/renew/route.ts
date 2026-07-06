import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/security/logger";

/**
 * Renew / re-charge the current subscription. Extends `current_period_end`
 * by 30 days and logs a `billing_events` row of type `renewed`.
 */
export async function POST() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { data: sub } = await supabase
      .from("subscriptions")
      .select("id,plan,current_period_end")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!sub?.id) {
      return NextResponse.json({ error: "No subscription" }, { status: 404 });
    }
    const anchor = sub.current_period_end
      ? new Date(sub.current_period_end)
      : new Date();
    const next = new Date(Math.max(anchor.getTime(), Date.now()) + 30 * 86_400_000);
    const updates = {
      status: "active",
      current_period_start: new Date().toISOString(),
      current_period_end: next.toISOString(),
      period_end: next.toISOString(),
      cancel_at: null,
      cancel_at_period_end: false,
    };
    await supabase.from("subscriptions").update(updates).eq("id", sub.id);
    await supabase.from("billing_events").insert({
      user_id: user.id,
      type: "renewed",
      plan: sub.plan,
      amount: sub.plan === "free" ? 0 : sub.plan === "pro" ? 29 : 99,
      metadata: {},
    });
    return NextResponse.json({ ok: true, period_end: next.toISOString() });
  } catch (e: any) {
    logger.error("billing/renew failed", { err: e?.message });
    return NextResponse.json(
      { error: e?.message ?? "Internal error" },
      { status: 500 },
    );
  }
}
