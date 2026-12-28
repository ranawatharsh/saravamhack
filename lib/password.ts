// Password hashing helpers (no DB imports so they can be used from seed + auth).

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, salt, hash] = stored.split("$");
    if (scheme !== "scrypt" || !salt || !hash) return false;
    const calculated = scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, "hex");
    return expected.length === calculated.length && timingSafeEqual(calculated, expected);
  } catch {
    return false;
  }
}
