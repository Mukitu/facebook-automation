import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/security/rate-limit";
import { logger } from "@/lib/security/logger";

export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = rateLimit({ key: `fb-disc:${user.id}`, max: 20, windowMs: 60_000 });
  if (!rl.ok) return NextResponse.json({ error: "Too many" }, { status: 429 });

  const { error } = await supabase
    .from("facebook_pages")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    logger.warn("Disconnect failed", { error: error.message });
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await supabase.from("activity_logs").insert({
    user_id: user.id,
    action: "facebook_page_disconnected",
    entity: "facebook_pages",
    entity_id: id,
  });

  return NextResponse.json({ ok: true });
}
