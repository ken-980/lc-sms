/**
 * @file Stores portal authentication and first-login account setup routes.
 */
import { Router } from "express";
import { storeAuthController } from "../../../shared/auth/staff.auth.controller";
import { authenticate } from "../../../shared/middleware/authenticate";
import { allowPendingStep } from "../../../shared/middleware/guard";
import { requireStoresSetupAccess } from "../middleware/stores.guards";
import { accountController } from "../../account/account.controller";

const storesAuthRoute = Router();

storesAuthRoute.post("/login", storeAuthController.login);
storesAuthRoute.post("/logout", storeAuthController.logout);
storesAuthRoute.get("/session", storeAuthController.getSession);

// First-login setup endpoints
storesAuthRoute.post(
  "/setup/verify-mfa",
  authenticate,
  requireStoresSetupAccess,
  allowPendingStep("VERIFY_MFA"),
  accountController.verifyLoginMfa,
);

storesAuthRoute.post(
  "/setup/change-password",
  authenticate,
  requireStoresSetupAccess,
  allowPendingStep("CHANGE_PASSWORD"),
  accountController.changePassword,
);

storesAuthRoute.post(
  "/setup/mfa/enrol/start",
  authenticate,
  requireStoresSetupAccess,
  allowPendingStep("ENROL_MFA"),
  accountController.startMfaEnrolment,
);

storesAuthRoute.post(
  "/setup/mfa/enrol/verify",
  authenticate,
  requireStoresSetupAccess,
  allowPendingStep("ENROL_MFA"),
  accountController.verifyMfaEnrolment,
);

export default storesAuthRoute;
