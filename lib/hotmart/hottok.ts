import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Constant-time comparison of the X-HOTMART-HOTTOK header with the configured secret.
 * Both values are hashed first so the comparison never leaks the secret's length.
 */
export function hottokMatches(received: string | null | undefined, expected: string | null | undefined): boolean {
  if (!received || !expected) return false;
  const a = createHash("sha256").update(received.trim()).digest();
  const b = createHash("sha256").update(expected.trim()).digest();
  return timingSafeEqual(a, b);
}
