import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { sendMessengerMessage } from "@/lib/facebook/graph";
import { decryptPageToken } from "@/lib/automation/messenger";
import { rateLimit } from "@/lib/security/rate-limit";
import { logger } from "@/lib/security/logger";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  page_id: z.string().uuid(),
  sender_id: z.string().min(1),
  text: z.string().min(1).max(2000),
  handoff: z.boolean().optional(),
});

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = rateLimit({ key: `human-reply:${user.id}`, max: 60, windowMs: 60_000 });
  if (!rl.ok) return NextResponse.json({ error: "Too many" }, { status: 429 });

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch (e: any) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const { data: page, error } = await supabase
    .from("facebook_pages")
    .select("*")
    .eq("id", body.page_id)
    .eq("user_id", user.id)
    .single();
  if (error || !page) return NextResponse.json({ error: "Page not found" }, { status: 404 });

  const token = await decryptPageToken(page);
  if (!token) {
    return NextResponse.json({ error: "Reconnect page first" }, { status: 400 });
  }

  try {
    await sendMessengerMessage(body.sender_id, body.text, token, {
      messaging_type: "RESPONSE",
    });
  } catch (e: any) {
    logger.warn("Human reply failed", { error: e.message });
    return NextResponse.json({ error: e.message }, { status: 502 });
  }

  await supabase.from("messages").insert({
    user_id: user.id,
    page_id: body.page_id,
    sender_id: body.sender_id,
    content: body.text,
    direction: "outbound",
    is_ai_generated: false,
  });
  await supabase.from("conversations").insert({
    user_id: user.id,
    page_id: body.page_id,
    sender_id: body.sender_id,
    role: "assistant",
    content: body.text,
  });
  await supabase.from("activity_logs").insert({
    user_id: user.id,
    action: body.handoff ? "human_handoff_reply" : "human_reply",
    entity: "messages",
    entity_id: body.sender_id,
  });
  return NextResponse.json({ ok: true });
}
