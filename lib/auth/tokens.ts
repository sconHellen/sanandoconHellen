import { createHash, randomBytes } from "node:crypto";

/** 32 random bytes, URL-safe. Only the hash is ever stored. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
