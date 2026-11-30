/**
 * @file Password hashing and verification (Argon2id via `@node-rs/argon2`).
 *
 * Every place that stores or checks a password (seed, admin service, login,
 * change/reset password) must use these functions so the algorithm and
 * parameters live in exactly one place.
 *
 * Always pass a password that has already been through `passwordSchema` or
 * `loginPasswordSchema` (trimmed and normalised) so hashing and checking
 * prepare it identically.
 */
import { hash, verify } from "@node-rs/argon2";

/**
 * Argon2id parameters (the library's default algorithm is Argon2id).
 * 64 MiB of memory, 3 passes, 1 lane. The parameters are embedded in each hash,
 * so they can be raised later without breaking existing hashes.
 */
export const ARGON2_OPTIONS = {
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
} as const;

/** Lazily created hash used to keep login timing the same for unknown users. */
let dummyHashPromise: Promise<string> | undefined;

/**
 * @returns {Promise<string>} A valid hash of a throwaway value.
 */
function getDummyHash(): Promise<string> {
  dummyHashPromise ??= hash("timing-equalisation-placeholder", ARGON2_OPTIONS);
  return dummyHashPromise;
}

/**
 * Hashes a password with Argon2id.
 *
 * @param {string} password Prepared (trimmed, normalised) plaintext password.
 * @returns {Promise<string>} Self-describing hash string to store in `passwordHash`.
 *
 * @example
 * const passwordHash = await hashPassword(passwordSchema.parse(body.password));
 */
export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

/**
 * Checks a password against a stored hash.
 *
 * When `storedHash` is missing (for example the username does not exist), a
 * dummy verification still runs so the response time does not reveal whether
 * the account exists. A malformed stored hash counts as a mismatch.
 *
 * @param {string | null | undefined} storedHash The user's `passwordHash`, if a user was found.
 * @param {string} password Prepared (trimmed, normalised) plaintext password.
 * @returns {Promise<boolean>} True only when the password matches `storedHash`.
 *
 * @example
 * const ok = await verifyPassword(user?.passwordHash, loginPasswordSchema.parse(body.password));
 * if (!user || !ok) throw HttpError.unauthorized("Invalid username or password.");
 */
export async function verifyPassword(
  storedHash: string | null | undefined,
  password: string,
): Promise<boolean> {
  if (!storedHash) {
    await verify(await getDummyHash(), password).catch(() => false);
    return false;
  }

  try {
    return await verify(storedHash, password);
  } catch {
    return false;
  }
}
