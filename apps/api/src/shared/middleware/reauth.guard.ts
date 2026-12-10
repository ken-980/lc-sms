/**
 * @file Middleware enforcing recent re-authentication (`lastReauthAt` within
 * `REAUTH_WINDOW_MINUTES`, default 5 minutes) for sensitive operations.
 */
import type { NextFunction, Request, Response } from "express";
import { ErrorCode, HttpError } from "../errors/http.errors";
import { getSession } from "../services/session.store.service";

const DEFAULT_REAUTH_WINDOW_MINUTES = 5;

/**
 * Parses `REAUTH_WINDOW_MINUTES` from environment (default: 5).
 *
 * @returns {number} Window length in minutes.
 */
export function getReauthWindowMinutes(): number {
  const raw = process.env.REAUTH_WINDOW_MINUTES?.trim();
  if (!raw) return DEFAULT_REAUTH_WINDOW_MINUTES;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : DEFAULT_REAUTH_WINDOW_MINUTES;
}

/**
 * Checks whether `SKIP_SIGNING_REAUTH=true` is enabled.
 * Refuses to allow it in production; logs a warning whenever active.
 *
 * @returns {boolean} True when explicitly bypassed in non-production.
 * @throws {Error} When `SKIP_SIGNING_REAUTH=true` in production.
 */
export function isReauthBypassed(): boolean {
  const flag = process.env.SKIP_SIGNING_REAUTH?.trim().toLowerCase() === "true";
  if (!flag) return false;

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "FATAL: SKIP_SIGNING_REAUTH=true is forbidden in production.",
    );
  }

  console.warn(
    "[security] SKIP_SIGNING_REAUTH=true is active in non-production; recent re-auth checks are bypassed.",
  );
  return true;
}

/**
 * Calls {@link isReauthBypassed} at server startup so misconfigured production
 * environments fail fast before listening.
 *
 * @returns {void}
 */
export function assertReauthConfigAtStartup(): void {
  isReauthBypassed();
}

/**
 * Requires a full session whose `lastReauthAt` is within `REAUTH_WINDOW_MINUTES`.
 * Run after `authenticate` and `requireFullSession`.
 *
 * @param {Request} req
 * @param {Response} _res
 * @param {NextFunction} next
 * @returns {Promise<void>}
 */
export async function requireRecentReauth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (isReauthBypassed()) {
      return next();
    }

    if (!req.user || !req.sessionToken) {
      return next(HttpError.unauthorized());
    }

    const session = await getSession(req.sessionToken);
    if (!session) {
      return next(HttpError.unauthorized("Session expired or invalid."));
    }

    if (!session.lastReauthAt) {
      return next(
        HttpError.unauthorized(
          "Recent re-authentication is required for this action.",
          ErrorCode.REAUTH_REQUIRED,
        ),
      );
    }

    const reauthMs = Date.parse(session.lastReauthAt);
    const windowMs = getReauthWindowMinutes() * 60 * 1000;
    if (Number.isNaN(reauthMs) || Date.now() - reauthMs > windowMs) {
      return next(
        HttpError.unauthorized(
          "Your re-authentication has expired. Please re-authenticate.",
          ErrorCode.REAUTH_REQUIRED,
        ),
      );
    }

    next();
  } catch (error) {
    next(error);
  }
}
