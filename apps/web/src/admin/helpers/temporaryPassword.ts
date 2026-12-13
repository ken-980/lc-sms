/**
 * @file temporaryPassword.ts
 * @description Cryptographically secure temporary password generator and validator matching backend `passwordSchema`.
 */

const LOWERCASE_CHARS = "abcdefghijklmnopqrstuvwxyz";
const UPPERCASE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGIT_CHARS = "0123456789";
const SYMBOL_CHARS = "!@#$%^&*()-_=+";
const ALL_CHARSETS = [
  LOWERCASE_CHARS,
  UPPERCASE_CHARS,
  DIGIT_CHARS,
  SYMBOL_CHARS,
];
const COMBINED_POOL = ALL_CHARSETS.join("");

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
];

export interface PasswordIdentityContext {
  username?: string;
  email?: string;
  staffId?: string;
}

function secureRandomInt(maxExclusive: number): number {
  const array = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
  let value: number;
  do {
    crypto.getRandomValues(array);
    value = array[0];
  } while (value >= limit);
  return value % maxExclusive;
}

function shuffleChars(chars: string[]): string[] {
  const result = [...chars];
  for (let i = result.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function getIdentityTokens(identity?: PasswordIdentityContext): string[] {
  if (!identity) return [];
  const rawTokens: string[] = [];
  if (identity.username) rawTokens.push(identity.username.trim());
  if (identity.email) {
    const emailPrefix = identity.email.trim().split("@")[0] ?? "";
    if (emailPrefix) rawTokens.push(emailPrefix);
  }
  if (identity.staffId) rawTokens.push(identity.staffId.trim());

  return rawTokens
    .map((t) => t.normalize("NFKC").toLowerCase())
    .filter((t) => t.length >= 3);
}

/**
 * Validates a temporary password against length, character classes, weak fragments, and identity tokens.
 */
export function validateTemporaryPassword(
  rawPassword: string,
  identity?: PasswordIdentityContext,
): string | null {
  const normalized = rawPassword.normalize("NFKC");
  if (!normalized || normalized !== normalized.trim()) {
    return "Temporary password cannot start or end with spaces.";
  }
  if (normalized.length < 12) {
    return "Temporary password must be at least 12 characters long.";
  }
  if (!/[a-z]/.test(normalized)) {
    return "Include at least one lowercase letter (a-z).";
  }
  if (!/[A-Z]/.test(normalized)) {
    return "Include at least one uppercase letter (A-Z).";
  }
  if (!/[0-9]/.test(normalized)) {
    return "Include at least one number (0-9).";
  }
  if (!/[^a-zA-Z0-9\s]/.test(normalized)) {
    return "Include at least one symbol (!@#$%^&*()-_=+).";
  }

  const lower = normalized.toLowerCase();
  for (const fragment of WEAK_FRAGMENTS) {
    if (lower.includes(fragment)) {
      return `Password must not contain weak words like "${fragment}".`;
    }
  }

  for (const token of getIdentityTokens(identity)) {
    if (lower.includes(token)) {
      return "Password must not contain the user's username, email prefix, or staff ID.";
    }
  }

  return null;
}

/**
 * Generates a 16-character NFKC-normalized password guaranteed to satisfy `passwordSchema`.
 */
export function generateCompliantTemporaryPassword(
  identity?: PasswordIdentityContext,
  length = 16,
): string {
  const targetLength = Math.max(12, length);

  for (let attempt = 0; attempt < 50; attempt++) {
    const picked: string[] = [
      LOWERCASE_CHARS[secureRandomInt(LOWERCASE_CHARS.length)],
      UPPERCASE_CHARS[secureRandomInt(UPPERCASE_CHARS.length)],
      DIGIT_CHARS[secureRandomInt(DIGIT_CHARS.length)],
      SYMBOL_CHARS[secureRandomInt(SYMBOL_CHARS.length)],
    ];

    while (picked.length < targetLength) {
      picked.push(COMBINED_POOL[secureRandomInt(COMBINED_POOL.length)]);
    }

    const candidate = shuffleChars(picked).join("").normalize("NFKC").trim();
    if (
      candidate.length === targetLength &&
      validateTemporaryPassword(candidate, identity) === null
    ) {
      return candidate;
    }
  }

  throw new Error("Unable to generate a compliant temporary password.");
}
