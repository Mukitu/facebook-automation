import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { replyToComment } from "@/lib/facebook/graph";
import { decryptPageToken } from "@/lib/automation/messenger";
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

  const rl = rateLimit({ key: `comment-approve:${user.id}`, max: 60, windowMs: 60_000 });
  if (!rl.ok) return NextResponse.json({ error: "Too many" }, { status: 429 });

  const { data: row, error } = await supabase
    .from("comments_queue")
    .select("*, page:facebook_pages(*)")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !row) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const page = (row as any).page;
  const token = await decryptPageToken(page);
  if (!token) {
    return NextResponse.json({ error: "Reconnect page first" }, { status: 400 });
  }

  try {
    await replyToComment(
      (row as any).comment_id,
      (row as any).ai_suggested ?? "",
      token,
    );
    await supabase
      .from("comments_queue")
      .update({ status: "sent" })
      .eq("id", id);
    await supabase
      .from("comments")
      .update({ is_ai_replied: true, status: "replied" })
      .eq("user_id", user.id)
      .eq("comment_id", (row as any).comment_id);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    logger.warn("Approve failed", { error: e.message });
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
