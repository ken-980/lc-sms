/**
 * @file Express authentication controllers for staff portals.
 *
 * This file creates one shared login/logout/session controller for each staff
 * portal (department, procurement, and store). Login credentials are validated
 * against the selected portal by the staff authentication service. Successful
 * logins replace any existing session, create a Redis-backed session, set the
 * session cookie, and write an audit entry. Logout destroys the cookie-backed
 * session, and get-session returns the currently authenticated user data.
 */
import { randomUUID, createHash } from "node:crypto";
import type { Request, Response } from "express";

import { getRequestMeta, record, recordSafe } from "../audit/audit.service";
import { AuditModule, AuditResult } from "../audit/audit.types";
import { sendNoContent, sendOk } from "../http/respond";
import {
  LIMITED_SESSION_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  createSession,
  destroySession,
  sessionCookieOptions,
} from "../services/session.store.service";
import {
  staffAuthService,
  type StaffPortal,
} from "./../services/staff.auth.service";
import { staffLoginSchema } from "./staff.auth.schema";

/**
 * Reads and validates the secret session token from the session cookie.
 *
 * @param {Request} req Express request whose cookies may contain the session token.
 * @returns {string | undefined} The session token, or undefined when the cookie
 * is missing or empty.
 */
function readSessionToken(req: Request): string | undefined {
  const value = req.cookies?.[SESSION_COOKIE_NAME];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/**
 * Creates an authentication controller bound to one staff portal.
 *
 * The portal value determines which role codes the authentication service
 * permits. It is also included in the session audit record.
 *
 * @param {StaffPortal} portal Staff portal role scope:
 * "department", "procurement", or "store".
 * @returns {{
 *   login: (req: Request, res: Response) => Promise<void>,
 *   logout: (req: Request, res: Response) => Promise<void>,
 *   getSession: (req: Request, res: Response) => Promise<void>
 * }} Portal-specific login, logout, and current-session handlers.
 */
export function createStaffAuthController(portal: StaffPortal) {
  return {
    /**
     * Authenticates staff credentials and establishes a Redis-backed session.
     *
     * Accepts a JSON request body containing `identifier` and `password`.
     * The body is validated by `staffLoginSchema`, after which the staff
     * authentication service verifies the credentials, account status, and
     * portal role access. If setup steps such as MFA verification or a password
     * change are required, the session receives a short limited lifetime.
     * Otherwise, it receives the normal full-session lifetime.
     *
     * @param {Request} req Express request containing `req.body`,
     * cookies, IP address, and user-agent metadata.
     * @param {Response} res Express response used to set the session cookie
     * and return the authenticated user and required setup steps.
     * @returns {Promise<void>} Resolves after the response is sent.
     * @throws {Error} When login validation fails, session creation fails,
     * or audit-session creation fails.
     */
    async login(req: Request, res: Response): Promise<void> {
      const input = staffLoginSchema.parse(req.body);
      const { user, requiredSteps } = await staffAuthService.login(
        req,
        input,
        portal,
      );

      const previousToken = readSessionToken(req);
      if (previousToken) await destroySession(previousToken);

      const limited = requiredSteps.length > 0;
      const ttlSeconds = limited
        ? LIMITED_SESSION_TTL_SECONDS
        : SESSION_TTL_SECONDS;

      const sessionId = randomUUID();
      const sessionRef = randomUUID();
      const now = new Date().toISOString();

      await createSession(
        sessionId,
        {
          userId: user.id,
          username: user.username,
          roles: user.roles,
          fullName: user.fullName,
          profileImageUrl: user.profileImageUrl ?? "",
          email: user.email,
          sessionRef,
          loginIpAddress: req.ip ?? null,
          userAgentHash: createHash("sha256")
            .update(req.get("user-agent") ?? "")
            .digest("hex"),
          createdAt: now,
          lastActiveAt: now,
          mfaVerified: false,
          pendingSteps: requiredSteps,
        },
        ttlSeconds,
      );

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
          newValues: {
            limited,
            pendingSteps: requiredSteps,
            ttlSeconds,
            portal,
          },
          result: AuditResult.SUCCESS,
        });
      } catch (error) {
        await destroySession(sessionId);
        throw error;
      }

      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...sessionCookieOptions(),
        maxAge: ttlSeconds * 1000,
      });

      sendOk(res, { user, requiredSteps });
    },

    /**
     * Logs out the current session.
     *
     * The session token is read from the session cookie, removed from Redis,
     * and the cookie is cleared from the browser. When Express authentication
     * middleware has populated `req.user`, the logout attempt is also recorded
     * in the audit log.
     *
     * @param {Request} req Express request containing the session cookie and,
     * when authenticated, `req.user`.
     * @param {Response} res Express response used to clear the cookie and send
     * HTTP 204.
     * @returns {Promise<void>} Resolves after the response is sent.
     */
    async logout(req: Request, res: Response): Promise<void> {
      const token = readSessionToken(req);
      if (token) await destroySession(token);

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
     * Returns the identity and remaining setup steps for the active session.
     *
     * The authentication middleware is expected to populate `req.user` from the
     * session token. Anonymous requests receive a null user and no pending
     * steps. Authenticated requests receive a safe subset of the session user
     * and the pending step list.
     *
     * @param {Request} req Express request containing optional `req.user`.
     * @param {Response} res Express response used to send `{ user, pendingSteps }`.
     * @returns {Promise<void>} Resolves after the response is sent.
     */
    async getSession(req: Request, res: Response): Promise<void> {
      if (!req.user) {
        sendOk(res, { user: null, pendingSteps: [] });
        return;
      }

      console.log(req.user);
      sendOk(res, {
        user: {
          id: req.user.id,
          username: req.user.username,
          email: req.user.email,
          fullname: req.user.fullName,
          profileImageUrl: req.user.profileImageUrl,
          roles: req.user.roles,
        },
        pendingSteps:
          (req.user as typeof req.user & { pendingSteps?: string[] })
            .pendingSteps ?? [],
      });
    },
  };
}

/** Department staff authentication controller. */
export const departmentAuthController = createStaffAuthController("department");

/** Procurement staff authentication controller. */
export const procurementAuthController =
  createStaffAuthController("procurement");

/** Store staff authentication controller. */
export const storeAuthController = createStaffAuthController("store");
