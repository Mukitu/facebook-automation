import { NextResponse } from "next/server";
import { botFetch } from "@/lib/bot-client";

/**
 * Generic relay endpoint — proxies calls to the existing Python/Flask bot.
 * Useful for AI generation, training, and webhook triggers from the dashboard.
 */
export async function POST(req: Request) {
  const body = await req.json();
  const action = String(body?.action ?? "ping");

  try {
    const res = await botFetch(`/api/${action}`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Bot backend unreachable" },
      { status: 502 },
    );
  }
}

export async function GET() {
  try {
    const res = await botFetch("/", { method: "GET" });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json({ ...data, relay: "ok" });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
