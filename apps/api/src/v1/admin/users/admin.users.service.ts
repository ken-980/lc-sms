/**
 * @file Service layer for admin user provisioning, profile/org updates, role
 * assignments, suspension/activation, password reset, account unlock, MFA
 * reset, and session revocation.
 */
import type { Request } from "express";
import { prisma } from "../../../lib/prisma";
import { diffValues } from "../../../shared/audit/audit.sanitize";
import { getRequestMeta, record } from "../../../shared/audit/audit.service";
import {
  AuditAction,
  AuditModule,
  AuditResult,
} from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import { hashPassword } from "../../../shared/security/password.hash";
import { getRedisClient } from "../../../shared/services/redis.service";
import { destroyUserSessions } from "../../../shared/services/session.store.service";
import { passwordContainsIdentity } from "../../../shared/validation/password";
import type {
  AdminResetPasswordInput,
  AssignRolesInput,
  CreateUserInput,
  SetUserStatusInput,
  UpdateUserInput,
} from "./admin.users.schema";

async function resolveActiveRoles(roleCodes: string[]) {
  const uniqueCodes = Array.from(
    new Set(roleCodes.map((c) => c.trim().toUpperCase())),
  );
  const roles = await prisma.role.findMany({
    where: { code: { in: uniqueCodes }, isActive: true },
    select: { id: true, code: true, isPrivileged: true },
  });

  if (roles.length !== uniqueCodes.length) {
    const found = new Set(roles.map((r) => r.code));
    const missing = uniqueCodes.filter((c) => !found.has(c));
    throw HttpError.badRequest(
      `Unknown or inactive role code(s): ${missing.join(", ")}`,
      { code: ErrorCode.INVALID_REFERENCE },
    );
  }

  return roles;
}

async function validateOrgRefs(params: {
  departmentId?: string | null;
  stationId?: string | null;
}) {
  if (params.departmentId) {
    const dept = await prisma.department.findUnique({
      where: { id: params.departmentId },
      select: { id: true, status: true, deletedAt: true },
    });
    if (!dept || dept.status !== "ACTIVE" || dept.deletedAt) {
      throw HttpError.badRequest("Invalid or inactive departmentId.", {
        code: ErrorCode.INVALID_REFERENCE,
      });
    }
  }

  if (params.stationId) {
    const UUID_REGEX =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!UUID_REGEX.test(params.stationId)) {
      throw HttpError.badRequest("Invalid station ID format.");
    }
    const station = await prisma.station.findUnique({
      where: { id: params.stationId },
      select: { id: true, isActive: true },
    });
    if (!station || !station.isActive) {
      throw HttpError.badRequest(
        "Selected station does not exist or is inactive.",
      );
    }
  }
}

export const adminUsersService = {
  async listUsers(query: {
    search?: string;
    status?: string;
    departmentId?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const skip = (page - 1) * pageSize;

    const where = {
      deletedAt: null,
      ...(query.status
        ? {
            status: query.status as
              | "ACTIVE"
              | "SUSPENDED"
              | "PENDING_ACTIVATION",
          }
        : {}),
      ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      ...(query.search
        ? {
            OR: [
              {
                username: {
                  contains: query.search,
                  mode: "insensitive" as const,
                },
              },
              {
                email: { contains: query.search, mode: "insensitive" as const },
              },
              {
                fullName: {
                  contains: query.search,
                  mode: "insensitive" as const,
                },
              },
              {
                staffId: {
                  contains: query.search,
                  mode: "insensitive" as const,
                },
              },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          phone: true,
          staffId: true,
          rank: true,
          status: true,
          mustChangePassword: true,
          mfaEnabled: true,
          lockedUntil: true,
          lastLoginAt: true,
          createdAt: true,
          department: { select: { id: true, code: true, name: true } },
          station: { select: { id: true, code: true, name: true } },
          userRoles: {
            where: { status: "ACTIVE" },
            select: { role: { select: { id: true, code: true, name: true } } },
          },
        },
      }),
    ]);

    return {
      items: items.map((u) => ({
        ...u,
        roles: u.userRoles.map((ur) => ur.role),
        userRoles: undefined,
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  },

  async getUserById(userId: string) {
    const user = await prisma.user.findUnique({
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
        status: true,
        mustChangePassword: true,
        passwordChangedAt: true,
        mfaEnabled: true,
        mfaEnrolledAt: true,
        failedLoginAttempts: true,
        lockedUntil: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
        department: { select: { id: true, code: true, name: true } },
        station: { select: { id: true, code: true, name: true } },
        userRoles: {
          where: { status: "ACTIVE" },
          select: { role: { select: { id: true, code: true, name: true } } },
        },
      },
    });

    if (!user || user.deletedAt) {
      throw HttpError.notFound("User not found.");
    }

    return {
      ...user,
      roles: user.userRoles.map((ur) => ur.role),
      userRoles: undefined,
    };
  },

  async createUser(params: { req: Request; input: CreateUserInput }) {
    const { req, input } = params;
    const staffId = input.staffId?.trim();
    if (!staffId) {
      throw HttpError.badRequest("Staff ID is required.");
    }

    // Check uniqueness across ALL users including soft-deleted rows
    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: input.username, mode: "insensitive" } },
          { email: { equals: input.email, mode: "insensitive" } },
          { staffId },
        ],
      },
      select: { id: true },
    });

    if (existing) {
      throw HttpError.conflict(
        "A user with this username, email, or staff ID already exists.",
      );
    }

    if (
      passwordContainsIdentity(input.temporaryPassword, {
        username: input.username,
        email: input.email,
        staffId,
      })
    ) {
      throw HttpError.badRequest(
        "Temporary password must not contain the user's username, email name, or staff ID.",
      );
    }

    await validateOrgRefs({
      departmentId: input.departmentId ?? null,
      stationId: input.stationId ?? null,
    });

    const roleCodesToAssign =
      input.roleCodes && input.roleCodes.length > 0
        ? input.roleCodes
        : ["DEPARTMENT_STAFF"];
    const resolvedRoles = await resolveActiveRoles(roleCodesToAssign);
    const passwordHash = await hashPassword(input.temporaryPassword);
    const now = new Date();
    const meta = getRequestMeta(req);

    // Created users start with status = "ACTIVE" and mustChangePassword = true
    const createdUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: input.username,
          email: input.email,
          fullName: input.fullName,
          phone: input.phone ?? null,
          staffId,
          rank: input.rank ?? null,
          departmentId: input.departmentId ?? null,
          stationId: input.stationId ?? null,
          passwordHash,
          passwordChangedAt: now,
          mustChangePassword: true,
          status: "ACTIVE",
          mfaEnabled: false,
        },
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          phone: true,
          staffId: true,
          rank: true,
          status: true,
          mustChangePassword: true,
          mfaEnabled: true,
          departmentId: true,
          stationId: true,
          createdAt: true,
        },
      });

      await tx.passwordHistory.create({
        data: {
          userId: user.id,
          passwordHash,
        },
      });

      await tx.userRole.createMany({
        data: resolvedRoles.map((r) => ({
          userId: user.id,
          roleId: r.id,
          assignedById: meta.actorId ?? null,
          status: "ACTIVE",
        })),
      });

      await record(
        {
          ...meta,
          action: AuditAction.CREATE,
          module: AuditModule.USERS,
          recordType: "User",
          recordId: user.id,
          newValues: {
            id: user.id,
            username: user.username,
            email: user.email,
            status: user.status,
            mustChangePassword: user.mustChangePassword,
            roles: resolvedRoles.map((r) => r.code),
          },
          result: AuditResult.SUCCESS,
        },
        tx,
      );

      return user;
    });

    return {
      ...createdUser,
      roles: resolvedRoles.map((r) => r.code),
    };
  },

  async updateUser(params: {
    req: Request;
    targetUserId: string;
    input: UpdateUserInput;
  }) {
    const { req, targetUserId, input } = params;
    const existing = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        phone: true,
        staffId: true,
        rank: true,
        departmentId: true,
        stationId: true,
        deletedAt: true,
      },
    });

    if (!existing || existing.deletedAt) {
      throw HttpError.notFound("User not found.");
    }

    if (
      input.staffId !== undefined &&
      input.staffId !== null &&
      !input.staffId.trim()
    ) {
      throw HttpError.badRequest("Staff ID cannot be empty.");
    }

    if (
      input.email &&
      input.email.toLowerCase() !== existing.email.toLowerCase()
    ) {
      const dup = await prisma.user.findFirst({
        where: {
          email: { equals: input.email, mode: "insensitive" },
          id: { not: existing.id },
        },
        select: { id: true },
      });
      if (dup) {
        throw HttpError.conflict("Email is already in use by another account.");
      }
    }

    await validateOrgRefs({
      departmentId:
        input.departmentId !== undefined
          ? input.departmentId
          : existing.departmentId,
      stationId:
        input.stationId !== undefined ? input.stationId : existing.stationId,
    });

    const nextEmail = input.email ? input.email.toLowerCase() : existing.email;
    const nextFullName = input.fullName ?? existing.fullName;
    const nextPhone = input.phone !== undefined ? input.phone : existing.phone;
    const nextStaffId =
      input.staffId !== undefined && input.staffId !== null
        ? input.staffId.trim()
        : existing.staffId;
    const nextRank = input.rank !== undefined ? input.rank : existing.rank;
    const nextDeptId =
      input.departmentId !== undefined
        ? input.departmentId
        : existing.departmentId;
    const nextStationId =
      input.stationId !== undefined ? input.stationId : existing.stationId;

    const { oldValues, newValues } = diffValues(
      {
        email: existing.email,
        fullName: existing.fullName,
        phone: existing.phone,
        staffId: existing.staffId,
        rank: existing.rank,
        departmentId: existing.departmentId,
        stationId: existing.stationId,
      },
      {
        email: nextEmail,
        fullName: nextFullName,
        phone: nextPhone,
        staffId: nextStaffId,
        rank: nextRank,
        departmentId: nextDeptId,
        stationId: nextStationId,
      },
    );

    const meta = getRequestMeta(req);
    return prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: existing.id },
        data: {
          email: nextEmail,
          fullName: nextFullName,
          phone: nextPhone,
          staffId: nextStaffId,
          rank: nextRank,
          departmentId: nextDeptId,
          stationId: nextStationId,
        },
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          phone: true,
          staffId: true,
          rank: true,
          departmentId: true,
          stationId: true,
          updatedAt: true,
        },
      });

      await record(
        {
          ...meta,
          action: AuditAction.UPDATE,
          module: AuditModule.USERS,
          recordType: "User",
          recordId: existing.id,
          oldValues,
          newValues,
          result: AuditResult.SUCCESS,
        },
        tx,
      );

      return updated;
    });
  },

  async assignRoles(params: {
    req: Request;
    targetUserId: string;
    input: AssignRolesInput;
  }) {
    const { req, targetUserId, input } = params;
    const target = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        username: true,
        departmentId: true,
        stationId: true,
        deletedAt: true,
        userRoles: {
          where: { status: "ACTIVE" },
          select: { role: { select: { code: true } } },
        },
      },
    });

    if (!target || target.deletedAt) {
      throw HttpError.notFound("User not found.");
    }

    const previousRoles = target.userRoles.map((ur) => ur.role.code);
    const resolvedRoles = await resolveActiveRoles(input.roleCodes);
    const nextRoleCodes = resolvedRoles.map((r) => r.code);
    const meta = getRequestMeta(req);
    const orgUpdates = {
      ...(input.departmentId !== undefined
        ? { departmentId: input.departmentId }
        : {}),
      ...(input.stationId !== undefined ? { stationId: input.stationId } : {}),
    };

    await validateOrgRefs(orgUpdates);

    await prisma.$transaction(async (tx) => {
      if (Object.keys(orgUpdates).length > 0) {
        await tx.user.update({
          where: { id: target.id },
          data: orgUpdates,
        });
      }

      await tx.userRole.updateMany({
        where: { userId: target.id, status: "ACTIVE" },
        data: { status: "REVOKED", revokedAt: new Date() },
      });

      for (const role of resolvedRoles) {
        await tx.userRole.create({
          data: {
            userId: target.id,
            roleId: role.id,
            status: "ACTIVE",
            assignedById: meta.actorId ?? null,
          },
        });
      }

      await record(
        {
          ...meta,
          action: AuditAction.ROLE_ASSIGN,
          module: AuditModule.ROLES,
          recordType: "User",
          recordId: target.id,
          oldValues: {
            roles: previousRoles,
            departmentId: target.departmentId,
            stationId: target.stationId,
          },
          newValues: {
            roles: nextRoleCodes,
            departmentId:
              input.departmentId !== undefined
                ? input.departmentId
                : target.departmentId,
            stationId:
              input.stationId !== undefined ? input.stationId : target.stationId,
          },
          result: AuditResult.SUCCESS,
        },
        tx,
      );
    });

    // Force fresh session load / re-login so role claims update cleanly
    await destroyUserSessions(target.id);

    return { userId: target.id, roles: nextRoleCodes };
  },

  async setUserStatus(params: {
    req: Request;
    targetUserId: string;
    input: SetUserStatusInput;
  }) {
    const { req, targetUserId, input } = params;
    const existing = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, username: true, status: true, deletedAt: true },
    });

    if (!existing || existing.deletedAt) {
      throw HttpError.notFound("User not found.");
    }

    const meta = getRequestMeta(req);
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.user.update({
        where: { id: existing.id },
        data: { status: input.status },
        select: { id: true, username: true, status: true, updatedAt: true },
      });

      await record(
        {
          ...meta,
          action: AuditAction.UPDATE,
          module: AuditModule.USERS,
          recordType: "User",
          recordId: existing.id,
          oldValues: { status: existing.status },
          newValues: { status: input.status, reason: input.reason ?? null },
          result: AuditResult.SUCCESS,
        },
        tx,
      );

      return row;
    });

    if (input.status === "SUSPENDED") {
      await destroyUserSessions(existing.id);
    }

    return updated;
  },

  async resetUserPassword(params: {
    req: Request;
    targetUserId: string;
    input: AdminResetPasswordInput;
  }) {
    const { req, targetUserId, input } = params;
    const existing = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        username: true,
        email: true,
        staffId: true,
        deletedAt: true,
      },
    });

    if (!existing || existing.deletedAt) {
      throw HttpError.notFound("User not found.");
    }

    if (
      passwordContainsIdentity(input.temporaryPassword, {
        username: existing.username,
        email: existing.email,
        staffId: existing.staffId,
      })
    ) {
      throw HttpError.badRequest(
        "Temporary password must not contain the user's username, email name, or staff ID.",
      );
    }

    const newHash = await hashPassword(input.temporaryPassword);
    const changedAt = new Date();
    const meta = getRequestMeta(req);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.id },
        data: {
          passwordHash: newHash,
          passwordChangedAt: changedAt,
          mustChangePassword: true,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      await tx.passwordHistory.create({
        data: {
          userId: existing.id,
          passwordHash: newHash,
        },
      });

      await record(
        {
          ...meta,
          action: AuditAction.PASSWORD_RESET,
          module: AuditModule.USERS,
          recordType: "User",
          recordId: existing.id,
          newValues: {
            mustChangePassword: true,
            passwordChangedAt: changedAt.toISOString(),
          },
          result: AuditResult.SUCCESS,
        },
        tx,
      );
    });

    await destroyUserSessions(existing.id);

    return {
      userId: existing.id,
      mustChangePassword: true,
      passwordChangedAt: changedAt.toISOString(),
    };
  },

  async unlockUser(params: { req: Request; targetUserId: string }) {
    const { req, targetUserId } = params;
    const existing = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        username: true,
        failedLoginAttempts: true,
        lockedUntil: true,
        deletedAt: true,
      },
    });

    if (!existing || existing.deletedAt) {
      throw HttpError.notFound("User not found.");
    }

    const meta = getRequestMeta(req);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });

      await record(
        {
          ...meta,
          action: "admin.user.unlock",
          module: AuditModule.USERS,
          recordType: "User",
          recordId: existing.id,
          oldValues: {
            failedLoginAttempts: existing.failedLoginAttempts,
            lockedUntil: existing.lockedUntil?.toISOString() ?? null,
          },
          newValues: { failedLoginAttempts: 0, lockedUntil: null },
          result: AuditResult.SUCCESS,
        },
        tx,
      );
    });

    const redis = await getRedisClient();
    await redis.del(`sms:mfa-fail:${existing.id}`);

    return { userId: existing.id, lockedUntil: null, failedLoginAttempts: 0 };
  },

  async resetUserMfa(params: { req: Request; targetUserId: string }) {
    const { req, targetUserId } = params;
    const existing = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        username: true,
        mfaEnabled: true,
        deletedAt: true,
      },
    });

    if (!existing || existing.deletedAt) {
      throw HttpError.notFound("User not found.");
    }

    const meta = getRequestMeta(req);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.id },
        data: {
          mfaEnabled: false,
          mfaSecretEncrypted: null,
          mfaEnrolledAt: null,
        },
      });
      await tx.mfaRecoveryCode.deleteMany({ where: { userId: existing.id } });

      await record(
        {
          ...meta,
          action: "admin.user.mfa.reset",
          module: AuditModule.USERS,
          recordType: "User",
          recordId: existing.id,
          oldValues: { mfaEnabled: existing.mfaEnabled },
          newValues: { mfaEnabled: false },
          result: AuditResult.SUCCESS,
        },
        tx,
      );
    });

    const redis = await getRedisClient();
    await Promise.all([
      redis.del(`sms:mfa-pending:${existing.id}`),
      redis.del(`sms:mfa-fail:${existing.id}`),
    ]);
    await destroyUserSessions(existing.id);

    return { userId: existing.id, mfaEnabled: false };
  },

  async revokeUserSessions(params: { req: Request; targetUserId: string }) {
    const { req, targetUserId } = params;
    const existing = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, username: true, deletedAt: true },
    });

    if (!existing || existing.deletedAt) {
      throw HttpError.notFound("User not found.");
    }

    const revokedCount = await destroyUserSessions(existing.id);
    const meta = getRequestMeta(req);

    await record({
      ...meta,
      action: "admin.user.sessions.revoke",
      module: AuditModule.USERS,
      recordType: "User",
      recordId: existing.id,
      newValues: { revokedCount },
      result: AuditResult.SUCCESS,
    });

    return { userId: existing.id, revokedCount };
  },
};
