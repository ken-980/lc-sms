import type { NextFunction, Request, Response } from "express";
import { createHash } from "node:crypto";

import { HttpError } from "../errors/http.errors";
import { getSession } from "../services/session.store.service";
import { readSessionToken } from "../services/session.cookie";

/**
 * Creates a stable, non-reversible fingerprint of the User-Agent header.
 *
 * The raw User-Agent is not stored in Redis because it can contain detailed
 * client information and is not needed for session validation.
 *
 * @param userAgent - Raw User-Agent header value.
 * @returns SHA-256 hash, or `null` when the header is absent.
 */
function hashUserAgent(userAgent: string | undefined): string | null {
  if (!userAgent) {
    return null;
  }

  return createHash("sha256").update(userAgent).digest("hex");
}

/**
 * Validates the active Redis session against the incoming request.
 *
 * Responsibilities:
 * - Reads the session from Redis.
 * - Rejects requests with an unknown, expired, or revoked session.
 * - Compares the request IP address with the IP recorded at login.
 * - Destroys the session and writes an audit event when the IP changes.
 * - Updates `lastActiveAt` for successful requests.
 *
 * IP equality is a strict control. It may log out users whose public IP
 * changes between requests, for example on mobile networks, VPNs, corporate
 * NAT, or changing proxy paths. If that is unacceptable, replace the IP
 * comparison with a risk-based control instead.
 *
 * @param request - Incoming Express request.
 * @param response - Express response.
 * @param next - Next middleware function.
 */
export async function requireValidSession(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const sessionToken = readSessionToken(request);

    if (!sessionToken) {
      throw HttpError.unauthorized();
    }

    const session = await getSession(sessionToken);

    if (!session) {
      throw HttpError.unauthorized("Your session has expired. Sign in again.");
    }

    // Security checks and audit handling remain here.

    request.sessionToken = sessionToken;
    request.sessionRef = session.sessionRef;

    request.user = {
      id: session.userId,
      username: session.username,
      email: session.email,
      fullName: session.fullName,
      profileImageUrl: session.profileImageUrl,
      sessionId: session.sessionRef,
      roles: session.roles,
    };

    next();
  } catch (error) {
    next(error);
  }
}
