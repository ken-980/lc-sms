/**
 * @file Single source of truth for password validation.
 *
 * Every place that accepts a password (seed, user creation, login, change
 * password, admin reset) MUST use the schemas here. A password is hashed once
 * and compared many times, so if two paths prepare it differently (one trims,
 * one doesn't) a user can set a password and then fail to log in with it.
 *
 * Preparation applied everywhere: leading/trailing whitespace is removed and the
 * text is normalised to Unicode NFKC, so the same password typed on different
 * devices or keyboards produces the same hash.
 *
 * Strength rules apply ONLY when a password is being SET. Login uses
 * {@link loginPasswordSchema}, which never reveals the policy.
 */
import { z } from "zod";

/** Minimum password length. */
export const PASSWORD_MIN_LENGTH = 12;

/** Maximum password length. Caps hashing cost for oversized input. */
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Human-readable rules, for displaying next to a "set password" form.
 * Keep in sync with {@link passwordSchema}.
 */
export const PASSWORD_REQUIREMENTS = [
  `At least ${PASSWORD_MIN_LENGTH} characters`,
  "An uppercase letter",
  "A lowercase letter",
  "A number",
  "A symbol",
  "Not a common or easily guessed word",
  "Not your username, email name or staff ID",
] as const;

/**
 * Fragments that make a password easy to guess, including terms specific to
 * this organisation. Matched case-insensitively anywhere in the password.
 * For stronger protection add a breached-password check later.
 */
const WEAK_FRAGMENTS = [
  "password",
  "passw0rd",
  "qwerty",
  "123456",
  "letmein",
  "welcome",
  "changeme",
  "admin",
  "lands",
  "commission",
  "ghana",
] as const;

/**
 * Creates a string schema that trims and Unicode-normalises its input.
 * A function (not a constant) so each schema gets its own instance.
 *
 * @returns {z.ZodString}
 */
const prepared = () => z.string().trim().normalize("NFKC");

/**
 * Whether a password contains an easily guessed fragment.
 *
 * @param {string} password Prepared (trimmed) password.
 * @returns {boolean} True when a weak fragment is present.
 */
export function containsWeakFragment(password: string): boolean {
  const lowered = password.toLowerCase();
  return WEAK_FRAGMENTS.some((fragment) => lowered.includes(fragment));
}

/**
 * Account details a password must not contain.
 * @typedef {object} PasswordIdentity
 * @property {string} [username]
 * @property {string} [email] Only the part before "@" is checked.
 * @property {string} [staffId]
 */
export type PasswordIdentity = {
  username?: string;
  email?: string;
  staffId?: string;
};

/**
 * Whether a password contains the user's username, email name or staff ID.
 * Values shorter than 3 characters are ignored to avoid false positives.
 *
 * @param {string} password Prepared (trimmed) password.
 * @param {PasswordIdentity} identity The account's identifying details.
 * @returns {boolean} True when the password includes any of them.
 *
 * @example
 * const schema = z
 *   .object({ username: z.string(), password: passwordSchema })
 *   .refine((v) => !passwordContainsIdentity(v.password, { username: v.username }), {
 *     error: "must not contain your username",
 *     path: ["password"],
 *   });
 */
export function passwordContainsIdentity(
  password: string,
  identity: PasswordIdentity,
): boolean {
  const lowered = password.toLowerCase();
  const parts = [
    identity.username,
    identity.email?.split("@")[0],
    identity.staffId,
  ]
    .map((part) => part?.trim().toLowerCase())
    .filter((part): part is string => part !== undefined && part.length >= 3);

  return parts.some((part) => lowered.includes(part));
}

/**
 * Schema for SETTING a password (create user, change, reset, seed).
 * Output is the trimmed, normalised password, ready to hash.
 *
 * Every failed rule is reported, so a form can list everything that is missing.
 *
 * @example
 * const password = passwordSchema.parse(req.body.password);
 */
export const passwordSchema = prepared()
  .min(
    PASSWORD_MIN_LENGTH,
    `must be at least ${PASSWORD_MIN_LENGTH} characters`,
  )
  .max(PASSWORD_MAX_LENGTH, `must be at most ${PASSWORD_MAX_LENGTH} characters`)
  .regex(/[a-z]/, "must include a lowercase letter")
  .regex(/[A-Z]/, "must include an uppercase letter")
  .regex(/\d/, "must include a number")
  .regex(/[^A-Za-z0-9]/, "must include a symbol")
  .refine((value) => !containsWeakFragment(value), {
    error: "is too easy to guess",
  });

/**
 * Schema for the password submitted at LOGIN. It trims and normalises exactly
 * like {@link passwordSchema}, but applies no strength rules: login must not
 * reveal the policy, and must still accept older, weaker passwords until they
 * are changed.
 *
 * @example
 * const loginSchema = z.object({ username: z.string().trim(), password: loginPasswordSchema });
 */
export const loginPasswordSchema = prepared()
  .min(1, "Password is required")
  .max(PASSWORD_MAX_LENGTH, "Invalid credentials");

/**
 * Body of "change my password".
 * Cross-field rules: confirmation must match, and the new password must differ
 * from the current one. Checks that need the database (reuse against password
 * history, correctness of the current password) belong in the service.
 *
 * @example
 * const input = changePasswordSchema.parse(req.body);
 */
export const changePasswordSchema = z
  .object({
    currentPassword: loginPasswordSchema,
    newPassword: passwordSchema,
    confirmPassword: prepared(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    error: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((value) => value.newPassword !== value.currentPassword, {
    error: "must be different from the current password",
    path: ["newPassword"],
  });

/** Validated body of {@link changePasswordSchema}. */
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
