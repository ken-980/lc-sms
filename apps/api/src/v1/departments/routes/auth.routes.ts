/**
 * @file Department portal authentication and first-login account setup routes.
 */
import { Router } from "express";
import { departmentAuthController } from "../../../shared/auth/staff.auth.controller";
import { authenticate } from "../../../shared/middleware/authenticate";
import { allowPendingStep } from "../../../shared/middleware/guard";
import { requireDepartmentSetupAccess } from "../middleware/department.guards";
import { accountController } from "../../account/account.controller";

const departmentAuthRoute = Router();

departmentAuthRoute.post("/login", departmentAuthController.login);
departmentAuthRoute.post("/logout", departmentAuthController.logout);
departmentAuthRoute.get("/session", departmentAuthController.getSession);

// First-login setup endpoints
departmentAuthRoute.post(
  "/setup/verify-mfa",
  authenticate,
  requireDepartmentSetupAccess,
  allowPendingStep("VERIFY_MFA"),
  accountController.verifyLoginMfa,
);

departmentAuthRoute.post(
  "/setup/change-password",
  authenticate,
  requireDepartmentSetupAccess,
  allowPendingStep("CHANGE_PASSWORD"),
  accountController.changePassword,
);

departmentAuthRoute.post(
  "/setup/mfa/enrol/start",
  authenticate,
  requireDepartmentSetupAccess,
  allowPendingStep("ENROL_MFA"),
  accountController.startMfaEnrolment,
);

departmentAuthRoute.post(
  "/setup/mfa/enrol/verify",
  authenticate,
  requireDepartmentSetupAccess,
  allowPendingStep("ENROL_MFA"),
  accountController.verifyMfaEnrolment,
);

export default departmentAuthRoute;
