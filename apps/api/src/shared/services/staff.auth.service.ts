import type { Request } from "express";
import { UserRoleCode } from "./../auth/role.constants";

import { prisma } from "../../lib/prisma";
import { record, recordSafe, getRequestMeta } from "../audit/audit.service";
import {
  DEPARTMENT_ROLE_CODES,
  PROCUREMENT_ROLE_CODES,
  STORE_ROLE_CODES,
} from "./../auth/role.constants";
import type { StaffLoginInput } from "./../auth/staff.auth.schema";
import { HttpError, ErrorCode } from "../errors/http.errors";
import { verifyPassword } from "../security/password.hash";
import { AuditModule, AuditResult } from "../audit/audit.types";

export type StaffPortal = "department" | "procurement" | "store";

const PORTAL_ROLES: Record<StaffPortal, UserRoleCode[]> = {
  department: DEPARTMENT_ROLE_CODES,
  procurement: PROCUREMENT_ROLE_CODES,
  store: STORE_ROLE_CODES,
};

const GENERIC_FAILURE_MESSAGE = "Invalid credentials.";

export interface StaffLoginResult {
  user: {
    id: string;
    username: string;
    email: string;
    fullName: string;
    profileImageUrl: string | null;
    roles: string[];
    departmentId: string | null;
  };
  requiredSteps: ("VERIFY_MFA" | "CHANGE_PASSWORD" | "ENROL_MFA")[];
}

async function rejectLogin(
  req: Request,
  attempted: string,
  user: { id: string; username: string } | undefined,
  reason: string,
): Promise<never> {
  await recordSafe({
    ...getRequestMeta(req),
    actorId: user?.id ?? null,
    actorUsername: (user?.username ?? attempted).slice(0, 64),
    action: "auth.staff.login",
    module: AuditModule.AUTH,
    recordType: "User",
    recordId: user?.id ?? null,
    result: AuditResult.FAILURE,
    failureReason: reason,
  });
  throw HttpError.unauthorized(GENERIC_FAILURE_MESSAGE, ErrorCode.UNAUTHORIZED);
}

export const staffAuthService = {
  async login(
    req: Request,
    input: StaffLoginInput,
    portal: StaffPortal,
  ): Promise<StaffLoginResult> {
    const identifier = input.identifier.trim();
    const lowered = identifier.toLowerCase();

    const matches = await prisma.user.findMany({
      where: {
        deletedAt: null,
        OR: [
          { email: lowered },
          { username: lowered },
          { staffId: identifier },
        ],
      },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        departmentId: true,
        passwordHash: true,
        status: true,
        profileImageUrl: true,
        mustChangePassword: true,
        mfaEnabled: true,
        userRoles: {
          where: { status: "ACTIVE" },
          select: {
            role: {
              select: { code: true, isActive: true, isPrivileged: true },
            },
          },
        },
      },
      take: 2,
    });

    const user = matches.length === 1 ? matches[0] : undefined;
    const passwordValid = await verifyPassword(
      user?.passwordHash,
      input.password,
    );

    if (matches.length > 1) {
      return rejectLogin(req, identifier, undefined, "AMBIGUOUS_IDENTIFIER");
    }
    if (!user) {
      return rejectLogin(req, identifier, undefined, "UNKNOWN_USER");
    }
    if (!passwordValid) {
      return rejectLogin(req, identifier, user, "INVALID_PASSWORD");
    }
    if (user.status !== "ACTIVE") {
      return rejectLogin(req, identifier, user, `ACCOUNT_${user.status}`);
    }

    const activeRoles = user.userRoles
      .map((ur) => ur.role)
      .filter((r) => r.isActive);
    const roleCodes = activeRoles.map((r) => r.code as string);

    const allowedRoles = PORTAL_ROLES[portal];
    if (
      !roleCodes.some((code) => allowedRoles.includes(code as UserRoleCode))
    ) {
      return rejectLogin(req, identifier, user, "ROLE_MISMATCH");
    }

    const requiredSteps: StaffLoginResult["requiredSteps"] = [];
    if (user.mfaEnabled) requiredSteps.push("VERIFY_MFA");
    if (user.mustChangePassword) requiredSteps.push("CHANGE_PASSWORD");
    if (!user.mfaEnabled && activeRoles.some((r) => r.isPrivileged)) {
      requiredSteps.push("ENROL_MFA");
    }

    await record({
      ...getRequestMeta(req),
      actorId: user.id,
      actorUsername: user.username,
      action: "auth.staff.login",
      module: AuditModule.AUTH,
      recordType: "User",
      recordId: user.id,
      newValues: { stage: "credentials_verified", portal, requiredSteps },
      result: AuditResult.SUCCESS,
    });

    return {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        profileImageUrl: user.profileImageUrl,
        roles: roleCodes,
        departmentId: user.departmentId,
      },
      requiredSteps,
    };
  },
};
