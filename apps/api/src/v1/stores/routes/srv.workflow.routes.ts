/**
 * @file Express routes for SRV submit, return, post, and cancel transitions.
 */
import { Router } from "express";
import { authenticate } from "../../../shared/middleware/authenticate";
import { requireFullSession } from "../../../shared/middleware/guard";
import { requirePermission } from "../../../shared/middleware/permission.guard";
import { sendOk } from "../../../shared/http/respond";
import {
  SESSION_COOKIE_NAME,
  getSessionReauthTimestamp,
} from "../../../shared/services/session.store.service";
import { resolveStationId } from "../services/ledger.read.service";
import { reasonBodySchema } from "../schemas/contracts.documents.schema";
import {
  cancelSrv,
  postSrv,
  returnSrv,
  submitSrv,
} from "../services/srv.workflow.service";

const srvWorkflowRouter = Router();
srvWorkflowRouter.use(authenticate, requireFullSession);

function readSessionToken(req: {
  sessionToken?: string;
  cookies?: Record<string, unknown>;
}): string | undefined {
  return (
    req.sessionToken ??
    (typeof req.cookies?.[SESSION_COOKIE_NAME] === "string"
      ? req.cookies[SESSION_COOKIE_NAME]
      : undefined)
  );
}

srvWorkflowRouter.post(
  "/srvs/:id/submit",
  requirePermission("srv:create"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const lastReauthAt = await getSessionReauthTimestamp(
        readSessionToken(req),
      );
      const updated = await submitSrv(
        {
          actorId: req.user!.id,
          sessionId: req.user!.sessionId,
          lastReauthAt,
          stationId,
          roles: req.user!.roles,
          ipAddress: req.ip,
          userAgent: req.get("user-agent"),
        },
        String(req.params.id),
      );
      sendOk(res, updated);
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
      const { reason: note } = reasonBodySchema.parse(req.body);
      const updated = await returnSrv(
        {
          actorId: req.user!.id,
          sessionId: req.user!.sessionId,
          lastReauthAt: null,
          stationId,
          roles: req.user!.roles,
          ipAddress: req.ip,
          userAgent: req.get("user-agent"),
        },
        String(req.params.id),
        note,
      );
      sendOk(res, updated);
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
      const lastReauthAt = await getSessionReauthTimestamp(
        readSessionToken(req),
      );
      const updated = await postSrv(
        {
          actorId: req.user!.id,
          sessionId: req.user!.sessionId,
          lastReauthAt,
          stationId,
          roles: req.user!.roles,
          ipAddress: req.ip,
          userAgent: req.get("user-agent"),
        },
        String(req.params.id),
      );
      sendOk(res, updated);
    } catch (error) {
      next(error);
    }
  },
);

srvWorkflowRouter.post(
  "/srvs/:id/cancel",
  requirePermission("srv:create"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const { reason } = reasonBodySchema.parse(req.body);
      const updated = await cancelSrv(
        {
          actorId: req.user!.id,
          sessionId: req.user!.sessionId,
          lastReauthAt: null,
          stationId,
          roles: req.user!.roles,
          ipAddress: req.ip,
          userAgent: req.get("user-agent"),
        },
        String(req.params.id),
        reason,
      );
      sendOk(res, updated);
    } catch (error) {
      next(error);
    }
  },
);

export default srvWorkflowRouter;
