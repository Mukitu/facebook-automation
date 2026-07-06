import type { SupabaseClient } from "@supabase/supabase-js";
import {
  RESERVED_POLICY_CATEGORIES,
  type PolicyCategory,
} from "@/lib/automation/policies";

export type AiSettings = {
  business_name: string | null;
  business_description: string | null;
  language: string;
  tone: string;
  emoji_enabled: boolean;
  business_hours: {
    enabled: boolean;
    tz: string;
    schedule: { day: number; open: string; close: string }[];
  };
  holiday_mode: boolean;
  holiday_message: string | null;
  fallback_message: string;
  reply_delay_ms: number;
  typing_indicator: boolean;
  human_handoff_keywords: string[];
  min_confidence: number;
};

export type KnowledgeContext = {
  faq: { question: string; answer: string }[];
  products: {
    name: string;
    price: number;
    currency: string;
    description: string | null;
    stock: number;
  }[];
  knowledge: { title: string; content: string; category?: string }[];
  policies: Record<PolicyCategory, { title: string; content: string }>;
  raw: string;
};

export async function loadAiSettings(
  supabase: SupabaseClient,
  userId: string,
): Promise<AiSettings> {
  const { data } = await supabase
    .from("ai_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  return normalizeSettings(data);
}

export function normalizeSettings(row: any | null): AiSettings {
  return {
    business_name: row?.business_name ?? null,
    business_description: row?.business_description ?? null,
    language: row?.language ?? "en",
    tone: row?.tone ?? "friendly",
    emoji_enabled: row?.emoji_enabled ?? true,
    business_hours: row?.business_hours ?? {
      enabled: false,
      tz: "UTC",
      schedule: [],
    },
    holiday_mode: row?.holiday_mode ?? false,
    holiday_message: row?.holiday_message ?? null,
    fallback_message:
      row?.fallback_message ?? "Thanks! A teammate will reply shortly.",
    reply_delay_ms: row?.reply_delay_ms ?? 1200,
    typing_indicator: row?.typing_indicator ?? true,
    human_handoff_keywords: row?.human_handoff_keywords ?? [],
    min_confidence: row?.min_confidence ?? 0.55,
  };
}

export async function loadKnowledge(
  supabase: SupabaseClient,
  userId: string,
): Promise<KnowledgeContext> {
  const [faq, products, knowledge] = await Promise.all([
    supabase
      .from("faq")
      .select("question,answer")
      .eq("user_id", userId)
      .eq("is_active", true)
      .limit(20),
    supabase
      .from("products")
      .select("name,price,currency,description,stock")
      .eq("user_id", userId)
      .eq("status", "active")
      .limit(30),
    // Pull every active knowledge row, then split in code so reserved
    // priority policies bubble to the top of the system prompt.
    supabase
      .from("knowledge")
      .select("title,content,category,priority")
      .eq("user_id", userId)
      .eq("is_active", true)
      .order("priority", { ascending: false })
      .limit(50),
  ]);

  const faqRows = (faq.data ?? []) as any[];
  const productRows = (products.data ?? []) as any[];
  const knowledgeRows = (knowledge.data ?? []) as any[];

  // Build the reserved-policies map (always included in prompt).
  const policies = Object.fromEntries(
    RESERVED_POLICY_CATEGORIES.map((c) => [c, { title: c, content: "" }]),
  ) as Record<PolicyCategory, { title: string; content: string }>;

  const customKnowledge: any[] = [];
  for (const k of knowledgeRows) {
    if (RESERVED_POLICY_CATEGORIES.includes(k.category)) {
      policies[k.category as PolicyCategory] = {
        title: k.title ?? k.category,
        content: k.content ?? "",
      };
    } else {
      customKnowledge.push(k);
    }
  }

  const lines: string[] = [];

  // 1) Reserved priority policies — always-on context.
  const configuredPolicies = RESERVED_POLICY_CATEGORIES
    .map((c) => policies[c])
    .filter((p) => p.content);
  if (configuredPolicies.length) {
    lines.push("=== Priority policies (ALWAYS honor these first) ===");
    for (const p of configuredPolicies) {
      if (p.title === "store_info") {
        // Pretty-print the structured store info so the model can read it.
        try {
          const obj = JSON.parse(p.content);
          const parts: string[] = [];
          if (obj.name) parts.push(`Name: ${obj.name}`);
          if (obj.address) parts.push(`Address: ${obj.address}`);
          if (obj.email) parts.push(`Email: ${obj.email}`);
          if (obj.phone) parts.push(`Phone: ${obj.phone}`);
          if (obj.website) parts.push(`Website: ${obj.website}`);
          lines.push(`# ${p.title}\n${parts.join("\n") || p.content}`);
        } catch {
          lines.push(`# ${p.title}\n${p.content}`);
        }
      } else {
        lines.push(`# ${p.title}\n${p.content}`);
      }
    }
  }

  // 2) Products
  if (productRows.length) {
    lines.push("\n=== Products ===");
    for (const p of productRows) {
      lines.push(
        `- ${p.name} | ${p.currency ?? "USD"} ${p.price} | stock: ${p.stock}${
          p.description ? " | " + p.description : ""
        }`,
      );
    }
  }

  // 3) FAQ
  if (faqRows.length) {
    lines.push("\n=== FAQ ===");
    for (const f of faqRows) {
      lines.push(`Q: ${f.question}\nA: ${f.answer}`);
    }
  }

  // 4) Custom knowledge
  if (customKnowledge.length) {
    lines.push("\n=== Knowledge ===");
    for (const k of customKnowledge) {
      lines.push(`# ${k.title}\n${k.content}`);
    }
  }

  return {
    faq: faqRows,
    products: productRows,
    knowledge: knowledgeRows,
    policies,
    raw: lines.join("\n"),
  };
}

const TONE_GUIDANCE: Record<string, string> = {
  friendly: "warm, friendly and conversational, like a friend who sells the product.",
  professional: "polished, professional and confident.",
  sales: "energetic, value-driven and closing-oriented, focused on moving the customer to buy.",
  short: "ultra-brief, 1-2 sentences max, direct.",
  long: "detailed, thorough and explanatory, well-structured.",
};

export function buildSystemPrompt(settings: AiSettings, context: KnowledgeContext): string {
  const tone = TONE_GUIDANCE[settings.tone] ?? TONE_GUIDANCE.friendly;
  const emoji = settings.emoji_enabled ? "Use emoji sparingly to feel human." : "Do not use emoji.";
  const holiday = settings.holiday_mode
    ? `We are currently in holiday mode. Greet with: "${settings.holiday_message ?? "Happy holidays!"}" before continuing.`
    : "";

  return `You are the AI assistant for "${settings.business_name ?? "the business"}".
${
    settings.business_description
      ? `About the business: ${settings.business_description}\n`
      : ""
  }Language: ${settings.language}.
Tone: ${tone}
${emoji}
${holiday}

Knowledge base:
${context.raw || "(No products or FAQs configured yet — let the customer know you'll get back to them.)"}

Rules:
- ALWAYS search the "Priority policies" section first. Store info, shipping, returns, payments and business hours are authoritative — if a customer asks about them, answer from there before falling back to general knowledge.
- Reply in the customer's language when possible.
- Never claim to be a human. If asked, say you are the AI assistant for the business.
- Keep replies focused and on-brand.
- For product/price/stock questions, only use the knowledge base above.
- If you don't know the answer, say you'll forward to the team.
- Do not make up data. If the knowledge base is empty, ask the customer what they need and offer to escalate.
- If a customer asks for a human or uses the words: ${(settings.human_handoff_keywords || []).join(", ") || "(none)"}, tell them a teammate will follow up.
`.trim();
}

export function isWithinBusinessHours(settings: AiSettings, now = new Date()): boolean {
  if (!settings.business_hours?.enabled) return true;
  if (settings.business_hours.schedule.length === 0) return true;
  const tz = settings.business_hours.tz || "UTC";
  // Get current hour in target tz
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "short",
    hour: "2-digit",
    hour12: false,
    minute: "2-digit",
  });
  const parts = formatter.formatToParts(now);
  const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const day = dayMap[weekday] ?? 0;
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const minutesNow = hour * 60 + minute;

  const today = settings.business_hours.schedule.find((s) => s.day === day);
  if (!today) return false;
  const [oH, oM] = today.open.split(":").map(Number);
  const [cH, cM] = today.close.split(":").map(Number);
  const open = oH * 60 + oM;
  const close = cH * 60 + cM;
  return minutesNow >= open && minutesNow <= close;
}

export function detectHandoff(text: string, keywords: string[]): boolean {
  if (!keywords.length) return false;
  const lc = text.toLowerCase();
  return keywords.some((k) => lc.includes(k.toLowerCase()));
}

const SPAM_PATTERNS = [
  /\b(?:viagra|cialis|crypto airdrop|free bitcoin|click here|buy now)\b/i,
  /(http|https):\/\/[^\s]+/i, // any link in a comment is suspicious
  /[A-Z]{20,}/, // shouting
  /(.)\1{8,}/, // repeated chars
  /\b(?:dm me|whatsapp me|telegram)\b/i,
];

export function isSpam(text: string): boolean {
  return SPAM_PATTERNS.some((p) => p.test(text));
}
