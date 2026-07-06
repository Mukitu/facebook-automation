import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { tickScheduler } from "@/lib/automation/scheduler";
import { logger } from "@/lib/security/logger";

/**
 * Scheduler tick — call from Vercel Cron or Supabase pg_cron every minute.
 * Secured via a shared secret in the `x-cron-secret` header.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret) {
    const provided = req.headers.get("x-cron-secret");
    if (provided !== secret) {
      logger.warn("Scheduler tick: bad secret");
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }
  try {
    const supabase = await createClient();
    const result = await tickScheduler(supabase);
    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    logger.error("Scheduler tick crashed", { err: e?.message });
    return NextResponse.json(
      { ok: false, error: e?.message ?? "Internal error" },
      { status: 500 },
    );
  }
}

export async function GET() {
  return NextResponse.json({ ok: true, hint: "POST to tick" });
}
