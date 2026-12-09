/**
 * @file Re-authentication service and Zod schema.
 * Verifies user credentials (password and optional TOTP) and updates `lastReauthAt`
 * on the active session so the user can legally sign documents.
 */
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { HttpError, ErrorCode } from "../../shared/errors/http.errors";
import { verifyPassword } from "../../shared/security/password.hash";
import { updateSessionLastReauth } from "../../shared/services/session.store.service";
import { AuditModule, AuditResult } from "../../shared/audit/audit.types";
import { verifyTotp } from "./otp.service";

/** Zod validation schema for re-authentication requests. */
export const reauthSchema = z.object({
  password: z.string().min(1, "Password is required for re-authentication"),
  otp: z
    .string()
    .trim()
    .length(6, "OTP code must be 6 digits")
    .regex(/^\d+$/, "OTP must contain only digits")
    .optional(),
});

export type ReauthInput = z.infer<typeof reauthSchema>;

/**
 * Re-authenticates the current user session, updating `lastReauthAt`.
 *
 * @param {string} userId The acting user ID from session.
 * @param {string} sessionId The session reference ID.
 * @param {ReauthInput} input Password and optional OTP.
 * @param {string} [ipAddress] Client IP address for audit.
 * @returns {Promise<{ success: boolean; reauthenticatedAt: string }>}
 */
export async function reauthenticateSession(
  userId: string,
  sessionId: string,
  input: ReauthInput,
  ipAddress?: string,
): Promise<{ success: boolean; reauthenticatedAt: string }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      passwordHash: true,
      mfaEnabled: true,
      mfaSecretEncrypted: true,
      status: true,
    },
  });

  if (!user || user.status !== "ACTIVE") {
    throw HttpError.unauthorized("Account is inactive or not found.");
  }

  // 1. Verify password
  const passwordValid = await verifyPassword(input.password, user.passwordHash);
  if (!passwordValid) {
    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        actorUsername: user.username,
        action: "REAUTH",
        module: AuditModule.AUTH,
        result: AuditResult.FAILURE,
        failureReason: "INVALID_PASSWORD",
        ipAddress: ipAddress ?? null,
      },
    });
    throw HttpError.unauthorized("Invalid password for re-authentication.");
  }

  // 2. Verify MFA (TOTP) if enabled on user account
  if (user.mfaEnabled) {
    if (!input.otp) {
      throw HttpError.badRequest("MFA verification code is required.", {
        code: ErrorCode.MFA_REQUIRED,
      });
    }
    if (!user.mfaSecretEncrypted) {
      throw HttpError.unauthorized("MFA is enabled but no TOTP secret is configured.");
    }
    if (!verifyTotp(user.mfaSecretEncrypted, input.otp)) {
      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          actorUsername: user.username,
          action: "REAUTH",
          module: AuditModule.AUTH,
          result: AuditResult.FAILURE,
          failureReason: "INVALID_TOTP",
          ipAddress: ipAddress ?? null,
        },
      });
      throw HttpError.unauthorized("Invalid OTP code.");
    }
  }

  const now = new Date();

  // 3. Update session store lastReauthAt timestamp
  await updateSessionLastReauth(sessionId, now);

  // 4. Audit success
  await prisma.auditLog.create({
    data: {
      actorId: user.id,
      actorUsername: user.username,
      action: "REAUTH",
      module: AuditModule.AUTH,
      result: AuditResult.SUCCESS,
      ipAddress: ipAddress ?? null,
    },
  });

  return {
    success: true,
    reauthenticatedAt: now.toISOString(),
  };
}
