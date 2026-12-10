/**
 * @file Service layer for first-login MFA verification, TOTP enrolment,
 * recovery codes, and password change with session rotation.
 */
import type { Request } from "express";
import { prisma } from "../../lib/prisma";
import {
  getRequestMeta,
  record,
  recordSafe,
} from "../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../shared/errors/http.errors";
import {
  hashPassword,
  verifyPassword,
} from "../../shared/security/password.hash";
import { getRedisClient } from "../../shared/services/redis.service";
import {
  destroyUserSessions,
  rotateSession,
  type RedisSession,
  type SessionStep,
} from "../../shared/services/session.store.service";
import {
  passwordContainsIdentity,
  type ChangePasswordInput,
} from "../../shared/validation/password";
import { getNextPendingStep } from "../../shared/middleware/guard";
import {
  clearMfaFailures,
  consumeRecoveryCode,
  countRemainingRecoveryCodes,
  createTotpEnrollment,
  generateRecoveryCodes,
  recordMfaFailure,
  throwInvalidMfa,
  verifyEncryptedTotp,
} from "../reauth/otp.service";
import { decryptMfaSecret, encryptMfaSecret } from "../reauth/mfa.crypto";
import type {
  VerifyEnrolMfaInput,
  VerifyLoginMfaInput,
} from "./account.schema";

const PENDING_ENROL_TTL_SECONDS = 10 * 60;
const PASSWORD_HISTORY_LIMIT = 5;

function pendingEnrolKey(userId: string): string {
  return `sms:mfa-pending:${userId}`;
}

async function loadActiveUserForSecurity(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      email: true,
      staffId: true,
      fullName: true,
      passwordHash: true,
      mustChangePassword: true,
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

  return user;
}

function assertFirstStep(
  session: RedisSession,
  expectedStep: SessionStep,
): void {
  if (session.pendingSteps.length === 0) return;
  const nextStep = getNextPendingStep(session.pendingSteps);
  if (nextStep !== expectedStep) {
    throw new HttpError(403, `Complete ${nextStep} before ${expectedStep}.`, {
      code: ErrorCode.FORBIDDEN,
      details: { nextStep, expectedStep },
    });
  }
}

export const accountService = {
  async verifyLoginMfa(params: {
    req: Request;
    userId: string;
    sessionToken: string;
    session: RedisSession;
    input: VerifyLoginMfaInput;
  }) {
    const { req, userId, sessionToken, session, input } = params;
    assertFirstStep(session, "VERIFY_MFA");

    const user = await loadActiveUserForSecurity(userId);
    if (!user.mfaEnabled || !user.mfaSecretEncrypted) {
      throw HttpError.badRequest("MFA is not enabled on this account.");
    }

    const meta = getRequestMeta(req);
    const wasFullSession = session.pendingSteps.length === 0;
    const nextPendingSteps = session.pendingSteps.filter(
      (s) => s !== "VERIFY_MFA",
    );

    if (input.code) {
      const ok = await verifyEncryptedTotp(
        user.id,
        user.mfaSecretEncrypted,
        input.code,
      );
      if (!ok) {
        await recordMfaFailure({
          userId: user.id,
          username: user.username,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
          sessionRef: session.sessionRef,
        });
        await recordSafe({
          ...meta,
          actorId: user.id,
          actorUsername: user.username,
          sessionId: session.sessionRef,
          action: "auth.mfa.verify",
          module: AuditModule.AUTH,
          recordType: "User",
          recordId: user.id,
          result: AuditResult.FAILURE,
          failureReason: "INVALID_TOTP",
        });
        throwInvalidMfa();
      }

      await clearMfaFailures(user.id);
      const rotated = await rotateSession(
        sessionToken,
        session,
        { mfaVerified: true, pendingSteps: nextPendingSteps },
        { wasFullSession },
      );

      await record({
        ...meta,
        actorId: user.id,
        actorUsername: user.username,
        sessionId: session.sessionRef,
        action: "auth.mfa.verify",
        module: AuditModule.AUTH,
        recordType: "User",
        recordId: user.id,
        newValues: { method: "totp", remainingSteps: nextPendingSteps },
        result: AuditResult.SUCCESS,
      });

      return {
        newSessionToken: rotated.newSessionToken,
        ttlSeconds: rotated.ttlSeconds,
        pendingSteps: nextPendingSteps,
      };
    }

    // Recovery code path (login step only)
    const redeemed = await consumeRecoveryCode(user.id, input.recoveryCode!);
    if (!redeemed.valid) {
      await recordMfaFailure({
        userId: user.id,
        username: user.username,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        sessionRef: session.sessionRef,
      });
      await recordSafe({
        ...meta,
        actorId: user.id,
        actorUsername: user.username,
        sessionId: session.sessionRef,
        action: "auth.mfa.recovery.used",
        module: AuditModule.AUTH,
        recordType: "User",
        recordId: user.id,
        result: AuditResult.FAILURE,
        failureReason: "INVALID_RECOVERY_CODE",
      });
      throwInvalidMfa("Invalid or already used recovery code.");
    }

    await clearMfaFailures(user.id);
    const rotated = await rotateSession(
      sessionToken,
      session,
      { mfaVerified: true, pendingSteps: nextPendingSteps },
      { wasFullSession },
    );

    await record({
      ...meta,
      actorId: user.id,
      actorUsername: user.username,
      sessionId: session.sessionRef,
      action: "auth.mfa.recovery.used",
      module: AuditModule.AUTH,
      recordType: "User",
      recordId: user.id,
      newValues: {
        remainingRecoveryCodes: redeemed.remainingCount,
        remainingSteps: nextPendingSteps,
      },
      result: AuditResult.SUCCESS,
    });

    return {
      newSessionToken: rotated.newSessionToken,
      ttlSeconds: rotated.ttlSeconds,
      pendingSteps: nextPendingSteps,
      remainingRecoveryCodes: redeemed.remainingCount,
      ...(redeemed.remainingCount <= 2
        ? {
            warning: `Only ${redeemed.remainingCount} MFA recovery code(s) remaining. Regenerate soon.`,
          }
        : {}),
    };
  },

  async startMfaEnrolment(params: {
    req: Request;
    userId: string;
    session: RedisSession;
  }) {
    const { req, userId, session } = params;
    const isLimited = session.pendingSteps.length > 0;

    if (isLimited) {
      assertFirstStep(session, "ENROL_MFA");
    }

    const user = await loadActiveUserForSecurity(userId);
    if (!isLimited && user.mfaEnabled) {
      throw HttpError.conflict(
        "MFA is already enabled. Use re-enrol to rotate your authenticator secret.",
        { code: ErrorCode.MFA_ALREADY_ENROLLED },
      );
    }

    const label = user.email || user.username;
    const enrollment = createTotpEnrollment(label);

    const redis = await getRedisClient();
    await redis.set(pendingEnrolKey(user.id), enrollment.secretEncrypted, {
      EX: PENDING_ENROL_TTL_SECONDS,
    });

    const meta = getRequestMeta(req);
    await record({
      ...meta,
      actorId: user.id,
      actorUsername: user.username,
      sessionId: session.sessionRef,
      action: "auth.mfa.enrol.start",
      module: AuditModule.AUTH,
      recordType: "User",
      recordId: user.id,
      newValues: { expiresInSeconds: PENDING_ENROL_TTL_SECONDS },
      result: AuditResult.SUCCESS,
    });

    return {
      otpauthUri: enrollment.otpauthUri,
      manualKey: enrollment.manualKey,
      expiresInSeconds: PENDING_ENROL_TTL_SECONDS,
    };
  },

  async verifyMfaEnrolment(params: {
    req: Request;
    userId: string;
    sessionToken: string;
    session: RedisSession;
    input: VerifyEnrolMfaInput;
  }) {
    const { req, userId, sessionToken, session, input } = params;
    const wasLimited = session.pendingSteps.length > 0;

    if (wasLimited) {
      assertFirstStep(session, "ENROL_MFA");
    }

    const user = await loadActiveUserForSecurity(userId);
    const redis = await getRedisClient();
    const pendingEncrypted = await redis.get(pendingEnrolKey(user.id));

    if (!pendingEncrypted) {
      throw HttpError.badRequest(
        "No pending MFA enrolment found or it expired. Start enrolment again.",
      );
    }

    const meta = getRequestMeta(req);
    const valid = await verifyEncryptedTotp(
      user.id,
      pendingEncrypted,
      input.code,
    );
    if (!valid) {
      await recordMfaFailure({
        userId: user.id,
        username: user.username,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
        sessionRef: session.sessionRef,
      });
      await recordSafe({
        ...meta,
        actorId: user.id,
        actorUsername: user.username,
        sessionId: session.sessionRef,
        action: "auth.mfa.enrol.verify",
        module: AuditModule.AUTH,
        recordType: "User",
        recordId: user.id,
        result: AuditResult.FAILURE,
        failureReason: "INVALID_TOTP",
      });
      throwInvalidMfa();
    }

    await clearMfaFailures(user.id);

    // Re-encrypt with current key and generate 10 recovery codes
    const plainSecret = decryptMfaSecret(pendingEncrypted);
    const reEncrypted = encryptMfaSecret(plainSecret);
    const { plainCodes, hashedCodes } = generateRecoveryCodes();
    const enrolledAt = new Date();
    const nextPendingSteps = session.pendingSteps.filter(
      (s) => s !== "ENROL_MFA",
    );
    const isReenrol = user.mfaEnabled;

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          mfaEnabled: true,
          mfaSecretEncrypted: reEncrypted,
          mfaEnrolledAt: enrolledAt,
        },
      });

      await tx.mfaRecoveryCode.deleteMany({ where: { userId: user.id } });
      await tx.mfaRecoveryCode.createMany({
        data: hashedCodes.map((codeHash) => ({
          userId: user.id,
          codeHash,
        })),
      });

      await record(
        {
          ...meta,
          actorId: user.id,
          actorUsername: user.username,
          sessionId: session.sessionRef,
          action: isReenrol ? "auth.mfa.reenrol" : "auth.mfa.enrol.verify",
          module: AuditModule.AUTH,
          recordType: "User",
          recordId: user.id,
          newValues: {
            mfaEnabled: true,
            recoveryCodesIssued: plainCodes.length,
            remainingSteps: nextPendingSteps,
          },
          result: AuditResult.SUCCESS,
        },
        tx,
      );
    });

    await redis.del(pendingEnrolKey(user.id));

    const rotated = await rotateSession(
      sessionToken,
      session,
      { mfaVerified: true, pendingSteps: nextPendingSteps },
      { wasFullSession: !wasLimited },
    );

    return {
      newSessionToken: rotated.newSessionToken,
      ttlSeconds: rotated.ttlSeconds,
      pendingSteps: nextPendingSteps,
      recoveryCodes: plainCodes,
    };
  },

  async changePassword(params: {
    req: Request;
    userId: string;
    sessionToken: string;
    session: RedisSession;
    input: ChangePasswordInput;
  }) {
    const { req, userId, sessionToken, session, input } = params;
    const wasLimited = session.pendingSteps.length > 0;

    if (wasLimited) {
      assertFirstStep(session, "CHANGE_PASSWORD");
    }

    const user = await loadActiveUserForSecurity(userId);
    const meta = getRequestMeta(req);

    const currentValid = await verifyPassword(
      user.passwordHash,
      input.currentPassword,
    );
    if (!currentValid) {
      await recordSafe({
        ...meta,
        actorId: user.id,
        actorUsername: user.username,
        sessionId: session.sessionRef,
        action: "auth.password.change",
        module: AuditModule.AUTH,
        recordType: "User",
        recordId: user.id,
        result: AuditResult.FAILURE,
        failureReason: "INVALID_CURRENT_PASSWORD",
      });
      throw HttpError.unauthorized("Current password is incorrect.");
    }

    if (
      passwordContainsIdentity(input.newPassword, {
        username: user.username,
        email: user.email,
        staffId: user.staffId,
      })
    ) {
      throw HttpError.badRequest(
        "Password must not contain your username, email name or staff ID.",
      );
    }

    // Check against current password and last 5 PasswordHistory entries
    if (await verifyPassword(user.passwordHash, input.newPassword)) {
      throw HttpError.badRequest(
        "New password must be different from your current password.",
      );
    }

    const recentHistory = await prisma.passwordHistory.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: PASSWORD_HISTORY_LIMIT,
      select: { passwordHash: true },
    });

    for (const entry of recentHistory) {
      if (await verifyPassword(entry.passwordHash, input.newPassword)) {
        throw HttpError.badRequest(
          `New password cannot match any of your last ${PASSWORD_HISTORY_LIMIT} passwords.`,
        );
      }
    }

    const newHash = await hashPassword(input.newPassword);
    const changedAt = new Date();
    const nextPendingSteps = session.pendingSteps.filter(
      (s) => s !== "CHANGE_PASSWORD",
    );

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newHash,
          passwordChangedAt: changedAt,
          mustChangePassword: false,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      await tx.passwordHistory.create({
        data: {
          userId: user.id,
          passwordHash: newHash,
        },
      });

      await record(
        {
          ...meta,
          actorId: user.id,
          actorUsername: user.username,
          sessionId: session.sessionRef,
          action: "auth.password.change",
          module: AuditModule.AUTH,
          recordType: "User",
          recordId: user.id,
          newValues: {
            passwordChangedAt: changedAt.toISOString(),
            remainingSteps: nextPendingSteps,
          },
          result: AuditResult.SUCCESS,
        },
        tx,
      );
    });

    await destroyUserSessions(user.id, sessionToken);
    const rotated = await rotateSession(
      sessionToken,
      session,
      { pendingSteps: nextPendingSteps },
      { wasFullSession: !wasLimited },
    );

    const remainingCodes = await countRemainingRecoveryCodes(user.id);

    return {
      newSessionToken: rotated.newSessionToken,
      ttlSeconds: rotated.ttlSeconds,
      pendingSteps: nextPendingSteps,
      passwordChangedAt: changedAt.toISOString(),
      recoveryCodesRemaining: remainingCodes,
    };
  },
};
