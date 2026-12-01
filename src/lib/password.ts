import crypto from "crypto";

const HASH_PREFIX = "scrypt$";

/**
 * Generates a cryptographically random temporary password (e.g. Smart@482910).
 */
export function generateTemporaryPassword(): string {
  const randomSuffix = crypto.randomInt(100000, 1000000);
  return `Smart@${randomSuffix}`;
}

/**
 * Checks whether a stored password value is already hashed with scrypt.
 */
export function isPasswordHashed(stored?: string | null): boolean {
  return typeof stored === "string" && stored.startsWith(HASH_PREFIX);
}

/**
 * Hashes a plain-text password using Node's built-in scrypt with a 16-byte random salt.
 */
export function hashPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(plainPassword, salt, 64).toString("hex");
  return `${HASH_PREFIX}${salt}$${derivedKey}`;
}

/**
 * Verifies a plain-text password against a stored scrypt hash (or legacy plain-text value).
 */
export function verifyPassword(plainPassword: string, storedValue?: string | null): boolean {
  if (!plainPassword || !storedValue) return false;

  if (storedValue.startsWith(HASH_PREFIX)) {
    const parts = storedValue.split("$");
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex) return false;

    try {
      const derived = crypto.scryptSync(plainPassword, salt, 64);
      const expected = Buffer.from(expectedHex, "hex");
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  // Legacy plain-text fallback for un-migrated records
  const a = Buffer.from(plainPassword, "utf8");
  const b = Buffer.from(storedValue, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
