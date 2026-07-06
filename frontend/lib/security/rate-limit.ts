/**
 * In-memory token bucket rate limiter.
 * For production at scale you'd swap this for Upstash/Redis. Kept as
 * a real implementation here so it works in dev and single-instance prod.
 */

type Bucket = {
  count: number;
  resetAt: number;
};

type Store = Map<string, Bucket>;

const globalAny = globalThis as unknown as { __rateLimit?: Store };

function getStore(): Store {
  if (!globalAny.__rateLimit) globalAny.__rateLimit = new Map();
  return globalAny.__rateLimit!;
}

export function rateLimit({
  key,
  max = 30,
  windowMs = 60_000,
}: {
  key: string;
  max?: number;
  windowMs?: number;
}): { ok: boolean; remaining: number; resetAt: number } {
  const store = getStore();
  const now = Date.now();
  const bucket = store.get(key);

  if (!bucket || bucket.resetAt < now) {
    const fresh = { count: 1, resetAt: now + windowMs };
    store.set(key, fresh);
    return { ok: true, remaining: max - 1, resetAt: fresh.resetAt };
  }

  bucket.count += 1;
  if (bucket.count > max) {
    return { ok: false, remaining: 0, resetAt: bucket.resetAt };
  }
  return { ok: true, remaining: max - bucket.count, resetAt: bucket.resetAt };
}

export function rateLimitResponse(headers: Record<string, string>) {
  return new Response(JSON.stringify({ error: "Too many requests" }), {
    status: 429,
    headers: { "Content-Type": "application/json", ...headers },
  });
}
