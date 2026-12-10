/**
 * @file Routes for `/api/v1/account` (Slice 1: MFA login/enrol & password change).
 */
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../../shared/middleware/authenticate";
import { allowPendingStep } from "../../shared/middleware/guard";
import { HttpError } from "../../shared/errors/http.errors";
import { accountController } from "./account.controller";

const passwordChangeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (_req, _res, next) => next(HttpError.tooManyRequests()),
});

const accountRouter = Router();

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

export default accountRouter;
