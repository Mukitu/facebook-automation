/**
 * AI provider abstraction. Gemini is primary; Groq is the fallback
 * path used for direct generation from the Next.js runtime (the existing
 * Flask bot stays as a parallel path).
 */
import { logger } from "@/lib/security/logger";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent";

type Provider = "gemini" | "groq";

export type GenerateInput = {
  systemPrompt: string;
  userMessage: string;
  history?: { role: "user" | "assistant"; content: string }[];
  temperature?: number;
  provider?: Provider;
};

export type GenerateOutput = {
  text: string;
  provider: Provider;
  tokensIn?: number;
  tokensOut?: number;
  latencyMs: number;
};

export class AIError extends Error {
  status: number;
  constructor(msg: string, status = 502) {
    super(msg);
    this.status = status;
  }
}

async function callGemini(input: GenerateInput): Promise<GenerateOutput> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new AIError("GEMINI_API_KEY not configured", 500);

  const contents: any[] = [];
  for (const h of input.history ?? []) {
    contents.push({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: h.content }],
    });
  }
  contents.push({ role: "user", parts: [{ text: input.userMessage }] });

  const start = Date.now();
  const res = await fetch(`${GEMINI_URL}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: input.systemPrompt }] },
      contents,
      generationConfig: {
        temperature: input.temperature ?? 0.7,
        maxOutputTokens: 512,
        topP: 0.95,
        topK: 40,
      },
    }),
    cache: "no-store",
  });
  const latencyMs = Date.now() - start;
  if (!res.ok) {
    const text = await res.text();
    logger.warn("Gemini error", { status: res.status, body: text.slice(0, 200) });
    throw new AIError(`Gemini ${res.status}`, res.status);
  }
  const json = (await res.json()) as any;
  const text =
    json?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("\n") ?? "";
  return {
    text,
    provider: "gemini",
    tokensIn: json?.usageMetadata?.promptTokenCount,
    tokensOut: json?.usageMetadata?.candidatesTokenCount,
    latencyMs,
  };
}

async function callGroq(input: GenerateInput): Promise<GenerateOutput> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new AIError("GROQ_API_KEY not configured", 500);

  const messages: any[] = [
    { role: "system", content: input.systemPrompt },
    ...(input.history ?? []).map((h) => ({ role: h.role, content: h.content })),
    { role: "user", content: input.userMessage },
  ];
  const start = Date.now();
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages,
      temperature: input.temperature ?? 0.7,
      max_tokens: 512,
    }),
    cache: "no-store",
  });
  const latencyMs = Date.now() - start;
  if (!res.ok) {
    logger.warn("Groq error", { status: res.status });
    throw new AIError(`Groq ${res.status}`, res.status);
  }
  const json = (await res.json()) as any;
  const text = json?.choices?.[0]?.message?.content ?? "";
  return {
    text,
    provider: "groq",
    tokensIn: json?.usage?.prompt_tokens,
    tokensOut: json?.usage?.completion_tokens,
    latencyMs,
  };
}

/**
 * Auto-routing generator. Tries Gemini first; falls back to Groq on failure.
 */
export async function generate(input: GenerateInput): Promise<GenerateOutput> {
  const provider = input.provider ?? "gemini";
  try {
    if (provider === "gemini") return await callGemini(input);
    return await callGroq(input);
  } catch (e) {
    logger.warn("Primary AI failed, trying fallback", { error: (e as Error).message });
    try {
      return await callGroq(input);
    } catch (e2) {
      logger.error("All AI providers failed", { error: (e2 as Error).message });
      throw e2;
    }
  }
}

/**
 * Heuristic confidence score (0..1). Higher when reply is concise,
 * contains no error markers, and the user message had overlap with
 * a known keyword. Useful when the LLM doesn't expose confidence.
 */
export function scoreConfidence(reply: string, knowledge: string): number {
  const trimmed = reply.trim();
  if (trimmed.length < 8) return 0.2;
  if (trimmed.length > 700) return 0.5;
  if (/sorry|don't know|uncertain|cannot help/i.test(trimmed)) return 0.3;
  if (knowledge.trim().length === 0) return 0.5;
  // crude overlap score
  const tokens = new Set(
    knowledge.toLowerCase().split(/\W+/).filter((w) => w.length > 4),
  );
  const replyTokens = trimmed.toLowerCase().split(/\W+/);
  const hits = replyTokens.filter((t) => tokens.has(t)).length;
  const overlap = hits / Math.max(1, replyTokens.length);
  return Math.min(0.99, 0.45 + overlap * 1.5);
}
