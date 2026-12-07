import { Router } from "express";
import {
  copyRequisitionHandler,
  createDraftHandler,
  discardDraftHandler,
  getRequisitionHandler,
  listRequisitionsHandler,
  submitRequisitionHandler,
  updateHeaderHandler,
  updateItemsHandler,
} from "../../requisitions/controllers/requisition.controller";
import { AuditModule, AuditAction } from "../../../shared/audit/audit.types";
import { auditContext } from "../../../shared/audit/audit.context";

const staffRoutes = Router();

/**
 * Department staff routes only
 */

/**
 * Requisitions endpoints
 */

// List & Detail
staffRoutes.get("/requisitions", listRequisitionsHandler);
staffRoutes.get("/requisitions/:id", getRequisitionHandler);

// Draft Lifecycle
staffRoutes.post(
  "/requisitions",
  auditContext({
    module: AuditModule.REQUISITION,
    action: AuditAction.CREATE,
    recordType: "Requisition",
  }),
  createDraftHandler,
);

staffRoutes.patch(
  "/requisitions/:id",
  auditContext({
    module: AuditModule.REQUISITION,
    action: AuditAction.UPDATE,
    recordType: "Requisition",
  }),
  updateHeaderHandler,
);

staffRoutes.put(
  "/requisitions/:id/items",
  auditContext({
    module: AuditModule.REQUISITION,
    action: AuditAction.UPDATE,
    recordType: "Requisition",
  }),
  updateItemsHandler,
);

staffRoutes.post(
  "/requisitions/:id/copy",
  auditContext({
    module: AuditModule.REQUISITION,
    action: AuditAction.CREATE,
    recordType: "Requisition",
  }),
  copyRequisitionHandler,
);

staffRoutes.delete(
  "/requisitions/:id",
  auditContext({
    module: AuditModule.REQUISITION,
    action: AuditAction.DELETE,
    recordType: "Requisition",
  }),
  discardDraftHandler,
);

// Staff Submission (with re-auth signature)
staffRoutes.post(
  "/requisitions/:id/submit",
  auditContext({
    module: AuditModule.REQUISITION,
    action: AuditAction.SUBMIT,
    recordType: "Requisition",
  }),
  submitRequisitionHandler,
);

export default staffRoutes;
