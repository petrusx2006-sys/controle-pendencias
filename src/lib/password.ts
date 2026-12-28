import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function hashPassword(password: string, salt?: string) {
  const s = salt ?? randomBytes(16).toString("hex");
  const digest = createHash("sha256").update(s + password, "utf8").digest("hex");
  return `${s}:${digest}`;
}

export function verifyPassword(password: string, stored: string) {
  if (typeof password !== "string" || !password || password.length > 128) return false;
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedDigest] = parts;
  if (!salt || !expectedDigest || !/^[a-f0-9]{16,}$/i.test(salt) || !/^[a-f0-9]{64}$/i.test(expectedDigest)) {
    return false;
  }
  const actual = Buffer.from(hashPassword(password, salt), "utf8");
  const expected = Buffer.from(stored, "utf8");
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}
