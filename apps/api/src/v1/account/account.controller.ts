/**
 * @file Express controller for account profile, avatar, sessions, security
 * activity, MFA management, and password change endpoints.
 */
import type { Request, Response } from "express";
import { ErrorCode, HttpError } from "../../shared/errors/http.errors";
import { sendNoContent, sendOk } from "../../shared/http/respond";
import {
  SESSION_COOKIE_NAME,
  getSession,
  sessionCookieOptions,
} from "../../shared/services/session.store.service";
import {
  changePasswordSchema,
  disableMfaSchema,
  updateProfileSchema,
  verifyEnrolMfaSchema,
  verifyLoginMfaSchema,
} from "./account.schema";
import { accountService } from "./account.service";
import { signatureService } from "./signature.service";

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

const ALLOWED_AVATAR_CONTENT_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

function readStrictRawImageBody(req: Request): Buffer {
  const rawContentType = req.header("content-type");
  const mediaType = rawContentType?.split(";")[0]?.trim().toLowerCase();

  if (!mediaType || !ALLOWED_AVATAR_CONTENT_TYPES.has(mediaType)) {
    throw new HttpError(
      415,
      "Unsupported Media Type. Send raw image bytes with Content-Type image/png, image/jpeg, or image/webp.",
      { code: ErrorCode.UNSUPPORTED_MEDIA_TYPE },
    );
  }

  if (!Buffer.isBuffer(req.body) || req.body.byteLength === 0) {
    throw HttpError.badRequest(
      "Avatar request body is empty. Send the raw image file bytes.",
    );
  }

  return req.body;
}

function readStrictRawSignatureBody(req: Request): Buffer {
  const rawContentType = req.header("content-type");
  const mediaType = rawContentType?.split(";")[0]?.trim().toLowerCase();

  if (!mediaType || (mediaType !== "image/png" && mediaType !== "image/jpeg")) {
    throw new HttpError(
      415,
      "Unsupported Media Type. Send raw image bytes with Content-Type image/png or image/jpeg.",
      { code: ErrorCode.UNSUPPORTED_MEDIA_TYPE },
    );
  }

  if (!Buffer.isBuffer(req.body) || req.body.byteLength === 0) {
    throw HttpError.badRequest(
      "Signature request body is empty. Send the raw image file bytes.",
    );
  }

  return req.body;
}

function readRawBinaryBody(req: Request): Buffer {
  if (Buffer.isBuffer(req.body)) return req.body;
  if (
    typeof req.body === "object" &&
    req.body !== null &&
    "imageBase64" in req.body &&
    typeof (req.body as { imageBase64?: unknown }).imageBase64 === "string"
  ) {
    const raw = (req.body as { imageBase64: string }).imageBase64.replace(
      /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
      "",
    );
    return Buffer.from(raw, "base64");
  }
  throw HttpError.badRequest(
    "Send raw image bytes (image/png, image/jpeg, image/webp) or { imageBase64 }.",
  );
}

export const accountController = {
  async getMe(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const data = await accountService.getMe(ctx.userId, ctx.session);
    sendOk(res, data);
  },

  async updateProfile(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const input = updateProfileSchema.parse(req.body);
    const data = await accountService.updateProfile({
      req,
      userId: ctx.userId,
      session: ctx.session,
      input,
    });
    sendOk(res, data);
  },

  async uploadAvatar(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const fileBuffer = readStrictRawImageBody(req);
    const data = await accountService.uploadAvatar({
      req,
      userId: ctx.userId,
      session: ctx.session,
      fileBuffer,
    });
    sendOk(res, data);
  },

  async getAvatar(req: Request, res: Response): Promise<void> {
    await requireSessionContext(req);
    const targetUserId = String(req.params.userId ?? "");
    if (!targetUserId) {
      throw HttpError.badRequest("User ID is required.");
    }
    const result = await accountService.getAvatar(targetUserId);
    res.setHeader("X-Content-Type-Options", "nosniff");
    if ("redirectUrl" in result && result.redirectUrl) {
      res.redirect(302, result.redirectUrl);
      return;
    }
    res.setHeader("Content-Type", result.mimeType!);
    res.setHeader("Cache-Control", "private, max-age=300");
    res.status(200).send(result.buffer);
  },

  async getSignature(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const data = await signatureService.getCurrentSignatureSummary(ctx.userId);
    sendOk(res, data);
  },

  async getSignatureImage(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const result = await signatureService.getOwnSignatureImage(ctx.userId);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", result.mimeType);
    res.setHeader("Cache-Control", "private, no-store");
    res.status(200).send(result.buffer);
  },

  async previewSignature(req: Request, res: Response): Promise<void> {
    await requireSessionContext(req);
    const fileBuffer = readStrictRawSignatureBody(req);
    const data = await signatureService.previewSignature(fileBuffer);
    sendOk(res, data);
  },

  async saveSignature(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const fileBuffer = readStrictRawSignatureBody(req);
    const data = await signatureService.saveSignature({
      req,
      userId: ctx.userId,
      session: ctx.session,
      rawBuffer: fileBuffer,
    });
    sendOk(res, data);
  },

  async deleteSignature(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    await signatureService.removeSignature({
      req,
      userId: ctx.userId,
      session: ctx.session,
    });
    sendNoContent(res);
  },

  async getDocumentSignatureImage(
    req: Request,
    res: Response,
  ): Promise<void> {
    const ctx = await requireSessionContext(req);
    const signatureId = String(req.params.id ?? "");
    if (!signatureId) {
      throw HttpError.badRequest("Signature ID is required.");
    }
    const result = await signatureService.getDocumentSignatureImage(
      signatureId,
      ctx.userId,
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", result.mimeType);
    res.setHeader("Cache-Control", "private, max-age=300");
    res.status(200).send(result.buffer);
  },

  async getSessions(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const sessions = await accountService.getSessions(
      ctx.userId,
      ctx.session.sessionRef,
    );
    sendOk(res, { sessions });
  },

  async revokeSession(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const targetSessionRef = String(req.params.sessionRef ?? "");
    if (!targetSessionRef) {
      throw HttpError.badRequest("Session reference is required.");
    }
    await accountService.revokeSession({
      req,
      userId: ctx.userId,
      session: ctx.session,
      targetSessionRef,
    });
    sendNoContent(res);
  },

  async revokeOtherSessions(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const data = await accountService.revokeOtherSessions({
      req,
      userId: ctx.userId,
      session: ctx.session,
    });
    sendOk(res, data);
  },

  async getSecurityActivity(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const activity = await accountService.getSecurityActivity(ctx.userId);
    sendOk(res, { activity });
  },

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

  async startMfaReenrolment(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    res.setHeader("Cache-Control", "no-store");
    const result = await accountService.startMfaReenrolment({
      req,
      userId: ctx.userId,
      session: ctx.session,
    });
    sendOk(res, result);
  },

  async regenerateRecoveryCodes(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const result = await accountService.regenerateRecoveryCodes({
      req,
      userId: ctx.userId,
      sessionToken: ctx.sessionToken,
      session: ctx.session,
    });
    writeRotatedCookie(res, result.newSessionToken, result.ttlSeconds);
    res.setHeader("Cache-Control", "no-store");
    sendOk(res, { recoveryCodes: result.recoveryCodes });
  },

  async disableMfa(req: Request, res: Response): Promise<void> {
    const ctx = await requireSessionContext(req);
    const input = disableMfaSchema.parse(req.body ?? {});
    const result = await accountService.disableMfa({
      req,
      userId: ctx.userId,
      sessionToken: ctx.sessionToken,
      session: ctx.session,
      input,
    });
    writeRotatedCookie(res, result.newSessionToken, result.ttlSeconds);
    sendOk(res, { mfaEnabled: result.mfaEnabled });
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
