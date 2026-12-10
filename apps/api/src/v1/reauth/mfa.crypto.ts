/**
 * @file AES-256-GCM encryption/decryption for MFA TOTP secrets and HMAC-SHA-256
 * hashing for MFA recovery codes.
 *
 * Ciphertext format: `v1:<base64-iv>:<base64-auth-tag>:<base64-ciphertext>`.
 */
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const CIPHER_VERSION = "v1";
const IV_BYTES = 12;
const KEY_BYTES = 32;

let cachedEncryptionKey: Buffer | null = null;
let cachedPepper: string | null = null;

/**
 * Validates and caches the 32-byte AES-256-GCM key from `MFA_ENCRYPTION_KEY`
 * (base64-encoded). Fails fast in non-development environments if missing or invalid.
 *
 * @returns {Buffer} 32-byte encryption key.
 * @throws {Error} When `MFA_ENCRYPTION_KEY` is missing or not 32 bytes.
 */
export function getMfaEncryptionKey(): Buffer {
  if (cachedEncryptionKey) return cachedEncryptionKey;

  const raw = process.env.MFA_ENCRYPTION_KEY?.trim();
  if (!raw) {
    if (process.env.NODE_ENV !== "development") {
      throw new Error(
        "Missing required environment variable: MFA_ENCRYPTION_KEY (32-byte base64)",
      );
    }
    throw new Error(
      "MFA_ENCRYPTION_KEY must be set (generate with: openssl rand -base64 32)",
    );
  }

  const buf = Buffer.from(raw, "base64");
  if (buf.length !== KEY_BYTES) {
    throw new Error(
      `MFA_ENCRYPTION_KEY must decode to exactly ${KEY_BYTES} bytes (got ${buf.length})`,
    );
  }

  cachedEncryptionKey = buf;
  return buf;
}

/**
 * Validates and caches `RECOVERY_CODE_PEPPER`.
 *
 * @returns {string} Pepper secret.
 * @throws {Error} When missing or too short.
 */
export function getRecoveryCodePepper(): string {
  if (cachedPepper) return cachedPepper;
  const pepper = process.env.RECOVERY_CODE_PEPPER?.trim();
  if (!pepper || pepper.length < 16) {
    throw new Error(
      "Missing or weak RECOVERY_CODE_PEPPER environment variable (must be at least 16 characters)",
    );
  }
  cachedPepper = pepper;
  return pepper;
}

/**
 * Encrypts a plaintext TOTP base32 secret with AES-256-GCM and a fresh IV.
 *
 * @param {string} plainSecret Base32 TOTP secret.
 * @returns {string} Versioned ciphertext `v1:<iv>:<tag>:<ciphertext>`.
 */
export function encryptMfaSecret(plainSecret: string): string {
  const key = getMfaEncryptionKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plainSecret, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    CIPHER_VERSION,
    iv.toString("base64"),
    tag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

/**
 * Decrypts a versioned AES-256-GCM ciphertext (`v1:<iv>:<tag>:<ciphertext>`).
 *
 * @param {string} payload Encrypted secret string.
 * @returns {string} Decrypted plaintext base32 secret.
 * @throws {Error} When format is invalid or authentication tag check fails.
 */
export function decryptMfaSecret(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== CIPHER_VERSION) {
    throw new Error("Invalid MFA secret ciphertext format");
  }

  const [, ivB64, tagB64, ctB64] = parts;
  const key = getMfaEncryptionKey();
  const iv = Buffer.from(ivB64!, "base64");
  const tag = Buffer.from(tagB64!, "base64");
  const ciphertext = Buffer.from(ctB64!, "base64");

  if (iv.length !== IV_BYTES || tag.length !== 16) {
    throw new Error("Invalid MFA secret IV or GCM auth tag length");
  }

  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

/**
 * Hashes a normalized recovery code using HMAC-SHA-256 with `RECOVERY_CODE_PEPPER`.
 *
 * @param {string} normalizedCode Recovery code normalized to `XXXXXXXXXX` (uppercase, no hyphen).
 * @returns {string} Hex digest.
 */
export function hashRecoveryCode(normalizedCode: string): string {
  const pepper = getRecoveryCodePepper();
  return createHmac("sha256", pepper).update(normalizedCode).digest("hex");
}

/**
 * Constant-time digest comparison helper.
 *
 * @param {string} leftHex
 * @param {string} rightHex
 * @returns {boolean}
 */
export function constantTimeEqualHex(
  leftHex: string,
  rightHex: string,
): boolean {
  const a = Buffer.from(leftHex, "utf8");
  const b = Buffer.from(rightHex, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
