/**
 * @file Routes for `/api/v1/admin/departments`.
 */
import { Router } from "express";
import { AuditAction, AuditModule } from "../../../shared/audit/audit.types";
import { auditContext } from "../../../shared/audit/audit.context";
import { authenticate } from "../../../shared/middleware/authenticate";
import {
  requireFullSession,
  requireRole,
} from "../../../shared/middleware/guard";
import { departmentController } from "./department.controller";

const ADMIN_ROLES = ["SUPER_ADMIN", "SYSTEM_ADMIN"];

const departmentAdminRouter = Router();

departmentAdminRouter.get(
  "/",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  departmentController.list,
);

departmentAdminRouter.get(
  "/:id",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  departmentController.getById,
);

departmentAdminRouter.post(
  "/",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  auditContext({
    module: AuditModule.DEPARTMENT,
    action: AuditAction.CREATE,
    recordType: "Department",
  }),
  departmentController.create,
);

departmentAdminRouter.patch(
  "/:id",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  auditContext({
    module: AuditModule.DEPARTMENT,
    action: AuditAction.UPDATE,
    recordType: "Department",
  }),
  departmentController.update,
);

export default departmentAdminRouter;
