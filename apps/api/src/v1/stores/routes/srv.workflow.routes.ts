import { Router } from "express";
import type { Request } from "express";
import { z } from "zod";
import { authenticate } from "../../../shared/middleware/authenticate";
import { requireFullSession } from "../../../shared/middleware/guard";
import { requirePermission } from "../../../shared/middleware/permission.guard";
import { sendOk } from "../../../shared/http/respond";
import { getSessionReauthTimestamp } from "../../../shared/services/session.store.service";
import { resolveStationId } from "../services/ledger.read.service";
import {
  postSrv,
  previewSrvPost,
  returnSrvForRework,
  submitSrv,
  type SrvActorContext,
} from "../services/srv.workflow.service";

const srvIdParamSchema = z.object({
  id: z.string().uuid("SRV id must be a valid UUID."),
});

const decisionNoteSchema = z
  .object({
    note: z.string().trim().min(1).max(500).optional(),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .optional();

async function buildSrvActorContext(
  req: Request,
  stationId: string,
): Promise<SrvActorContext> {
  const lastReauthAt = await getSessionReauthTimestamp(req.sessionToken);
  return {
    actorId: req.user!.id,
    sessionId: req.user!.sessionId,
    lastReauthAt,
    stationId,
    roles: req.user!.roles,
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
  };
}

const srvWorkflowRouter = Router();
srvWorkflowRouter.use(authenticate, requireFullSession);

srvWorkflowRouter.get(
  "/srvs/:id/post-preview",
  requirePermission("srv:verify"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const { id } = srvIdParamSchema.parse(req.params);
      const preview = await previewSrvPost(stationId, id);
      sendOk(res, preview);
    } catch (error) {
      next(error);
    }
  },
);

// If your signing policy requires recent re-auth at middleware level, attach
// your shared guard here; `submitSrv` also enforces `assertRecentReauth`.
srvWorkflowRouter.post(
  "/srvs/:id/submit",
  requirePermission("srv:create"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const { id } = srvIdParamSchema.parse(req.params);
      const actor = await buildSrvActorContext(req, stationId);
      const submitted = await submitSrv(actor, id);
      sendOk(res, submitted);
    } catch (error) {
      next(error);
    }
  },
);

srvWorkflowRouter.post(
  "/srvs/:id/post",
  requirePermission("srv:verify"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const { id } = srvIdParamSchema.parse(req.params);
      const actor = await buildSrvActorContext(req, stationId);
      const posted = await postSrv(actor, id);
      sendOk(res, posted);
    } catch (error) {
      next(error);
    }
  },
);

srvWorkflowRouter.post(
  "/srvs/:id/return",
  requirePermission("srv:verify"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const { id } = srvIdParamSchema.parse(req.params);
      const body = decisionNoteSchema.parse(req.body);
      const detail = await returnSrvForRework(
        { actorId: req.user!.id, stationId, roles: req.user!.roles },
        id,
        body?.reason ?? body?.note,
      );
      sendOk(res, detail);
    } catch (error) {
      next(error);
    }
  },
);

srvWorkflowRouter.post(
  "/srvs/:id/verify",
  requirePermission("srv:verify"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const { id } = srvIdParamSchema.parse(req.params);
      const actor = await buildSrvActorContext(req, stationId);
      const posted = await postSrv(actor, id);
      sendOk(res, posted);
    } catch (error) {
      next(error);
    }
  },
);

export default srvWorkflowRouter;
