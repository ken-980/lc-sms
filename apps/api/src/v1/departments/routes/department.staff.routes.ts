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
import { authenticate } from "../../../shared/middleware/authenticate";
import {
  requireFullSession,
  requireRole,
} from "../../../shared/middleware/guard";
import { searchActiveItems } from "../../stores/services/item.ledger.service";
import { sendOk } from "../../../shared/http/respond";

const staffRoutes = Router();

staffRoutes.use(
  authenticate,
  requireFullSession,
  requireRole("DEPARTMENT_STAFF", "DEPARTMENT_HEAD"),
);

/**
 * Department staff routes only
 */

/**
 * Requisitions endpoints
 */

staffRoutes.get("/items/search", async (req, res, next) => {
  try {
    const query = typeof req.query.q === "string" ? req.query.q : undefined;
    const items = await searchActiveItems(query);
    sendOk(res, items);
  } catch (error) {
    next(error);
  }
});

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
