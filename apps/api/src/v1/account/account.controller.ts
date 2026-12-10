/**
 * @file Express controller for account MFA and password change endpoints.
 */
import type { Request, Response } from "express";
import { HttpError } from "../../shared/errors/http.errors";
import { sendOk } from "../../shared/http/respond";
import {
  SESSION_COOKIE_NAME,
  getSession,
  sessionCookieOptions,
} from "../../shared/services/session.store.service";
import {
  changePasswordSchema,
  verifyEnrolMfaSchema,
  verifyLoginMfaSchema,
} from "./account.schema";
import { accountService } from "./account.service";

async function requireSessionContext(req: Request) {
  if (!req.user || !req.sessionToken) {
    throw HttpError.unauthorized();
  }
  const session = await getSession(req.sessionToken);
  if (!session) {
    throw HttpError.unauthorized("Session expired or invalid.");
  }
  return { userId: req.user.id, sessionToken: req.sessionToken, session };
}

function writeRotatedCookie(
  res: Response,
  newSessionToken: string,
  ttlSeconds: number,
) {
  res.cookie(SESSION_COOKIE_NAME, newSessionToken, {
    ...sessionCookieOptions(),
    maxAge: ttlSeconds * 1000,
  });
}

export const accountController = {
  async verifyLoginMfa(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const input = verifyLoginMfaSchema.parse(req.body);
    const result = await accountService.verifyLoginMfa({
      req,
      userId: ctx.userId,
      sessionToken: ctx.sessionToken,
      session: ctx.session,
      input,
    });
    writeRotatedCookie(res, result.newSessionToken, result.ttlSeconds);
    sendOk(res, {
      pendingSteps: result.pendingSteps,
      ...("remainingRecoveryCodes" in result
        ? { remainingRecoveryCodes: result.remainingRecoveryCodes }
        : {}),
      ...("warning" in result ? { warning: result.warning } : {}),
    });
  },

  async startMfaEnrolment(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    res.setHeader("Cache-Control", "no-store");
    const result = await accountService.startMfaEnrolment({
      req,
      userId: ctx.userId,
      session: ctx.session,
    });
    sendOk(res, result);
  },

  async verifyMfaEnrolment(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const input = verifyEnrolMfaSchema.parse(req.body);
    const result = await accountService.verifyMfaEnrolment({
      req,
      userId: ctx.userId,
      sessionToken: ctx.sessionToken,
      session: ctx.session,
      input,
    });
    writeRotatedCookie(res, result.newSessionToken, result.ttlSeconds);
    res.setHeader("Cache-Control", "no-store");
    sendOk(res, {
      pendingSteps: result.pendingSteps,
      recoveryCodes: result.recoveryCodes,
    });
  },

  async changePassword(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const input = changePasswordSchema.parse(req.body);
    const result = await accountService.changePassword({
      req,
      userId: ctx.userId,
      sessionToken: ctx.sessionToken,
      session: ctx.session,
      input,
    });
    writeRotatedCookie(res, result.newSessionToken, result.ttlSeconds);
    sendOk(res, {
      pendingSteps: result.pendingSteps,
      passwordChangedAt: result.passwordChangedAt,
      recoveryCodesRemaining: result.recoveryCodesRemaining,
    });
  },
};
