import { NextResponse } from "next/server";
import { botFetch } from "@/lib/bot-client";

/**
 * Proxy to existing Flask bot for live AI reply generation.
 * Falls back to a structured error if the bot isn't reachable.
 */
export async function POST(req: Request) {
  const { message, context = "" } = await req.json();
  if (!message) {
    return NextResponse.json({ error: "message is required" }, { status: 400 });
  }

  try {
    const res = await botFetch("/api/generate", {
      method: "POST",
      body: JSON.stringify({ message, context }),
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (e: any) {
    return NextResponse.json(
      {
        reply:
          "The AI service is unreachable. Please make sure your Python/Flask bot is running and BOT_API_URL is configured.",
        error: e.message,
      },
      { status: 200 },
    );
  }
}
