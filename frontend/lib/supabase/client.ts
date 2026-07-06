import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser-side Supabase client. Reads URL + anon key from public env vars.
 * During `next build` envs may be empty, so fall back to harmless placeholders
 * that satisfy the @supabase/ssr URL/key validators. The real values are
 * always used at runtime — only static prerendering uses the fallback.
 */
export function createClient() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    "https://placeholder.supabase.co";
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "placeholder-anon-key-for-build-only";
  return createBrowserClient(url, key);
}
