/**
 * @file Express router for Storekeeper queue processing, SIV line decisions,
 * SIV issuance, Senior Storekeeper countersigning, and collection endpoints.
 */
import { Router } from "express";
import { authenticate } from "../../../shared/middleware/authenticate";
import { auditContext } from "../../../shared/audit/audit.context";
import { AuditAction, AuditModule } from "../../../shared/audit/audit.types";
import {
  confirmCollectionHandler,
  confirmCollectionOnBehalfHandler,
  countersignSivHandler,
  getSivHandler,
  listQueueHandler,
  listSivsHandler,
  reportProblemHandler,
  startProcessingHandler,
  submitSivHandler,
  updateSivLineHandler,
} from "../controllers/siv.controller";

import {
  STORES_OPERATOR_ROLES,
  STORES_COUNTERSIGN_ROLES,
} from "../../../shared/auth/role.code";

import {
  requireFullSession,
  requireRole,
} from "../../../shared/middleware/guard";
import { requirePermission } from "../../../shared/middleware/permission.guard";
import { sendOk } from "../../../shared/http/respond";
import { resolveStationId } from "../services/ledger.read.service";
import { previewSivPost } from "../services/siv.ledger.service";

const sivRouter = Router();

sivRouter.use(
  authenticate,
  requireFullSession,
  requireRole(...STORES_OPERATOR_ROLES),
);

sivRouter.use(authenticate);

// Stores Verification Queue
sivRouter.get("/requisitions/queue", listQueueHandler);

sivRouter.post(
  "/requisitions/:id/start-processing",
  auditContext({
    module: AuditModule.SIV,
    action: AuditAction.CREATE,
    recordType: "Siv",
  }),
  requireRole(...STORES_OPERATOR_ROLES),
  startProcessingHandler,
);

// SIV Management & Issuance
sivRouter.get("/sivs", listSivsHandler);
sivRouter.get("/sivs/:id", getSivHandler);
sivRouter.get(
  "/sivs/:id/post-preview",
  requirePermission("siv:issue"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const preview = await previewSivPost(stationId, String(req.params.id));
      sendOk(res, preview);
    } catch (error) {
      next(error);
    }
  },
);

// In your SIV router (e.g. src/v1/stores/routes/siv.routes.ts)
sivRouter.get(
  "/sivs/:id/post-preview",
  requirePermission("siv:issue"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const preview = await previewSivPost(stationId, String(req.params.id));
      sendOk(res, preview);
    } catch (error) {
      next(error);
    }
  },
);

sivRouter.put(
  "/siv-items/:id",
  auditContext({
    module: AuditModule.SIV,
    action: AuditAction.UPDATE,
    recordType: "SivItem",
  }),
  updateSivLineHandler,
);

sivRouter.post(
  "/sivs/:id/submit",
  auditContext({
    module: AuditModule.SIV,
    action: AuditAction.ISSUE,
    recordType: "Siv",
  }),
  submitSivHandler,
);

sivRouter.post(
  "/sivs/:id/countersign",
  auditContext({
    module: AuditModule.SIV,
    action: AuditAction.ISSUE,
    recordType: "Siv",
  }),
  requireRole(...STORES_COUNTERSIGN_ROLES),
  countersignSivHandler,
);

// Collection Confirmation & Problem Reporting (keyed by Requisition ID)
sivRouter.post(
  "/requisitions/:id/confirm-collection",
  auditContext({
    module: AuditModule.REQUISITION,
    action: AuditAction.UPDATE,
    recordType: "Requisition",
  }),
  confirmCollectionHandler,
);

sivRouter.post(
  "/requisitions/:id/confirm-collection-on-behalf",
  auditContext({
    module: AuditModule.REQUISITION,
    action: AuditAction.UPDATE,
    recordType: "Requisition",
  }),
  confirmCollectionOnBehalfHandler,
);

sivRouter.post(
  "/requisitions/:id/report-problem",
  auditContext({
    module: AuditModule.REQUISITION,
    action: AuditAction.UPDATE,
    recordType: "Requisition",
  }),
  reportProblemHandler,
);

export default sivRouter;
