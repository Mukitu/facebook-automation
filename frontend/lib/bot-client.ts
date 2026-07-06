import { cookies } from "next/headers";
import { createClient as createServerSupabase } from "@/lib/supabase/server";

const BOT_BASE = process.env.NEXT_PUBLIC_BOT_API_URL ?? "http://localhost:5000";

function getApiKey() {
  return process.env.BOT_API_KEY ?? "";
}

export async function botFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers ?? {});
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const apiKey = getApiKey();
  if (apiKey) headers.set("X-Api-Key", apiKey);

  try {
    const supabase = await createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) headers.set("X-User-Id", user.id);
  } catch {
    // ignore — auth not available in some scenarios
  }

  return fetch(`${BOT_BASE}${path}`, { ...init, headers, cache: "no-store" });
}
