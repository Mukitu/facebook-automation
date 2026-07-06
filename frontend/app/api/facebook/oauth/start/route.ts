import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildOAuthUrl } from "@/lib/facebook/oauth";
import { rateLimit } from "@/lib/security/rate-limit";
import { logger } from "@/lib/security/logger";
import crypto from "crypto";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = rateLimit({ key: `fb-oauth-start:${user.id}`, max: 10, windowMs: 60_000 });
  if (!rl.ok) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const statePayload = {
    uid: user.id,
    nonce: crypto.randomBytes(16).toString("hex"),
    exp: Date.now() + 5 * 60_000,
  };
  const state = Buffer.from(JSON.stringify(statePayload)).toString("base64url");

  try {
    const url = buildOAuthUrl(state);
    return NextResponse.redirect(url);
  } catch (e: any) {
    logger.error("Failed to build OAuth URL", { error: e.message });
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
