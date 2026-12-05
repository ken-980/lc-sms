/**
 * @file Admin authentication business logic.
 *
 * Verifies an administrator's credentials and reports which setup steps are
 * still required. It does NOT create a session: the controller decides between
 * a limited session (steps outstanding) and a full session (no steps left).
 *
 * Security rules implemented here:
 *  - Every failure returns the SAME generic 401, so the response never reveals
 *    whether an account exists, is disabled, or is not an administrator. The real
 *    reason is written to the audit log only.
 *  - A password check always runs (against a dummy hash when no user matched), so
 *    response time does not reveal whether the account exists.
 *  - Role checks use role CODES and exact matching: a SYSTEM_ADMIN cannot use the
 *    SUPER_ADMIN portal and the reverse.
 */
import type { Request } from "express";

import { prisma } from "../../../lib/prisma";
import {
  record,
  recordSafe,
  getRequestMeta,
} from "../../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import { verifyPassword } from "../../../shared/security/password.hash";
import { UserRoleCode } from "../../../shared/auth/role.constants";

/** Role codes allowed to use the admin portal. */
const ADMIN_ROLE_CODES: UserRoleCode[] = ["SUPER_ADMIN", "SYSTEM_ADMIN"];
/** An administrative role code. */
export type AdminRoleCode = (typeof ADMIN_ROLE_CODES)[number];

/** Steps the user must still complete before receiving a full session. */
export type LoginStep = "VERIFY_MFA" | "CHANGE_PASSWORD" | "ENROL_MFA";

/** Message sent to the client for every failed login, whatever the real cause. */
const GENERIC_FAILURE_MESSAGE = "Invalid credentials.";

/**
 * Input for {@link adminAuthService.login}. `identifier` and `password` must
 * already be validated and trimmed by the controller (`loginPasswordSchema`).
 *
 * @typedef {object} AdminLoginInput
 * @property {string} identifier Email, username or staff ID.
 * @property {string} password Prepared plaintext password.
 * @property {AdminRoleCode} [expectedRole] Portal the user is logging in to. Set it
 * from the ROUTE (e.g. /admin/super/login), never from the request body.
 */
export interface AdminLoginInput {
  identifier: string;
  password: string;
  expectedRole: AdminRoleCode;
}

/**
 * Result of a successful credential check.
 *
 * @typedef {object} AdminLoginResult
 * @property {object} user Safe user details (never includes the password hash).
 * @property {LoginStep[]} requiredSteps Outstanding steps; empty means a full session may be issued.
 */
export interface AdminLoginResult {
  user: {
    id: string;
    username: string;
    email: string;
    fullName: string;
    profileImageUrl: string | null;
    roles: string[];
    departmentId: string | null;
  };
  requiredSteps: LoginStep[];
}

/**
 * @param {string} code
 * @returns {code is AdminRoleCode} True for SUPER_ADMIN and SYSTEM_ADMIN.
 */
function isAdminRole(code: string): code is AdminRoleCode {
  return (ADMIN_ROLE_CODES as readonly string[]).includes(code);
}

/**
 * Audits a failed login with its real reason, then throws the generic 401.
 *
 * @param {Request} req Express request (for IP, user agent, request ID).
 * @param {string} attempted The identifier the caller typed.
 * @param {{ id: string, username: string } | undefined} user The matched user, if any.
 * @param {string} reason Internal reason, stored in `failureReason` only.
 * @returns {Promise<never>}
 * @throws {HttpError} Always: 401 `UNAUTHORIZED`.
 */
async function rejectLogin(
  req: Request,
  attempted: string,
  user: { id: string; username: string } | undefined,
  reason: string,
): Promise<never> {
  await recordSafe({
    ...getRequestMeta(req),
    actorId: user?.id ?? null,
    // For unknown users this is whatever was typed: treat it as potentially sensitive.
    actorUsername: (user?.username ?? attempted).slice(0, 64),
    action: "auth.admin.login",
    module: AuditModule.AUTH,
    recordType: "User",
    recordId: user?.id ?? null,
    result: AuditResult.FAILURE,
    failureReason: reason,
  });
  // never return this to the client
  console.warn("[login] rejected", { reason: "USER_NOT_FOUND" });
  throw HttpError.unauthorized(GENERIC_FAILURE_MESSAGE, ErrorCode.UNAUTHORIZED);
}

export const adminAuthService = {
  /**
   * Verifies administrator credentials.
   *
   * @param {Request} req Express request.
   * @param {AdminLoginInput} input Validated login input.
   * @returns {Promise<AdminLoginResult>} The user and any outstanding setup steps.
   * @throws {HttpError} 401 `UNAUTHORIZED` (generic) for every kind of failure.
   *
   * @example
   * const { user, requiredSteps } = await adminAuthService.login(req, {
   *   identifier: body.identifier,
   *   password: body.password,
   *   expectedRole: "SUPER_ADMIN",
   * });
   */
  async login(req: Request, input: AdminLoginInput): Promise<AdminLoginResult> {
    const identifier = input.identifier.trim();
    // Emails and usernames are stored lower-case; staff IDs are case-sensitive.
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
        profileImageUrl: true,
        departmentId: true,
        passwordHash: true,
        status: true,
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
      take: 2, // two matches means the identifier is ambiguous
    });

    const user = matches.length === 1 ? matches[0] : undefined;

    // Always verify, even with no user (dummy hash), so timing is the same.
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
      // TODO(lockout): increment the failed-attempt counter here and lock the
      // account after the configured threshold (needs fields on User).
      return rejectLogin(req, identifier, user, "INVALID_PASSWORD");
    }
    if (user.status !== "ACTIVE") {
      return rejectLogin(req, identifier, user, `ACCOUNT_${user.status}`);
    }

    // Use role CODES (names are display text such as "Super Administrator").
    const activeRoles = user.userRoles
      .map((ur) => ur.role)
      .filter((role) => role.isActive);
    const roleCodes = activeRoles.map((role) => role.code);

    if (!roleCodes.some(isAdminRole)) {
      return rejectLogin(req, identifier, user, ErrorCode.FORBIDDEN);
    }
    // Exact match: SUPER_ADMIN does not satisfy a SYSTEM_ADMIN portal, or vice versa.
    if (!roleCodes.includes(input.expectedRole)) {
      return rejectLogin(req, identifier, user, "ROLE_MISMATCH");
    }

    // Work out what must happen before a full session may be issued.
    const requiredSteps: LoginStep[] = [];
    if (user.mfaEnabled) requiredSteps.push("VERIFY_MFA");
    if (user.mustChangePassword) requiredSteps.push("CHANGE_PASSWORD");
    if (!user.mfaEnabled && activeRoles.some((role) => role.isPrivileged)) {
      requiredSteps.push("ENROL_MFA"); // privileged roles must use MFA
    }

    // Fail closed: if this audit write fails the login fails, so no credential
    // check ever succeeds without a record. Move it into the session-creation
    // transaction once sessions exist.
    await record({
      ...getRequestMeta(req),
      actorId: user.id,
      actorUsername: user.username,
      action: "auth.admin.login",
      module: AuditModule.AUTH,
      recordType: "User",
      recordId: user.id,
      newValues: { stage: "credentials_verified", requiredSteps },
      result: AuditResult.SUCCESS,
    });

    // Explicit fields only: never return the password hash.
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
