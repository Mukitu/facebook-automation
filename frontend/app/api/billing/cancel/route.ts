import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/security/logger";

/**
 * Cancel the active subscription. Keeps the current plan active until the
 * end of the billing period (`cancel_at_period_end`), then downgrades to free.
 */
export async function POST(req: NextRequest) {
  try {
    const { immediate = false } = (await req.json().catch(() => ({}))) as {
      immediate?: boolean;
    };

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: sub } = await supabase
      .from("subscriptions")
      .select("id,plan,period_end")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!sub?.id) {
      return NextResponse.json({ error: "No active subscription" }, { status: 404 });
    }

    if (immediate) {
      await supabase
        .from("subscriptions")
        .update({
          plan: "free",
          status: "cancelled",
          cancel_at: new Date().toISOString(),
          cancel_at_period_end: true,
        })
        .eq("id", sub.id);
    } else {
      await supabase
        .from("subscriptions")
        .update({
          cancel_at: sub.period_end,
          cancel_at_period_end: true,
        })
        .eq("id", sub.id);
    }

    await supabase.from("billing_events").insert({
      user_id: user.id,
      type: "cancelled",
      plan: sub.plan,
      amount: 0,
      metadata: { immediate },
    });

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    logger.error("billing/cancel failed", { err: e?.message });
    return NextResponse.json(
      { error: e?.message ?? "Internal error" },
      { status: 500 },
    );
  }
}
