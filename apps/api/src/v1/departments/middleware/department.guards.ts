/**
 * @file Independent RBAC and session guards for the Department mini-app.
 * Enforces full-session status and department portal role boundaries without
 * coupling to admin or stores middleware.
 */
import type { Request, Response, NextFunction } from "express";
import { HttpError, ErrorCode } from "../../../shared/errors/http.errors";

export const DEPARTMENT_PORTAL_ROLES = [
  "DEPARTMENT_HEAD",
  "DEPARTMENT_STAFF",
] as const;

export type DepartmentRoleCode = (typeof DEPARTMENT_PORTAL_ROLES)[number];

/**
 * Ensures the request has an active authenticated session, no pending setup
 * steps, and holds at least one Department portal role.
 * Blocks Storekeepers, Procurement, and Admins from calling `/department/*`.
 *
 * @param {Request} req
 * @param {Response} _res
 * @param {NextFunction} next
 * @throws {HttpError} 401 if unauthenticated; 403 if session is limited or wrong portal.
 */
export function requireDepartmentAccess(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    throw HttpError.unauthorized(
      "Authentication required.",
      ErrorCode.UNAUTHORIZED,
    );
  }

  const pendingSteps =
    req.pendingSteps ??
    (req.user as typeof req.user & { pendingSteps?: string[] }).pendingSteps ??
    [];

  if (pendingSteps.length > 0) {
    throw HttpError.forbidden(
      "Complete required account setup steps before accessing the department portal.",
      ErrorCode.FORBIDDEN,
    );
  }

  const hasDepartmentRole = req.user.roles.some((role) =>
    (DEPARTMENT_PORTAL_ROLES as readonly string[]).includes(role),
  );

  if (!hasDepartmentRole) {
    throw HttpError.forbidden(
      "Access denied. Department portal role required.",
      ErrorCode.FORBIDDEN,
    );
  }

  next();
}

/**
 * Enforces specific Department role(s) on sub-routes (e.g. `/heads` vs `/staffs`).
 * Must run after `requireDepartmentAccess`.
 *
 * @param {...DepartmentRoleCode[]} allowedRoles
 * @returns {(req: Request, res: Response, next: NextFunction) => void}
 */
export function requireDepartmentRole(...allowedRoles: DepartmentRoleCode[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw HttpError.unauthorized(
        "Authentication required.",
        ErrorCode.UNAUTHORIZED,
      );
    }

    const permitted = req.user.roles.some((role) =>
      (allowedRoles as readonly string[]).includes(role),
    );

    if (!permitted) {
      throw HttpError.forbidden(
        "You do not have permission to access this department resource.",
        ErrorCode.FORBIDDEN,
      );
    }

    next();
  };
}
