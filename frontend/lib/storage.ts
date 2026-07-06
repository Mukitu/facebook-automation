"use client";

import { createClient } from "@/lib/supabase/client";

const BUCKET = "product-images";

/**
 * Upload an image file to the public Supabase storage bucket
 * "product-images" and return its public URL.
 */
export async function uploadProductImage(
  file: File,
  userId: string,
): Promise<string> {
  const supabase = createClient();
  const ext = (file.name.split(".").pop() ?? "png").toLowerCase();
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type || "image/png",
    });
  if (error) {
    throw new Error(error.message);
  }
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

export async function deleteProductImage(url: string, userId: string) {
  if (typeof url !== "string" || !url) return;
  const supabase = createClient();
  const prefix = `${BUCKET}/${userId}/`;
  const idx = url.indexOf(prefix);
  if (idx === -1) return;
  const path = url.slice(idx + `${BUCKET}/`.length);
  await supabase.storage.from(BUCKET).remove([path]);
}
