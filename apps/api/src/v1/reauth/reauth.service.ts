/**
 * @file Re-authentication service and Zod schema.
 */
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { ErrorCode, HttpError } from "../../shared/errors/http.errors";
import { verifyPassword } from "../../shared/security/password.hash";
import { updateSessionLastReauth } from "../../shared/services/session.store.service";
import { record, recordSafe } from "../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../shared/audit/audit.types";
import {
  clearMfaFailures,
  recordMfaFailure,
  verifyEncryptedTotp,
} from "./otp.service";
import { loginPasswordSchema } from "../../shared/validation/password";

export const reauthSchema = z.object({
  password: loginPasswordSchema,
  otp: z
    .string()
    .trim()
    .length(6, "OTP code must be 6 digits")
    .regex(/^\d+$/, "OTP must contain only digits")
    .optional(),
});

export type ReauthInput = z.infer<typeof reauthSchema>;

/**
 * Re-authenticates the active session using password and (when `mfaEnabled` is
 * true) a current TOTP code. Updates `lastReauthAt` on the Redis session using
 * the secret session token while recording `sessionRef` in the audit log.
 *
 * @param {{
 *   userId: string;
 *   sessionToken: string;
 *   sessionRef: string;
 *   input: ReauthInput;
 *   ipAddress?: string;
 *   userAgent?: string;
 *   requestId?: string;
 * }} params
 * @returns {Promise<{ success: boolean; reauthenticatedAt: string }>}
 */
export async function reauthenticateSession(params: {
  userId: string;
  sessionToken: string;
  sessionRef: string;
  input: ReauthInput;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}): Promise<{ success: boolean; reauthenticatedAt: string }> {
  const {
    userId,
    sessionToken,
    sessionRef,
    input,
    ipAddress,
    userAgent,
    requestId,
  } = params;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      passwordHash: true,
      mfaEnabled: true,
      mfaSecretEncrypted: true,
      status: true,
      deletedAt: true,
      lockedUntil: true,
    },
  });

  if (!user || user.deletedAt || user.status !== "ACTIVE") {
    throw HttpError.unauthorized("Account is inactive or not found.");
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw HttpError.unauthorized(
      "Account is temporarily locked.",
      ErrorCode.ACCOUNT_LOCKED,
    );
  }

  // Signature is verifyPassword(storedHash, password)
  const preparedPassword = loginPasswordSchema.parse(input.password);
  const passwordValid = await verifyPassword(
    user.passwordHash,
    preparedPassword,
  );
  if (!passwordValid) {
    await recordSafe({
      actorId: user.id,
      actorUsername: user.username,
      sessionId: sessionRef,
      ipAddress,
      userAgent,
      requestId,
      action: "auth.reauth",
      module: AuditModule.AUTH,
      recordType: "User",
      recordId: user.id,
      result: AuditResult.FAILURE,
      failureReason: "INVALID_PASSWORD",
    });
    throw HttpError.unauthorized("Invalid password for re-authentication.");
  }

  if (user.mfaEnabled) {
    if (!input.otp) {
      throw HttpError.badRequest("MFA verification code is required.", {
        code: ErrorCode.MFA_REQUIRED,
      });
    }
    if (!user.mfaSecretEncrypted) {
      throw HttpError.unauthorized(
        "MFA is enabled but no TOTP secret is configured.",
      );
    }

    const totpValid = await verifyEncryptedTotp(
      user.id,
      user.mfaSecretEncrypted,
      input.otp,
    );
    if (!totpValid) {
      await recordMfaFailure({
        userId: user.id,
        username: user.username,
        ipAddress,
        userAgent,
        requestId,
        sessionRef,
      });
      await recordSafe({
        actorId: user.id,
        actorUsername: user.username,
        sessionId: sessionRef,
        ipAddress,
        userAgent,
        requestId,
        action: "auth.reauth",
        module: AuditModule.AUTH,
        recordType: "User",
        recordId: user.id,
        result: AuditResult.FAILURE,
        failureReason: "INVALID_TOTP",
      });
      throw HttpError.unauthorized("Invalid OTP code.");
    }

    await clearMfaFailures(user.id);
  }

  const now = new Date();
  await updateSessionLastReauth(sessionToken, now);

  await record({
    actorId: user.id,
    actorUsername: user.username,
    sessionId: sessionRef,
    ipAddress,
    userAgent,
    requestId,
    action: "auth.reauth",
    module: AuditModule.AUTH,
    recordType: "User",
    recordId: user.id,
    newValues: {
      reauthenticatedAt: now.toISOString(),
      mfaChecked: user.mfaEnabled,
    },
    result: AuditResult.SUCCESS,
  });

  return {
    success: true,
    reauthenticatedAt: now.toISOString(),
  };
}
