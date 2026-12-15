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

import { createHash } from "node:crypto";
import sharp from "sharp";
import { diffValues } from "../../shared/audit/audit.sanitize";
import {
  destroyOtherUserSessions,
  destroyUserSessionByRef,
  listUserSessions,
} from "../../shared/services/session.store.service";
import { getStorageProvider } from "../../shared/storage/local.storage.provider";
import type { DisableMfaInput, UpdateProfileInput } from "./account.schema";

const MAX_AVATAR_BYTES = 1024 * 1024; // 1 MB
const ALLOWED_IMAGE_FORMATS = new Set(["png", "jpeg", "jpg", "webp"]);

function assertSafeStorageKey(
  storageKey: string,
  expectedPrefix: string,
): void {
  if (
    !storageKey.startsWith(expectedPrefix) ||
    storageKey.includes("..") ||
    storageKey.includes("\\")
  ) {
    throw HttpError.badRequest("Invalid storage key.");
  }
}

const SECURITY_ACTIONS = new Set([
  "auth.admin.login",
  "auth.staff.login",
  "auth.session.create",
  "auth.logout",
  "auth.reauth",
  "auth.password.change",
  "auth.mfa.verify",
  "auth.mfa.recovery.used",
  "auth.mfa.enrol.start",
  "auth.mfa.enrol.verify",
  "auth.mfa.reenrol",
  "auth.mfa.recovery.regenerate",
  "auth.mfa.disable",
  "auth.mfa.lockout",
  "account.profile.update",
  "account.avatar.update",
  "account.session.revoke",
]);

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
  async getMe(userId: string, session: RedisSession) {
    const dbUser = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        phone: true,
        staffId: true,
        rank: true,
        profileImageUrl: true,
        mfaEnabled: true,
        mfaEnrolledAt: true,
        passwordChangedAt: true,
        lastLoginAt: true,
        status: true,
        deletedAt: true,
        departmentId: true,
        department: {
          select: {
            id: true,
            name: true,
            headId: true,
          },
        },
        station: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },

        userRoles: {
          where: { status: "ACTIVE" },
          select: {
            role: {
              select: {
                code: true,
                isActive: true,
                permissions: {
                  select: {
                    permission: {
                      select: { resource: true, action: true },
                    },
                  },
                },
              },
            },
          },
        },
        signatureImages: {
          where: { isActive: true },
          take: 1,
          select: { id: true },
        },
      },
    });

    if (!dbUser || dbUser.deletedAt || dbUser.status !== "ACTIVE") {
      throw HttpError.unauthorized("Account is inactive or not found.");
    }

    const recoveryCodesRemaining = await countRemainingRecoveryCodes(dbUser.id);
    const roles = dbUser.userRoles
      .map((ur) => ur.role)
      .filter((r) => r.isActive)
      .map((r) => r.code);
    const resolvedPermissions = new Set(
      dbUser.userRoles.flatMap((ur) =>
        ur.role.permissions.map(
          ({ permission }) => `${permission.resource}:${permission.action}`,
        ),
      ),
    );
    const activeSignature = dbUser.signatureImages[0] ?? null;
    const canSign =
      roles.includes("signature:manage-own") ||
      resolvedPermissions.has("signature:manage-own");

    return {
      id: dbUser.id,
      username: dbUser.username,
      email: dbUser.email,
      fullName: dbUser.fullName,
      phone: dbUser.phone,
      staffId: dbUser.staffId,
      rank: dbUser.rank,
      profileImageUrl: dbUser.profileImageUrl,
      roles,
      capabilities: {
        canSign,
        hasSignatureImage: Boolean(activeSignature),
      },
      department: dbUser.department
        ? {
            id: dbUser.department.id,
            name: dbUser.department.name,
            isHead: dbUser.department.headId === dbUser.id,
          }
        : null,
      station: dbUser.station
        ? {
            id: dbUser.station.id,
            code: dbUser.station.code,
            name: dbUser.station.name,
          }
        : null,
      security: {
        mfaEnabled: dbUser.mfaEnabled,
        mfaEnrolledAt: dbUser.mfaEnrolledAt?.toISOString() ?? null,
        recoveryCodesRemaining,
        passwordChangedAt: dbUser.passwordChangedAt.toISOString(),
        lastLoginAt: dbUser.lastLoginAt?.toISOString() ?? null,
        pendingSteps: session.pendingSteps,
      },
    };
  },

  async updateProfile(params: {
    req: Request;
    userId: string;
    session: RedisSession;
    input: UpdateProfileInput;
  }) {
    const { req, userId, session, input } = params;
    const existing = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        phone: true,
        status: true,
        deletedAt: true,
      },
    });

    if (!existing || existing.deletedAt || existing.status !== "ACTIVE") {
      throw HttpError.unauthorized("Account is inactive or not found.");
    }

    const nextEmail = input.email ? input.email.toLowerCase() : existing.email;
    const emailChanged = nextEmail !== existing.email;

    if (emailChanged) {
      // Check uniqueness across ALL users including soft-deleted ones
      const duplicate = await prisma.user.findFirst({
        where: {
          email: { equals: nextEmail, mode: "insensitive" },
          id: { not: existing.id },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw HttpError.conflict("Email address is already in use.", {
          code: ErrorCode.CONFLICT,
          details: { field: "email" },
        });
      }
    }

    const nextFullName = input.fullName ?? existing.fullName;
    const nextPhone = input.phone !== undefined ? input.phone : existing.phone;

    const meta = getRequestMeta(req);
    const beforeSnapshot = {
      fullName: existing.fullName,
      phone: existing.phone,
      email: existing.email,
    };
    const afterSnapshot = {
      fullName: nextFullName,
      phone: nextPhone,
      email: nextEmail,
    };

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.user.update({
        where: { id: existing.id },
        data: {
          fullName: nextFullName,
          phone: nextPhone,
          email: nextEmail,
        },
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          phone: true,
          staffId: true,
          rank: true,
          profileImageUrl: true,
        },
      });

      const { oldValues, newValues } = diffValues(
        beforeSnapshot,
        afterSnapshot,
      );
      await record(
        {
          ...meta,
          actorId: existing.id,
          actorUsername: existing.username,
          sessionId: session.sessionRef,
          action: "account.profile.update",
          module: AuditModule.ACCOUNT,
          recordType: "User",
          recordId: existing.id,
          oldValues,
          newValues,
          result: AuditResult.SUCCESS,
        },
        tx,
      );

      return row;
    });

    return updated;
  },

  async uploadAvatar(params: {
    req: Request;
    userId: string;
    session: RedisSession;
    fileBuffer: Buffer;
  }) {
    const { req, userId, session, fileBuffer } = params;
    if (!fileBuffer || fileBuffer.byteLength === 0) {
      throw HttpError.badRequest("Avatar image file is required.");
    }
    if (fileBuffer.byteLength > MAX_AVATAR_BYTES) {
      throw new HttpError(413, "Avatar image must be 1 MB or smaller.", {
        code: ErrorCode.PAYLOAD_TOO_LARGE,
      });
    }

    // Content-sniff format with sharp metadata (never trust filename extension)
    const image = sharp(fileBuffer, { failOn: "error" });
    const metadata = await image.metadata();
    if (!metadata.format || !ALLOWED_IMAGE_FORMATS.has(metadata.format)) {
      throw HttpError.badRequest(
        "Unsupported image format. Only PNG, JPEG, and WebP are allowed.",
      );
    }

    const processedWebp = await sharp(fileBuffer, { failOn: "error" })
      .rotate()
      .resize(256, 256, { fit: "cover" })
      .webp({ quality: 85 })
      .toBuffer();

    const contentHash = createHash("sha256")
      .update(processedWebp)
      .digest("hex")
      .slice(0, 12);
    const storageKey = `avatars/${userId}/${contentHash}.webp`;
    const avatarUrl = `/api/v1/account/avatar/${userId}?v=${contentHash}`;

    const storage = getStorageProvider();
    await storage.put(storageKey, processedWebp, "image/webp");

    const existing = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, profileImageUrl: true },
    });
    if (!existing) {
      throw HttpError.notFound("User not found.");
    }

    const meta = getRequestMeta(req);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.id },
        data: { profileImageUrl: avatarUrl },
      });

      await record(
        {
          ...meta,
          actorId: existing.id,
          actorUsername: existing.username,
          sessionId: session.sessionRef,
          action: "account.avatar.update",
          module: AuditModule.ACCOUNT,
          recordType: "User",
          recordId: existing.id,
          oldValues: { profileImageUrl: existing.profileImageUrl },
          newValues: {
            profileImageUrl: avatarUrl,
            sizeBytes: processedWebp.byteLength,
          },
          result: AuditResult.SUCCESS,
        },
        tx,
      );
    });

    return { profileImageUrl: avatarUrl };
  },

  async deleteAvatar(params: {
    req: Request;
    userId: string;
    session: RedisSession;
  }) {
    const { req, userId, session } = params;
    const existing = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, profileImageUrl: true },
    });
    if (!existing) {
      throw HttpError.notFound("User not found.");
    }

    const prevUrl = existing.profileImageUrl;
    const match = prevUrl?.match(
      /^\/api\/v1\/account\/avatar\/[^?]+\?v=([a-f0-9]+)$/,
    );
    if (match) {
      const storageKey = `avatars/${userId}/${match[1]}.webp`;
      await getStorageProvider().delete(storageKey);
    }

    const meta = getRequestMeta(req);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.id },
        data: { profileImageUrl: null },
      });

      await record(
        {
          ...meta,
          actorId: existing.id,
          actorUsername: existing.username,
          sessionId: session.sessionRef,
          action: "account.avatar.update",
          module: AuditModule.ACCOUNT,
          recordType: "User",
          recordId: existing.id,
          oldValues: { profileImageUrl: prevUrl },
          newValues: { profileImageUrl: null },
          result: AuditResult.SUCCESS,
        },
        tx,
      );
    });

    return { profileImageUrl: null };
  },

  async getAvatar(targetUserId: string) {
    const user = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, profileImageUrl: true, deletedAt: true },
    });

    if (!user || user.deletedAt || !user.profileImageUrl) {
      throw HttpError.notFound("Avatar not found.");
    }

    if (user.profileImageUrl.startsWith("https://")) {
      return { redirectUrl: user.profileImageUrl };
    }

    const match = user.profileImageUrl.match(
      /^\/api\/v1\/account\/avatar\/[^?]+(?:\?v=([a-f0-9]+))?$/,
    );
    if (!match?.[1]) {
      throw HttpError.notFound("Avatar not found.");
    }

    const key = `avatars/${user.id}/${match[1]}.webp`;
    const buffer = await getStorageProvider().get(key);
    if (!buffer) {
      throw HttpError.notFound("Avatar file not found.");
    }

    return { buffer, mimeType: "image/webp" };
  },

  async getSessions(userId: string, currentSessionRef: string) {
    return listUserSessions(userId, currentSessionRef);
  },

  async revokeSession(params: {
    req: Request;
    userId: string;
    session: RedisSession;
    targetSessionRef: string;
  }) {
    const { req, userId, session, targetSessionRef } = params;
    if (targetSessionRef === session.sessionRef) {
      throw HttpError.badRequest(
        "Cannot revoke the current active session here. Use POST /logout instead.",
      );
    }

    const removed = await destroyUserSessionByRef(userId, targetSessionRef);
    if (!removed) {
      throw HttpError.notFound("Session not found.");
    }

    const meta = getRequestMeta(req);
    await record({
      ...meta,
      actorId: userId,
      actorUsername: session.username,
      sessionId: session.sessionRef,
      action: "account.session.revoke",
      module: AuditModule.ACCOUNT,
      recordType: "Session",
      recordId: targetSessionRef,
      newValues: { revokedSessionRef: targetSessionRef },
      result: AuditResult.SUCCESS,
    });
  },

  async revokeOtherSessions(params: {
    req: Request;
    userId: string;
    session: RedisSession;
  }) {
    const { req, userId, session } = params;
    const revokedCount = await destroyOtherUserSessions(
      userId,
      session.sessionRef,
    );

    const meta = getRequestMeta(req);
    await record({
      ...meta,
      actorId: userId,
      actorUsername: session.username,
      sessionId: session.sessionRef,
      action: "account.session.revoke",
      module: AuditModule.ACCOUNT,
      recordType: "Session",
      recordId: session.sessionRef,
      newValues: { revokedOtherSessionsCount: revokedCount },
      result: AuditResult.SUCCESS,
    });

    return { revokedCount };
  },

  async getSecurityActivity(userId: string) {
    const rows = await prisma.auditLog.findMany({
      where: {
        actorId: userId,
        action: { in: Array.from(SECURITY_ACTIONS) },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        action: true,
        module: true,
        result: true,
        failureReason: true,
        ipAddress: true,
        createdAt: true,
      },
    });

    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    }));
  },

  async startMfaReenrolment(params: {
    req: Request;
    userId: string;
    session: RedisSession;
  }) {
    const { req, userId, session } = params;
    const user = await loadActiveUserForSecurity(userId);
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
      newValues: { reenrol: true, expiresInSeconds: PENDING_ENROL_TTL_SECONDS },
      result: AuditResult.SUCCESS,
    });

    return {
      otpauthUri: enrollment.otpauthUri,
      manualKey: enrollment.manualKey,
      expiresInSeconds: PENDING_ENROL_TTL_SECONDS,
    };
  },

  async regenerateRecoveryCodes(params: {
    req: Request;
    userId: string;
    sessionToken: string;
    session: RedisSession;
  }) {
    const { req, userId, sessionToken, session } = params;
    const user = await loadActiveUserForSecurity(userId);
    if (!user.mfaEnabled) {
      throw HttpError.badRequest("MFA is not enabled on this account.");
    }

    const { plainCodes, hashedCodes } = generateRecoveryCodes();
    const meta = getRequestMeta(req);

    await prisma.$transaction(async (tx) => {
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
          action: "auth.mfa.recovery.regenerate",
          module: AuditModule.AUTH,
          recordType: "User",
          recordId: user.id,
          newValues: { recoveryCodesIssued: plainCodes.length },
          result: AuditResult.SUCCESS,
        },
        tx,
      );
    });

    const rotated = await rotateSession(
      sessionToken,
      session,
      { pendingSteps: session.pendingSteps },
      { wasFullSession: true },
    );

    return {
      newSessionToken: rotated.newSessionToken,
      ttlSeconds: rotated.ttlSeconds,
      recoveryCodes: plainCodes,
    };
  },

  async disableMfa(params: {
    req: Request;
    userId: string;
    sessionToken: string;
    session: RedisSession;
    input: DisableMfaInput;
  }) {
    const { req, userId, sessionToken, session, input } = params;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        status: true,
        deletedAt: true,
        mfaEnabled: true,
        userRoles: {
          where: { status: "ACTIVE" },
          select: {
            role: {
              select: { code: true, isPrivileged: true, isActive: true },
            },
          },
        },
      },
    });

    if (!user || user.deletedAt || user.status !== "ACTIVE") {
      throw HttpError.unauthorized("Account is inactive or not found.");
    }

    const hasPrivilegedRole = user.userRoles.some(
      (ur) =>
        ur.role.isActive &&
        (ur.role.isPrivileged ||
          ur.role.code === "SUPER_ADMIN" ||
          ur.role.code === "SYSTEM_ADMIN"),
    );

    if (hasPrivilegedRole) {
      throw HttpError.forbidden(
        "MFA cannot be disabled for SUPER_ADMIN or SYSTEM_ADMIN accounts.",
      );
    }

    if (!user.mfaEnabled) {
      throw HttpError.badRequest("MFA is already disabled on this account.");
    }

    const meta = getRequestMeta(req);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          mfaEnabled: false,
          mfaSecretEncrypted: null,
          mfaEnrolledAt: null,
        },
      });
      await tx.mfaRecoveryCode.deleteMany({ where: { userId: user.id } });

      await record(
        {
          ...meta,
          actorId: user.id,
          actorUsername: user.username,
          sessionId: session.sessionRef,
          action: "auth.mfa.disable",
          module: AuditModule.AUTH,
          recordType: "User",
          recordId: user.id,
          newValues: { mfaEnabled: false, reason: input.reason ?? null },
          result: AuditResult.SUCCESS,
        },
        tx,
      );
    });

    const redis = await getRedisClient();
    await redis.del(pendingEnrolKey(user.id));

    const rotated = await rotateSession(
      sessionToken,
      session,
      { mfaVerified: false, pendingSteps: [] },
      { wasFullSession: true },
    );

    return {
      newSessionToken: rotated.newSessionToken,
      ttlSeconds: rotated.ttlSeconds,
      mfaEnabled: false,
    };
  },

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
