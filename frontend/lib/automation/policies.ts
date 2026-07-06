import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Reserved priority categories that are *always* loaded into the AI
 * system prompt. Each maps to a single `knowledge` row per user.
 */
export const RESERVED_POLICY_CATEGORIES = [
  "store_info",
  "shipping",
  "returns",
  "payments",
  "business_hours",
] as const;

export type PolicyCategory = (typeof RESERVED_POLICY_CATEGORIES)[number];

export type StoreInfoPayload = {
  name?: string;
  address?: string;
  email?: string;
  phone?: string;
  website?: string;
};

export type BusinessPolicyInput = {
  store_info?: StoreInfoPayload | string;
  shipping?: string;
  returns?: string;
  payments?: string;
  business_hours?: string;
};

const POLICY_TITLES: Record<PolicyCategory, string> = {
  store_info: "Store information",
  shipping: "Shipping policy",
  returns: "Return policy",
  payments: "Payment methods",
  business_hours: "Business hours",
};

/**
 * Build a normalized (category, title, content) tuple from raw input.
 * Store info is serialized to JSON so the AI can parse structured fields.
 * Everything else is plain text.
 */
function buildPayload(
  category: PolicyCategory,
  data: BusinessPolicyInput,
): { title: string; content: string } {
  const title = POLICY_TITLES[category];
  let content = "";
  switch (category) {
    case "store_info": {
      const raw = data.store_info;
      if (raw && typeof raw === "object") {
        content = JSON.stringify({
          name: raw.name ?? "",
          address: raw.address ?? "",
          email: raw.email ?? "",
          phone: raw.phone ?? "",
          website: raw.website ?? "",
        });
      } else {
        content = typeof raw === "string" ? raw : "";
      }
      break;
    }
    case "shipping":
      content = data.shipping ?? "";
      break;
    case "returns":
      content = data.returns ?? "";
      break;
    case "payments":
      content = data.payments ?? "";
      break;
    case "business_hours":
      content = data.business_hours ?? "";
      break;
  }
  return { title, content: content.trim() };
}

/**
 * Upsert exactly one `knowledge` row per reserved category per user.
 *
 * The first call creates the row; subsequent calls overwrite the `content`
 * but preserve `id`. Reserved rows are always is_active=true and pinned
 * to a high priority so `loadKnowledge()` picks them up first.
 */
export async function saveBusinessPolicy(
  supabase: SupabaseClient,
  category: string,
  data: BusinessPolicyInput,
): Promise<{ id: string; category: string }> {
  if (!RESERVED_POLICY_CATEGORIES.includes(category as PolicyCategory)) {
    throw new Error(`Unknown policy category: ${category}`);
  }
  const cat = category as PolicyCategory;
  const { title, content } = buildPayload(cat, data);

  const { data: userResp } = await supabase.auth.getUser();
  const userId = userResp?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  // Look for the existing reserved row
  const { data: existing, error: fetchErr } = await supabase
    .from("knowledge")
    .select("id")
    .eq("user_id", userId)
    .eq("category", cat)
    .maybeSingle();
  if (fetchErr) throw new Error(fetchErr.message);

  const payload = {
    user_id: userId,
    title,
    content,
    category: cat,
    source: "manual",
    priority: 100,
    is_active: true,
    tags: [cat],
  };

  if (existing?.id) {
    const { error } = await supabase
      .from("knowledge")
      .update(payload)
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
    return { id: existing.id, category: cat };
  }

  const { data: created, error } = await supabase
    .from("knowledge")
    .insert(payload)
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: created.id, category: cat };
}

/**
 * Read all reserved policy rows for a user. Returns a typed map keyed by
 * PolicyCategory. Missing categories are returned as `{ title, content: "" }`.
 */
export async function loadBusinessPolicies(
  supabase: SupabaseClient,
  userId: string,
): Promise<Record<PolicyCategory, { title: string; content: string }>> {
  const { data } = await supabase
    .from("knowledge")
    .select("title,content,category")
    .eq("user_id", userId)
    .in("category", RESERVED_POLICY_CATEGORIES as unknown as string[]);

  const map = Object.fromEntries(
    RESERVED_POLICY_CATEGORIES.map((c) => [c, { title: POLICY_TITLES[c], content: "" }]),
  ) as Record<PolicyCategory, { title: string; content: string }>;

  for (const row of data ?? []) {
    const c = row.category as PolicyCategory;
    if (map[c]) {
      map[c] = { title: row.title ?? POLICY_TITLES[c], content: row.content ?? "" };
    }
  }
  return map;
}
