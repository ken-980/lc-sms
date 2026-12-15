/**
 * @file Routes for `/api/v1/admin/departments`.
 */
import { Router } from "express";
import { auditContext } from "../../../shared/audit/audit.context";
import { AuditAction, AuditModule } from "../../../shared/audit/audit.types";
import { authenticate } from "../../../shared/middleware/authenticate";
import {
  requireFullSession,
  requireRole,
} from "../../../shared/middleware/guard";
import { departmentController } from "./department.controller";

/** Roles permitted to manage department records. */
const ADMIN_ROLES = ["SUPER_ADMIN", "SYSTEM_ADMIN"];

/** Router for authenticated department-administration endpoints. */
const departmentAdminRouter = Router();

/**
 * Lists departments for the administration interface.
 * Requires a full session and a SUPER_ADMIN or SYSTEM_ADMIN role.
 */
departmentAdminRouter.get(
  "/",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  departmentController.list,
);

/**
 * Lists stations available for department assignment.
 * Registered before `/:id` so the literal `stations` path is not treated as an ID.
 * Requires a full session and an administrator role.
 */
departmentAdminRouter.get(
  "/stations",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  departmentController.listStations,
);

/**
 * Creates a department and records the action in the audit context.
 * Requires a full session and an administrator role.
 */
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

/**
 * Retrieves one department by ID.
 * Requires a full session and an administrator role.
 */
departmentAdminRouter.get(
  "/:id",
  authenticate,
  requireFullSession,
  requireRole(...ADMIN_ROLES),
  departmentController.getById,
);

/**
 * Updates a department by ID and records the action in the audit context.
 * Requires a full session and an administrator role.
 */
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
