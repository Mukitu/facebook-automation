import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: pages, error } = await supabase
    .from("facebook_pages")
    .select("id,page_id,page_name,page_avatar,ai_enabled,auto_reply_messages,auto_reply_comments,webhook_verified,token_expires_at")
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const now = Date.now();
  const list = (pages ?? []).map((p: any) => {
    const expMs = p.token_expires_at ? new Date(p.token_expires_at).getTime() : 0;
    const expiringSoon = expMs > 0 && expMs - now < 7 * 24 * 3600 * 1000;
    const expired = expMs > 0 && expMs < now;
    return { ...p, expiringSoon, expired };
  });

  return NextResponse.json({ pages: list });
}
