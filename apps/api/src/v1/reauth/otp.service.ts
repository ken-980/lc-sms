/**
 * @file TOTP generation, encrypted secret verification, replay protection,
 * brute-force lockout, and recovery code generation/verification.
 */
import { randomInt } from "node:crypto";
import * as OTPAuth from "otpauth";
import { prisma } from "../../lib/prisma";
import { recordSafe } from "../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../shared/errors/http.errors";
import { getRedisClient } from "../../shared/services/redis.service";
import { destroyUserSessions } from "../../shared/services/session.store.service";
import {
  decryptMfaSecret,
  encryptMfaSecret,
  hashRecoveryCode,
} from "./mfa.crypto";

const ISSUER = "Lands Commission";
const TOTP_PERIOD_SECONDS = 30;
const TOTP_WINDOW = 1;
const REPLAY_TTL_SECONDS = 90;
const MFA_FAIL_WINDOW_SECONDS = 15 * 60;
const MFA_MAX_FAILURES = 5;

/** Unambiguous Crockford/base32-like alphabet (no 0, O, 1, I, L). */
const RECOVERY_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/**
 * Creates a new TOTP secret and returns both its encrypted form (for Redis
 * pending state / DB storage) and raw enrollment values (shown once).
 *
 * @param {string} accountLabel Account label for authenticator apps.
 * @returns {{ secretBase32: string; secretEncrypted: string; otpauthUri: string; manualKey: string }}
 */
export function createTotpEnrollment(accountLabel: string): {
  secretBase32: string;
  secretEncrypted: string;
  otpauthUri: string;
  manualKey: string;
} {
  const totp = new OTPAuth.TOTP({
    issuer: ISSUER,
    label: accountLabel,
    algorithm: "SHA1",
    digits: 6,
    period: TOTP_PERIOD_SECONDS,
  });

  const secretBase32 = totp.secret.base32;
  return {
    secretBase32,
    secretEncrypted: encryptMfaSecret(secretBase32),
    otpauthUri: totp.toString(),
    manualKey: secretBase32,
  };
}

/**
 * Generates a current 6-digit TOTP code from a plaintext base32 secret (for tests/dev).
 *
 * @param {string} secretBase32
 * @returns {string}
 */
export function generateCurrentTotp(secretBase32: string): string {
  const totp = new OTPAuth.TOTP({
    issuer: ISSUER,
    algorithm: "SHA1",
    digits: 6,
    period: TOTP_PERIOD_SECONDS,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });

  return totp.generate();
}

/**
 * Verifies a 6-digit TOTP code against an encrypted secret, enforcing
 * replay protection (`sms:totp-used:<userId>:<counter>` with `NX EX 90`).
 *
 * @param {string} userId User ID for replay scoping.
 * @param {string} encryptedSecret Encrypted `v1:...` TOTP secret.
 * @param {string} token 6-digit user code.
 * @returns {Promise<boolean>} True only when valid and not previously used.
 */
export async function verifyEncryptedTotp(
  userId: string,
  encryptedSecret: string,
  token: string,
): Promise<boolean> {
  const secretBase32 = decryptMfaSecret(encryptedSecret);
  const totp = new OTPAuth.TOTP({
    issuer: ISSUER,
    algorithm: "SHA1",
    digits: 6,
    period: TOTP_PERIOD_SECONDS,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });

  const nowSeconds = Math.floor(Date.now() / 1000);
  const currentCounter = Math.floor(nowSeconds / TOTP_PERIOD_SECONDS);
  const delta = totp.validate({
    token: token.trim(),
    window: TOTP_WINDOW,
    timestamp: nowSeconds * 1000,
  });

  if (delta === null) {
    return false;
  }

  const matchedCounter = currentCounter + delta;
  const redis = await getRedisClient();
  const replayKey = `sms:totp-used:${userId}:${matchedCounter}`;

  const claimed = await redis.set(replayKey, "1", {
    NX: true,
    EX: REPLAY_TTL_SECONDS,
  });

  return claimed === "OK";
}

/**
 * Records a failed MFA verification attempt for a user. On the 5th failure within
 * 15 minutes, locks the account for 15 minutes, revokes active sessions, and
 * audits the lockout.
 *
 * @param {{ userId: string; username: string; ipAddress?: string; userAgent?: string; requestId?: string; sessionRef?: string }} params
 * @returns {Promise<void>}
 */
export async function recordMfaFailure(params: {
  userId: string;
  username: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
  sessionRef?: string;
}): Promise<void> {
  const redis = await getRedisClient();
  const failKey = `sms:mfa-fail:${params.userId}`;
  const count = await redis.incr(failKey);
  if (count === 1) {
    await redis.expire(failKey, MFA_FAIL_WINDOW_SECONDS);
  }

  if (count >= MFA_MAX_FAILURES) {
    const lockedUntil = new Date(Date.now() + MFA_FAIL_WINDOW_SECONDS * 1000);
    await redis.del(failKey);
    await prisma.user.update({
      where: { id: params.userId },
      data: { lockedUntil, failedLoginAttempts: count },
    });
    await destroyUserSessions(params.userId);

    await recordSafe({
      actorId: params.userId,
      actorUsername: params.username,
      sessionId: params.sessionRef ?? null,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      requestId: params.requestId,
      action: "auth.mfa.lockout",
      module: AuditModule.AUTH,
      recordType: "User",
      recordId: params.userId,
      newValues: {
        failedAttempts: count,
        lockedUntil: lockedUntil.toISOString(),
      },
      result: AuditResult.FAILURE,
      failureReason: "MFA_BRUTE_FORCE_LOCKOUT",
    });
  }
}

/**
 * Clears the Redis MFA failure counter on successful verification.
 *
 * @param {string} userId
 * @returns {Promise<void>}
 */
export async function clearMfaFailures(userId: string): Promise<void> {
  const redis = await getRedisClient();
  await redis.del(`sms:mfa-fail:${userId}`);
}

/**
 * Generates 10 single-use recovery codes in `XXXXX-XXXXX` format (~50 bits each),
 * returning plaintext codes once and hashed rows for database storage.
 *
 * @returns {{ plainCodes: string[]; hashedCodes: string[] }}
 */
export function generateRecoveryCodes(): {
  plainCodes: string[];
  hashedCodes: string[];
} {
  const plainCodes: string[] = [];
  const hashedCodes: string[] = [];

  for (let i = 0; i < 10; i++) {
    let part1 = "";
    let part2 = "";
    for (let j = 0; j < 5; j++) {
      part1 += RECOVERY_ALPHABET[randomInt(0, RECOVERY_ALPHABET.length)];
      part2 += RECOVERY_ALPHABET[randomInt(0, RECOVERY_ALPHABET.length)];
    }
    const formatted = `${part1}-${part2}`;
    const normalized = `${part1}${part2}`;
    plainCodes.push(formatted);
    hashedCodes.push(hashRecoveryCode(normalized));
  }

  return { plainCodes, hashedCodes };
}

/**
 * Atomically redeems a single-use recovery code (`updateMany` where `usedAt: null`).
 *
 * @param {string} userId
 * @param {string} rawCode
 * @returns {Promise<{ valid: boolean; remainingCount: number }>}
 */
export async function consumeRecoveryCode(
  userId: string,
  rawCode: string,
): Promise<{ valid: boolean; remainingCount: number }> {
  const normalized = rawCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (normalized.length !== 10) {
    return {
      valid: false,
      remainingCount: await countRemainingRecoveryCodes(userId),
    };
  }

  const codeHash = hashRecoveryCode(normalized);
  const candidate = await prisma.mfaRecoveryCode.findFirst({
    where: { userId, codeHash, usedAt: null },
    select: { id: true },
  });

  if (!candidate) {
    return {
      valid: false,
      remainingCount: await countRemainingRecoveryCodes(userId),
    };
  }

  const updated = await prisma.mfaRecoveryCode.updateMany({
    where: { id: candidate.id, userId, usedAt: null },
    data: { usedAt: new Date() },
  });

  const remainingCount = await countRemainingRecoveryCodes(userId);
  return { valid: updated.count === 1, remainingCount };
}

/**
 * Counts remaining unused recovery codes for a user.
 *
 * @param {string} userId
 * @returns {Promise<number>}
 */
export async function countRemainingRecoveryCodes(
  userId: string,
): Promise<number> {
  return prisma.mfaRecoveryCode.count({
    where: { userId, usedAt: null },
  });
}

/**
 * Helper to throw a consistent 401 MFA failure error.
 *
 * @param {string} [message="Invalid MFA code."]
 * @returns {never}
 */
export function throwInvalidMfa(message = "Invalid MFA code."): never {
  throw HttpError.unauthorized(message, ErrorCode.INVALID_MFA_CODE);
}
