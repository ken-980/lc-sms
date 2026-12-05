import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../errors/http.errors";
import type { AuthenticatedUser } from "../types/auth";

/**
 * Express Request augmented with the authenticated principal.
 */
export type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

/**
 * Populates `request.user` from a verified session.
 *
 * Replace the mock implementation with session-cookie verification,
 * JWT verification, or your session store. The middleware must validate:
 * - The session exists and has not expired.
 * - The session has not been revoked.
 * - The user still exists and is active.
 * - Role assignments have not changed since the session was issued.
 *
 * @param request - Incoming Express request.
 * @param _response - Express response.
 * @param next - Next middleware function.
 */
export async function authenticate(
  request: Request,
  _response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const sessionId = request.cookies?.sessionId;

    if (!sessionId) {
      throw HttpError.unauthorized();
    }

    // Temporary mock. Replace with a real session lookup.
    const authenticatedUser: AuthenticatedUser = {
      id: "seed-user-id",
      username: "super.admin",
      fullName: "Super Admin",
      email: "super.admin@example.com",
      profileImageUrl: null,
      sessionId,
      roles: ["SUPER_ADMIN"],
    };

    request.user = authenticatedUser;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Ensures that an authenticated principal exists on the request.
 *
 * Use this after `authenticate` in routes that require a signed-in user.
 *
 * @param request - Incoming Express request.
 * @returns The authenticated user.
 * @throws {HttpError} When no authenticated user is present.
 */
export function requireUser(request: Request): AuthenticatedUser {
  if (!request.user) {
    throw HttpError.unauthorized();
  }

  return request.user;
}
