/**
 * @file Admin authentication controller.
 *
 * Parses requests, calls the service, creates the Redis session, sets the
 * session cookie and sends standard responses. No business rules live here.
 *
 * Admin logins always produce a LIMITED session first: privileged roles must use
 * MFA, so a correct password alone never grants a full session. The limited
 * session may only reach the change-password and MFA endpoints (enforced by the
 * auth middleware), and is upgraded by creating a NEW session once the steps
 * are complete.
 */
import { randomUUID, createHash } from "node:crypto";
import type { Request, Response } from "express";

import {
  getRequestMeta,
  record,
  recordSafe,
} from "../../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { sendNoContent, sendOk } from "../../../shared/http/respond";
import {
  LIMITED_SESSION_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  createSession,
  destroySession,
  sessionCookieOptions,
} from "../../../shared/services/session.store.service"; // adjust to where your session store lives
import { adminAuthService } from "../services/admin.auth.service";
import { adminLoginSchema } from "../services/admin.auth.schema";

/**
 * Reads the session cookie value, if present.
 *
 * @param {Request} req Express request.
 * @returns {string | undefined} The raw session token, or undefined.
 */
function readSessionToken(req: Request): string | undefined {
  const value = req.cookies?.[SESSION_COOKIE_NAME];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export const adminAuthController = {
  /**
   * `POST /admin/auth/login`
   *
   * Verifies credentials, creates a Redis session and sets an httpOnly cookie.
   * Responds with `{ data: { user, requiredSteps } }`. While `requiredSteps` is
   * not empty the session is limited and the frontend must complete each step.
   *
   * @param {Request} req Express request.
   * @param {Response} res Express response.
   * @returns {Promise<void>}
   * @throws {ZodError} 400 when the body is invalid.
   * @throws {HttpError} 401 for any credential failure (generic message).
   */
  async login(req: Request, res: Response): Promise<void> {
    const input = adminLoginSchema.parse(req.body);

    // The service returns { user, requiredSteps }, not the user alone.
    const { user, requiredSteps } = await adminAuthService.login(req, input);

    // Session fixation defence: never reuse a session the browser already holds.
    const previousToken = readSessionToken(req);
    if (previousToken) await destroySession(previousToken);

    const limited = requiredSteps.length > 0;
    const ttlSeconds = limited
      ? LIMITED_SESSION_TTL_SECONDS
      : SESSION_TTL_SECONDS;

    const sessionId = randomUUID(); // SECRET: the cookie value, never logged or audited
    const sessionRef = randomUUID(); // PUBLIC: safe to put in audit rows and logs
    const now = new Date().toISOString();

    await createSession(
      sessionId,
      {
        userId: user.id,
        username: user.username,
        roles: user.roles,
        email: user.email,
        fullName: user.fullName,
        profileImageUrl: user.profileImageUrl,
        sessionRef,
        loginIpAddress: req.ip ?? null,
        userAgentHash: createHash("sha256")
          .update(req.get("user-agent") ?? "")
          .digest("hex"),
        createdAt: now,
        lastActiveAt: now,
        // Never true at login: it becomes true only after a TOTP code is verified.
        mfaVerified: false,
        pendingSteps: requiredSteps,
      },
      ttlSeconds,
    );

    // Fail closed: no session may exist without its audit record.
    try {
      await record({
        ...getRequestMeta(req),
        actorId: user.id,
        actorUsername: user.username,
        sessionId: sessionRef,
        action: "auth.session.create",
        module: AuditModule.AUTH,
        recordType: "Session",
        recordId: sessionRef,
        newValues: { limited, pendingSteps: requiredSteps, ttlSeconds },
        result: AuditResult.SUCCESS,
      });
    } catch (error) {
      await destroySession(sessionId);
      throw error;
    }

    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...sessionCookieOptions(),
      maxAge: ttlSeconds * 1000, // must match the Redis TTL
    });

    sendOk(res, { user, requiredSteps });
  },

  /**
   * `POST /admin/auth/logout`
   *
   * Destroys the Redis session (so a copied cookie stops working immediately),
   * clears the cookie and records the logout. Always succeeds, even when no
   * session exists.
   *
   * @param {Request} req Express request.
   * @param {Response} res Express response.
   * @returns {Promise<void>}
   */
  async logout(req: Request, res: Response): Promise<void> {
    const token = readSessionToken(req);
    if (token) await destroySession(token);

    // Audit only when an authenticated user was present. recordSafe never
    // throws: an audit outage must not stop someone from logging out.
    if (req.user) {
      await recordSafe({
        ...getRequestMeta(req),
        action: "auth.logout",
        module: AuditModule.AUTH,
        recordType: "Session",
        result: AuditResult.SUCCESS,
      });
    }

    res.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions());
    sendNoContent(res);
  },

  /**
   * `GET /admin/auth/session`
   *
   * Returns the current user and any outstanding steps. Responds 200 with
   * `user: null` when nobody is logged in, so the frontend can check on page
   * load without producing 401 failures (and audit rows) for every visitor.
   * Mount this route behind the session-loading middleware, not behind the
   * "require authentication" one.
   *
   * @param {Request} req Express request.
   * @param {Response} res Express response.
   * @returns {Promise<void>}
   */
  async getSession(req: Request, res: Response): Promise<void> {
    console.log("get session reached", req.user);
    if (!req.user) {
      sendOk(res, { user: null, pendingSteps: [] });
      return;
    }

    // Explicit fields only. VERIFY these names against your AuthenticatedUser type.
    sendOk(res, {
      user: {
        id: req.user.id,
        username: req.user.username,
        email: req.user.email,
        fullName: req.user.fullName,
        profileImageUrl: req.user.profileImageUrl,
        roles: req.user.roles,
      },
      pendingSteps:
        (req.user as typeof req.user & { pendingSteps?: string[] })
          .pendingSteps ?? [],
    });
  },
};
