/**
 * @file Routes for `/api/v1/admin/users`.
 */
import { Router } from "express";
import { auditContext } from "../../../shared/audit/audit.context";
import { AuditAction, AuditModule } from "../../../shared/audit/audit.types";
import { authenticate } from "../../../shared/middleware/authenticate";
import {
  requireFullSession,
  requireRole,
} from "../../../shared/middleware/guard";
import { requireRecentReauth } from "../../../shared/middleware/reauth.guard";
import { adminUsersController } from "./admin.users.controller";

const ADMIN_ROLES = ["SUPER_ADMIN", "SYSTEM_ADMIN"];

const adminUsersRouter = Router();

adminUsersRouter.get(
  "/",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  adminUsersController.list,
);

adminUsersRouter.get(
  "/:id",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  adminUsersController.getById,
);

adminUsersRouter.post(
  "/",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  auditContext({
    module: AuditModule.USERS,
    action: AuditAction.CREATE,
    recordType: "User",
  }),
  adminUsersController.create,
);

adminUsersRouter.patch(
  "/:id",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  auditContext({
    module: AuditModule.USERS,
    action: AuditAction.UPDATE,
    recordType: "User",
  }),
  adminUsersController.update,
);

adminUsersRouter.put(
  "/:id/roles",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  requireRecentReauth,
  auditContext({
    module: AuditModule.ROLES,
    action: AuditAction.ROLE_ASSIGN,
    recordType: "User",
  }),
  adminUsersController.assignRoles,
);

adminUsersRouter.patch(
  "/:id/status",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  requireRecentReauth,
  auditContext({
    module: AuditModule.USERS,
    action: AuditAction.UPDATE,
    recordType: "User",
  }),
  adminUsersController.setStatus,
);

adminUsersRouter.post(
  "/:id/password-reset",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  requireRecentReauth,
  auditContext({
    module: AuditModule.USERS,
    action: AuditAction.PASSWORD_RESET,
    recordType: "User",
  }),
  adminUsersController.resetPassword,
);

adminUsersRouter.post(
  "/:id/unlock",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  auditContext({
    module: AuditModule.USERS,
    action: "admin.user.unlock",
    recordType: "User",
  }),
  adminUsersController.unlock,
);

adminUsersRouter.post(
  "/:id/mfa-reset",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  requireRecentReauth,
  auditContext({
    module: AuditModule.USERS,
    action: "admin.user.mfa.reset",
    recordType: "User",
  }),
  adminUsersController.resetMfa,
);

adminUsersRouter.post(
  "/:id/sessions/revoke",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  auditContext({
    module: AuditModule.USERS,
    action: "admin.user.sessions.revoke",
    recordType: "User",
  }),
  adminUsersController.revokeSessions,
);

export default adminUsersRouter;
