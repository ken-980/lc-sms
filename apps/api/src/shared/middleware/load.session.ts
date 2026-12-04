import type { NextFunction, Request, Response } from "express";

import { getSession as getStoredSession } from "../services/session.store.service";
import { readSessionToken } from "../services/session.cookie";

/**
 * Populates `req.user` from the session cookie when it maps to a live session.
 *
 * Never rejects the request. Unauthenticated requests continue with no user,
 * and guards such as `requireFullSession` decide whether that is allowed.
 * Limited (setup-only) sessions are loaded too, with their pending steps.
 */
export async function loadSession(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    console.log("[loadSession]", {
      path: req.path,
      cookieNames: Object.keys(req.cookies ?? {}),
    });

    const token = readSessionToken(req);

    if (!token) {
      return next();
    }

    const session = await getStoredSession(token);

    if (!session) {
      console.warn("[loadSession] ignored", {
        reason: "SESSION_NOT_FOUND",
      });

      return next();
    }

    req.user = {
      id: session.userId,
      username: session.username,
      email: session.email,
      fullName: session.fullName,
      profileImageUrl: session.profileImageUrl,
      sessionId: session.sessionRef,
      roles: session.roles,
    };

    req.pendingSteps = session.pendingSteps;

    next();
  } catch (error) {
    next(error);
  }
}
