import type { Request, Response, NextFunction } from "express";
import { STORE_ROLE_CODES } from "../../../shared/auth/role.constants";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";

export function requireStoresSetupAccess(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    return next(
      HttpError.unauthorized(
        "Authentication required.",
        ErrorCode.UNAUTHORIZED,
      ),
    );
  }

  const hasStoreRole = req.user.roles.some((role) =>
    (STORE_ROLE_CODES as readonly string[]).includes(role),
  );

  if (!hasStoreRole) {
    return next(
      HttpError.forbidden(
        "Access denied. Stores portal role required.",
        ErrorCode.FORBIDDEN,
      ),
    );
  }

  next();
}
