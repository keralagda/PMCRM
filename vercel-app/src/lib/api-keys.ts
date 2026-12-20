import { createHmac, createHash, randomBytes } from "crypto";

/** API key + webhook HMAC helpers. Keys are hashed before storage (V). */
export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}
export function newRawKey(): string {
  return "pl_" + randomBytes(24).toString("hex");
}
export function signPayload(secret: string, payload: string): string {
  return "sha256=" + createHmac("sha256", secret).update(payload).digest("hex");
}
export function verifySignature(secret: string, payload: string, signature: string): boolean {
  const expected = signPayload(secret, payload);
  if (signature.length !== expected.length) return false;
  try {
    return require("crypto").timingSafeEqual ? timingEqual(signature, expected) : signature === expected;
  } catch { return signature === expected; }
}
function timingEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a); const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  let out = 0; for (let i = 0; i < ab.length; i++) out |= ab[i] ^ bb[i];
  return out === 0;
}
