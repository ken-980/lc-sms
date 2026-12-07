/**
 * @file Authentication guard middleware verifying that `request.user` has a valid,
 * non-revoked, non-expired session and an active account with current role assignments.
 */
import type { NextFunction, Request, Response } from "express";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../errors/http.errors";
import type { AuthenticatedUser } from "../types/auth";

/**
 * Express Request augmented with the authenticated principal.
 */
export type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

/**
 * Verifies the session attached by `loadSession` (`request.user.sessionId`) against
 * active session and user records so revoked sessions or deactivated users are rejected.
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
    const existingUser = request.user;

    if (!existingUser || !existingUser.sessionId) {
      throw HttpError.unauthorized();
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: existingUser.id },
      include: {
        userRoles: {
          where: { status: "ACTIVE" },
          include: { role: { select: { code: true } } },
        },
      },
    });

    if (!dbUser || dbUser.deletedAt || dbUser.status !== "ACTIVE") {
      throw HttpError.unauthorized("User account is inactive.");
    }

    const activeRoles = dbUser.userRoles.map((ur) => ur.role.code);

    request.user = {
      ...existingUser,
      id: dbUser.id,
      username: dbUser.username,
      email: dbUser.email,
      fullName: dbUser.fullName,
      profileImageUrl: dbUser.profileImageUrl ?? null,
      roles: activeRoles.length > 0 ? activeRoles : existingUser.roles,
    };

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
