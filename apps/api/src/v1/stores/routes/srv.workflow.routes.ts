/**
 * @file Express routes for SRV submit, return, post, and cancel transitions.
 */
import { Router } from "express";
import { requirePermission } from "../../../shared/middleware/permission.guard";
import { sendOk } from "../../../shared/http/respond";
import { resolveStationId } from "../services/ledger.read.service";
import { previewSrvPost } from "../services/srv.workflow.service";

const srvWorkflowRouter = Router();

// In src/v1/stores/routes/srv.workflow.routes.ts
srvWorkflowRouter.get(
  "/srvs/:id/post-preview",
  requirePermission("srv:verify"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const preview = await previewSrvPost(stationId, String(req.params.id));
      sendOk(res, preview);
    } catch (error) {
      next(error);
    }
  },
);

export default srvWorkflowRouter;
