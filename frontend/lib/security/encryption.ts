/**
 * Symmetric encryption helpers — used to store Facebook Page access tokens
 * at rest in Supabase. AES-256-GCM with a derived key from APP_SECRET.
 *
 * Token format:  base64(iv).base64(ciphertext).base64(authTag)  (separated by ".")
 */
import crypto from "crypto";

const ALGO = "aes-256-gcm";

function getKey(): Buffer {
  const raw = process.env.APP_SECRET ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "dev-fallback-secret-change-me-32chars!!";
  return crypto.createHash("sha256").update(raw).digest();
}

export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${ciphertext.toString("base64")}.${tag.toString("base64")}`;
}

export function decrypt(payload: string): string | null {
  try {
    const [ivB64, ctB64, tagB64] = payload.split(".");
    if (!ivB64 || !ctB64 || !tagB64) return null;
    const iv = Buffer.from(ivB64, "base64");
    const ciphertext = Buffer.from(ctB64, "base64");
    const tag = Buffer.from(tagB64, "base64");
    const decipher = crypto.createDecipheriv(ALGO, getKey(), iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plain.toString("utf8");
  } catch {
    return null;
  }
}
