/**
 * @file Express routes for Stores document metadata, binary streaming,
 * and draft soft-deletion under `/api/v1/stores/documents`.
 */
import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../../shared/middleware/authenticate";
import { requireFullSession } from "../../../shared/middleware/guard";
import { requirePermission } from "../../../shared/middleware/permission.guard";
import { sendOk } from "../../../shared/http/respond";
import { resolveStationId } from "../services/ledger.read.service";
import {
  getStoresDocumentFile,
  getStoresDocumentMetadata,
  softDeleteStoresDocument,
} from "../services/srv.documents.service";
import { deleteSrvDocumentBodySchema } from "../schemas/srv.schema";

const docIdParamSchema = z.object({
  docId: z.string().uuid("docId must be a valid UUID."),
});

const storesDocumentsRouter = Router();
storesDocumentsRouter.use(authenticate, requireFullSession);

storesDocumentsRouter.get(
  "/documents/:docId",
  requirePermission("srv:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const { docId } = docIdParamSchema.parse(req.params);
      const meta = await getStoresDocumentMetadata(
        { actorId: req.user!.id, stationId, roles: req.user!.roles },
        docId,
      );
      sendOk(res, meta);
    } catch (error) {
      next(error);
    }
  },
);

storesDocumentsRouter.get(
  "/documents/:docId/file",
  requirePermission("srv:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const { docId } = docIdParamSchema.parse(req.params);
      const file = await getStoresDocumentFile(
        { actorId: req.user!.id, stationId, roles: req.user!.roles },
        docId,
      );

      res.setHeader("Content-Type", file.mimeType);
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.status(200).send(file.buffer);
    } catch (error) {
      next(error);
    }
  },
);

storesDocumentsRouter.delete(
  "/documents/:docId",
  requirePermission("srv:create"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const { docId } = docIdParamSchema.parse(req.params);
      const body = deleteSrvDocumentBodySchema.parse(req.body);
      await softDeleteStoresDocument(
        { actorId: req.user!.id, stationId, roles: req.user!.roles },
        docId,
        body?.reason,
      );
      sendOk(res, { deleted: true, id: docId });
    } catch (error) {
      next(error);
    }
  },
);

export default storesDocumentsRouter;
