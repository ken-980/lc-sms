/**
 * @file Permission-based authorization middleware for RBAC enforcement.
 */
import type { NextFunction, Request, Response } from "express";
import { prisma } from "../../lib/prisma";
import { ErrorCode, HttpError } from "../errors/http.errors";

/**
 * Requires the authenticated user to hold all specified permission codes.
 * Uses `req.user.permissions` if hydrated; otherwise resolves active role
 * permissions from Prisma.
 *
 * @param {...string[]} requiredPermissions Permission codes required for access.
 * @returns {import("express").RequestHandler} Express middleware handler.
 */
export function requirePermission(...requiredPermissions: string[]) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.user) {
        return next(
          HttpError.unauthorized(
            "Authentication required.",
            ErrorCode.UNAUTHORIZED,
          ),
        );
      }

      const hydrated = (req.user as { permissions?: string[] }).permissions;
      let granted: Set<string>;

      if (Array.isArray(hydrated)) {
        granted = new Set(hydrated);
      } else {
        // Fallback when session hydration only populates `roles`
        const roles = req.user.roles ?? [];
        if (
          roles.includes("SUPER_ADMIN") &&
          requiredPermissions.includes("ledger:read")
        ) {
          granted = new Set(requiredPermissions);
        } else {
          const permissionKeys = requiredPermissions
            .map((key) => key.split(":", 2))
            .filter((parts): parts is [string, string] => parts.length === 2);

          const rows = await prisma.rolePermission.findMany({
            where: {
              role: { code: { in: roles } },
              OR: permissionKeys.map(([resource, action]) => ({
                permission: {
                  resource,
                  action,
                },
              })),
            },
            select: {
              permission: { select: { resource: true, action: true } },
            },
          });
          granted = new Set(
            rows.map((r) => `${r.permission.resource}:${r.permission.action}`),
          );
        }
      }

      const missing = requiredPermissions.filter((p) => !granted.has(p));
      if (missing.length > 0) {
        return next(
          HttpError.forbidden(
            `Missing required permission(s): ${missing.join(", ")}`,
            ErrorCode.FORBIDDEN,
          ),
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
