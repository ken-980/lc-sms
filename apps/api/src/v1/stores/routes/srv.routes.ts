/**
 * @file Express routes for Stores Receipt Voucher (SRV) drafts, lines,
 * queries, and print views.
 */
import { Router } from "express";
import { authenticate } from "../../../shared/middleware/authenticate";
import { requireFullSession } from "../../../shared/middleware/guard";
import { requirePermission } from "../../../shared/middleware/permission.guard";
import { sendCreated, sendList, sendOk } from "../../../shared/http/respond";
import { resolveStationId } from "../services/ledger.read.service";
import {
  createSrvBodySchema,
  listSrvsQuerySchema,
  putSrvLinesBodySchema,
} from "../schemas/srv.schema";
import {
  createSrvDraft,
  getSrvDetail,
  listSrvs,
  replaceSrvLines,
} from "../services/srv.service";

const srvRouter = Router();
srvRouter.use(authenticate, requireFullSession);

srvRouter.post(
  "/srvs",
  requirePermission("srv:create"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const body = createSrvBodySchema.parse(req.body);
      const srv = await createSrvDraft(
        { actorId: req.user!.id, stationId, roles: req.user!.roles },
        body,
      );
      sendCreated(res, srv);
    } catch (error) {
      next(error);
    }
  },
);

srvRouter.put(
  "/srvs/:id/lines",
  requirePermission("srv:create"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const body = putSrvLinesBodySchema.parse(req.body);
      const updated = await replaceSrvLines(
        { actorId: req.user!.id, stationId },
        String(req.params.id),
        body,
      );
      sendOk(res, updated);
    } catch (error) {
      next(error);
    }
  },
);

srvRouter.get(
  "/srvs",
  requirePermission("srv:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const query = listSrvsQuerySchema.parse(req.query);
      const result = await listSrvs(
        { actorId: req.user!.id, stationId, roles: req.user!.roles },
        query,
      );
      sendList(res, result.rows, {
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
      });
    } catch (error) {
      next(error);
    }
  },
);

srvRouter.get(
  "/srvs/:id",
  requirePermission("srv:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const detail = await getSrvDetail(stationId, String(req.params.id));
      sendOk(res, detail);
    } catch (error) {
      next(error);
    }
  },
);

srvRouter.get(
  "/srvs/:id/print",
  requirePermission("srv:print"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const detail = await getSrvDetail(stationId, String(req.params.id));
      sendOk(res, { printView: detail, generatedAt: new Date().toISOString() });
    } catch (error) {
      next(error);
    }
  },
);

export default srvRouter;
