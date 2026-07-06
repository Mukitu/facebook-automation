import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { decrypt } from "@/lib/security/encryption";
import { refreshPageToken } from "@/lib/facebook/graph";
import { encrypt } from "@/lib/security/encryption";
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

  const rl = rateLimit({ key: `fb-refresh:${user.id}`, max: 10, windowMs: 60_000 });
  if (!rl.ok) return NextResponse.json({ error: "Too many" }, { status: 429 });

  const { data: page, error: pageErr } = await supabase
    .from("facebook_pages")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (pageErr || !page) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  const existing = `${(page as any).token_iv}.${(page as any).token_ciphertext}.${(page as any).token_auth_tag}`;
  const currentToken = decrypt(existing);
  if (!currentToken) {
    return NextResponse.json(
      { error: "Reconnect required — stored token cannot be decrypted." },
      { status: 400 },
    );
  }

  try {
    const result = await refreshPageToken((page as any).page_id, currentToken);
    const payload = encrypt(result.access_token);
    const [iv, ciphertext, authTag] = payload.split(".");
    const expiresAt = new Date(Date.now() + result.expires_in * 1000).toISOString();

    await supabase
      .from("facebook_pages")
      .update({
        token_iv: iv,
        token_ciphertext: ciphertext,
        token_auth_tag: authTag,
        token_expires_at: expiresAt,
      })
      .eq("id", id)
      .eq("user_id", user.id);

    await supabase.from("activity_logs").insert({
      user_id: user.id,
      action: "facebook_page_token_refreshed",
      entity: "facebook_pages",
      entity_id: id,
    });

    return NextResponse.json({ ok: true, expiresAt });
  } catch (e: any) {
    logger.error("Token refresh failed", { error: e.message });
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
