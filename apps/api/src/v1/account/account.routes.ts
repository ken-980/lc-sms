/**
 * @file Routes for `/api/v1/account` (Slices 1 & 2).
 */
import express, { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { HttpError } from "../../shared/errors/http.errors";
import { authenticate } from "../../shared/middleware/authenticate";
import {
  allowPendingStep,
  requireFullSession,
} from "../../shared/middleware/guard";
import { requireRecentReauth } from "../../shared/middleware/reauth.guard";
import { accountController } from "./account.controller";

const passwordChangeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (_req, _res, next) => next(HttpError.tooManyRequests()),
});

const accountRouter = Router();

// First-login / setup step routes (limited session allowed in step order)
accountRouter.post(
  "/mfa/verify-login",
  authenticate,
  allowPendingStep("VERIFY_MFA"),
  accountController.verifyLoginMfa,
);

accountRouter.post(
  "/mfa/enrol/start",
  authenticate,
  allowPendingStep("ENROL_MFA"),
  accountController.startMfaEnrolment,
);

accountRouter.post(
  "/mfa/enrol/verify",
  authenticate,
  allowPendingStep("ENROL_MFA"),
  accountController.verifyMfaEnrolment,
);

accountRouter.post(
  "/password/change",
  authenticate,
  allowPendingStep("CHANGE_PASSWORD"),
  passwordChangeLimiter,
  accountController.changePassword,
);

// Full-session account routes
accountRouter.get(
  "/me",
  authenticate,
  requireFullSession,
  accountController.getMe,
);

accountRouter.patch(
  "/profile",
  authenticate,
  requireFullSession,
  requireRecentReauth,
  accountController.updateProfile,
);

// /api/v1/account
accountRouter.post(
  "/avatar",
  authenticate,
  requireFullSession,
  express.raw({
    type: ["image/png", "image/jpeg", "image/webp"],
    limit: "2mb",
  }),
  accountController.uploadAvatar,
);

accountRouter.get(
  "/avatar/:userId",
  authenticate,
  requireFullSession,
  accountController.getAvatar,
);

accountRouter.get(
  "/signature",
  authenticate,
  requireFullSession,
  accountController.getSignature,
);

accountRouter.get(
  "/signature/image",
  authenticate,
  requireFullSession,
  accountController.getSignatureImage,
);

accountRouter.post(
  "/signature/preview",
  authenticate,
  requireFullSession,
  express.raw({
    type: ["image/png", "image/jpeg"],
    limit: "5mb",
  }),
  accountController.previewSignature,
);

accountRouter.post(
  "/signature",
  authenticate,
  requireFullSession,
  requireRecentReauth,
  express.raw({
    type: ["image/png", "image/jpeg"],
    limit: "5mb",
  }),
  accountController.saveSignature,
);

accountRouter.delete(
  "/signature",
  authenticate,
  requireFullSession,
  requireRecentReauth,
  accountController.deleteSignature,
);

accountRouter.get(
  "/signatures/:id/image",
  authenticate,
  requireFullSession,
  accountController.getDocumentSignatureImage,
);

accountRouter.get(
  "/sessions",
  authenticate,
  requireFullSession,
  accountController.getSessions,
);

accountRouter.delete(
  "/sessions/:sessionRef",
  authenticate,
  requireFullSession,
  accountController.revokeSession,
);

accountRouter.delete(
  "/sessions",
  authenticate,
  requireFullSession,
  accountController.revokeOtherSessions,
);

accountRouter.get(
  "/security-activity",
  authenticate,
  requireFullSession,
  accountController.getSecurityActivity,
);

accountRouter.post(
  "/mfa/reenrol/start",
  authenticate,
  requireFullSession,
  requireRecentReauth,
  accountController.startMfaReenrolment,
);

accountRouter.post(
  "/mfa/recovery-codes/regenerate",
  authenticate,
  requireFullSession,
  requireRecentReauth,
  accountController.regenerateRecoveryCodes,
);

accountRouter.post(
  "/mfa/disable",
  authenticate,
  requireFullSession,
  requireRecentReauth,
  accountController.disableMfa,
);

export default accountRouter;
