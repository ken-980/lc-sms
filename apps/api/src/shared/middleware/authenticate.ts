/**
 * @file Session loader middleware that hydrates `req.user` and session metadata
 * from the Redis session store without rejecting unauthenticated requests.
 */
import type { NextFunction, Request, Response } from "express";

import { getSession as getStoredSession } from "../services/session.store.service";
import { readSessionToken } from "../services/session.cookie";
import { HttpError } from "../errors/http.errors";
import type { AuthenticatedUser } from "../types/auth";

/**
 * Populates `req.user`, `req.sessionToken`, `req.sessionRef`, and `req.pendingSteps`
 * from the session cookie when it maps to a live session.
 *
 * Never rejects the request. Unauthenticated requests continue with no user,
 * and guards such as `requireFullSession` decide whether that is allowed.
 * Limited (setup-only) sessions are loaded too, with their pending steps.
 *
 * @param {Request} req Incoming Express request.
 * @param {Response} _res Express response.
 * @param {NextFunction} next Next middleware function.
 * @returns {Promise<void>}
 */
export async function loadSession(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = readSessionToken(req);

    if (!token) {
      return next();
    }

    const session = await getStoredSession(token);

    if (!session) {
      return next();
    }

    req.sessionToken = token;
    req.sessionRef = session.sessionRef;
    req.pendingSteps = session.pendingSteps;

    req.user = {
      id: session.userId,
      username: session.username,
      email: session.email,
      fullName: session.fullName,
      profileImageUrl: session.profileImageUrl,
      sessionId: session.sessionRef,
      roles: session.roles,
      pendingSteps: session.pendingSteps,
    };

    next();
  } catch (error) {
    next(error);
  }
}

export const authenticate = loadSession;

export function requireUser(req: Request): AuthenticatedUser {
  if (!req.user) {
    throw HttpError.unauthorized();
  }

  return req.user;
}
