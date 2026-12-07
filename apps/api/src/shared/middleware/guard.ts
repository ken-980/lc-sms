// shared/middleware/guards.ts
import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../errors/http.errors";

/**
 * Rejects requests with no authenticated user, and requests whose session is
 * still limited (setup steps pending). Run after `authenticate`.
 */
export function requireFullSession(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    return next(HttpError.unauthorized());
  }

  if (req.pendingSteps && req.pendingSteps.length > 0) {
    return next(
      HttpError.forbidden("Complete account setup before continuing."),
    );
  }

  next();
}

/**
 * Allows the request only if the user holds at least one of the given role codes.
 * Run after `authenticate`, which refreshes `req.user.roles` from the database.
 */
export function requireRole(...allowedRoles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(HttpError.unauthorized());
    }

    const hasRole = req.user.roles.some((role) => allowedRoles.includes(role));
    if (!hasRole) {
      return next(
        HttpError.forbidden("You do not have access to this resource."),
      );
    }

    next();
  };
}
