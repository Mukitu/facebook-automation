# AI provider setup

SellMind AI generates replies with Google Gemini by default and falls back to Groq if Gemini is rate-limited or unavailable. You can pin a single provider with `AI_PROVIDER`.

## 1. Gemini (primary)

1. Visit <https://aistudio.google.com/app/apikey>.
2. Click **Create API key** → choose (or create) a Google Cloud project.
3. Copy the key → `GEMINI_API_KEY`.

Default model: `gemini-1.5-flash` (fast, cheap, good enough for chatbot replies). Override in code if you need Pro:

```ts
// lib/automation/context.ts
const GEMINI_MODEL = "gemini-1.5-pro";
```

### Quotas

- **Free tier:** 15 requests / minute, 1500 / day, 1M tokens / minute.
- **Paid tier:** much higher; enable billing in Google Cloud Console if you exceed the free quota.

## 2. Groq (fallback)

1. Visit <https://console.groq.com/keys>.
2. Sign up, create an API key.
3. Copy → `GROQ_API_KEY`.

Groq's free tier is generous and uses Llama 3.1 70B by default. Override the model in `lib/automation/context.ts` if you prefer Mixtral.

## 3. Choosing the provider

By default the engine tries Gemini first and falls back to Groq on error. To force one:

```bash
AI_PROVIDER=gemini
# or
AI_PROVIDER=groq
```

The decision is made in `lib/automation/context.ts` → `generate()`.

## 4. Cost & rate limits

The system prompt loads up to:

- 20 FAQ entries
- 30 active products
- 50 active knowledge rows (priority-policies always first)
- 12 most-recent conversation turns

That's roughly 2,000-4,000 input tokens per reply. With Gemini Flash at $0.075/M input you can run 10,000+ replies for under a dollar.

## 5. Quality

The engine scores each reply with `scoreConfidence()` — a heuristic that checks how much of the generated text is grounded in the loaded knowledge base. If the score drops below the user's `min_confidence` setting (default 0.55) the bot sends the `fallback_message` instead and marks the conversation for human handoff.

To improve quality:

- Add more products (the engine uses real prices, stock, descriptions).
- Authoritative reserved policies (store info, shipping, returns) take priority and shape every answer.
- Increase the `priority` field on knowledge entries to force a specific order.
- Switch to `gemini-1.5-pro` for complex questions.

## 6. Safety

- All prompts are server-side. We never expose `GEMINI_API_KEY` to the browser.
- Inbound messages are stripped of obvious PII patterns before being logged (`lib/automation/prompt.ts`).
- Replies are limited to 800 characters to keep Messenger happy.
