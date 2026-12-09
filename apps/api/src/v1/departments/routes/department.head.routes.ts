import { Router } from "express";
import {
  approveRequisitionHandler,
  listRequisitionsHandler,
  postToStoreHandler,
  recallRequisitionHandler,
  rejectRequisitionHandler,
  returnRequisitionHandler,
} from "../../requisitions/controllers/requisition.controller";
import { AuditModule, AuditAction } from "../../../shared/audit/audit.types";
import { auditContext } from "../../../shared/audit/audit.context";
import { authenticate } from "../../../shared/middleware/authenticate";
import { requireFullSession } from "../../../shared/middleware/guard";
import { STORES_OPERATOR_ROLES } from "../../../shared/auth/role.code";
import { requireRole } from "../../../shared/middleware/guard";

const headsRoutes = Router();

/**
 * Department head routes endpoint only
 */

headsRoutes.get("/head", (req, res) => {
  res.send("deapartmend head routes");
});

headsRoutes.use(
  authenticate,
  requireFullSession,
  requireRole("DEPARTMENT_HEAD"),
);

// Department-wide approvals queue (defaults to scope=approvals)
headsRoutes.get("/requisitions", (req, res, next) => {
  req.query.scope = "approvals";
  return listRequisitionsHandler(req, res, next);
});

// Approve Staff Requisition
headsRoutes.post(
  "/requisitions/:id/approve",
  auditContext({
    module: AuditModule.REQUISITION,
    action: AuditAction.APPROVE,
    recordType: "Requisition",
  }),
  approveRequisitionHandler,
);

// Return Staff Requisition for Correction
headsRoutes.post(
  "/requisitions/:id/return",
  auditContext({
    module: AuditModule.REQUISITION,
    action: AuditAction.RETURN,
    recordType: "Requisition",
  }),
  returnRequisitionHandler,
);

// Reject Staff Requisition
headsRoutes.post(
  "/requisitions/:id/reject",
  auditContext({
    module: AuditModule.REQUISITION,
    action: AuditAction.REJECT,
    recordType: "Requisition",
  }),
  rejectRequisitionHandler,
);

// Post Approved (or Head's Own) Requisition to Stores
headsRoutes.post(
  "/requisitions/:id/post-to-store",
  auditContext({
    module: AuditModule.REQUISITION,
    action: "POST_TO_STORES",
    recordType: "Requisition",
  }),
  postToStoreHandler,
);

// Recall Posted Requisition before Stores Starts Processing
headsRoutes.post(
  "/requisitions/:id/recall",
  auditContext({
    module: AuditModule.REQUISITION,
    action: "RECALL",
    recordType: "Requisition",
  }),
  recallRequisitionHandler,
);

export default headsRoutes;
