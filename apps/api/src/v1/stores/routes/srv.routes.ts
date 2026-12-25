/**
 * @file Express routes for Stores Receipt Voucher (SRV) drafts, lines,
 * queries, document access, signature images, and print views.
 */
import { Router } from "express";
import express from "express";
import { z } from "zod";
import { prisma } from "../../../lib/prisma";
import { authenticate } from "../../../shared/middleware/authenticate";
import { requireFullSession } from "../../../shared/middleware/guard";
import { requirePermission } from "../../../shared/middleware/permission.guard";
import { sendCreated, sendList, sendOk } from "../../../shared/http/respond";
import { HttpError } from "../../../shared/errors/http.errors";
import { getStorageProvider } from "../../../shared/storage/local.storage.provider";
import { resolveStationId } from "../services/ledger.read.service";
import {
  createSrvBodySchema,
  deleteSrvDocumentBodySchema,
  itemIdParamSchema,
  listSrvsQuerySchema,
  putItemConversionsBodySchema,
  putSrvLinesBodySchema,
  srvDocParamSchema,
  updateSrvDraftBodySchema,
  uploadSrvDocumentQuerySchema,
} from "../schemas/srv.schema";
import {
  getSrvDocumentContent,
  softDeleteSrvDocument,
  uploadSrvDocument,
} from "../services/srv.documents.service";
import {
  createSrvDraft,
  getSrvDetail,
  listSrvs,
  replaceSrvLines,
  updateSrvDraft,
} from "../services/srv.service";
import {
  listItemConversions,
  replaceItemConversions,
} from "../services/item-conversions.service";

const srvSignatureParamSchema = z.object({
  id: z.string().uuid("SRV id must be a valid UUID."),
  sigId: z.string().uuid("Signature id must be a valid UUID."),
});

const ALLOWED_SIG_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);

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

srvRouter.patch(
  "/srvs/:id",
  requirePermission("srv:create"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const body = updateSrvDraftBodySchema.parse(req.body);
      const updated = await updateSrvDraft(
        { actorId: req.user!.id, stationId, roles: req.user!.roles },
        String(req.params.id),
        body,
      );
      sendOk(res, updated);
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

srvRouter.get(
  "/srvs/:id/signatures/:sigId/image",
  requirePermission("srv:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const { id, sigId } = srvSignatureParamSchema.parse(req.params);

      const sig = await prisma.documentSignature.findFirst({
        where: { id: sigId, srvId: id, voidedAt: null },
        select: {
          srv: { select: { stationId: true } },
          signatureImage: {
            select: { storageKey: true, mimeType: true, isActive: true },
          },
        },
      });

      if (!sig || !sig.signatureImage || !sig.signatureImage.isActive) {
        throw HttpError.notFound("Signature image not found.");
      }

      const isSuperAdmin = req.user!.roles.includes("SUPER_ADMIN");
      if (!isSuperAdmin && sig.srv?.stationId !== stationId) {
        throw HttpError.forbidden("Signature belongs to another station.");
      }

      const buffer = await getStorageProvider().get(
        sig.signatureImage.storageKey,
      );
      if (!buffer) {
        throw HttpError.notFound("Stored signature file missing.");
      }

      const contentType = ALLOWED_SIG_MIMES.has(sig.signatureImage.mimeType)
        ? sig.signatureImage.mimeType
        : "image/png";

      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.status(200).send(buffer);
    } catch (error) {
      next(error);
    }
  },
);

srvRouter.get(
  "/items/:itemId/conversions",
  requirePermission("srv:read"),
  async (req, res, next) => {
    try {
      const { itemId } = itemIdParamSchema.parse(req.params);
      const data = await listItemConversions(itemId);
      sendOk(res, { data });
    } catch (error) {
      next(error);
    }
  },
);

srvRouter.put(
  "/items/:itemId/conversions",
  requirePermission("srv:create"),
  async (req, res, next) => {
    try {
      const { itemId } = itemIdParamSchema.parse(req.params);
      const body = putItemConversionsBodySchema.parse(req.body);
      const data = await replaceItemConversions(itemId, body);
      sendOk(res, { data });
    } catch (error) {
      next(error);
    }
  },
);

const rawImageUpload = express.raw({
  type: ["image/jpeg", "image/png", "image/webp"],
  limit: "10mb",
});

srvRouter.post(
  "/srvs/:id/documents",
  requirePermission("srv:create"),
  rawImageUpload,
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const query = uploadSrvDocumentQuerySchema.parse(req.query);
      const contentType = String(req.headers["content-type"] ?? "")
        .split(";")[0]
        .trim()
        .toLowerCase();
      const rawName = req.headers["x-file-name"];
      const originalFileName =
        typeof rawName === "string" ? decodeURIComponent(rawName) : undefined;

      const photo = await uploadSrvDocument(
        { actorId: req.user!.id, stationId, roles: req.user!.roles },
        String(req.params.id),
        query,
        {
          buffer: req.body as Buffer,
          mimeType: contentType,
          originalFileName,
        },
      );
      sendCreated(res, photo);
    } catch (error) {
      next(error);
    }
  },
);

srvRouter.get(
  "/srvs/:id/documents/:docId/content",
  requirePermission("srv:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const { id, docId } = srvDocParamSchema.parse(req.params);
      const file = await getSrvDocumentContent(
        { actorId: req.user!.id, stationId, roles: req.user!.roles },
        id,
        docId,
      );
      res.setHeader("Content-Type", file.mimeType);
      res.setHeader("Cache-Control", "private, max-age=300");
      res.status(200).send(file.buffer);
    } catch (error) {
      next(error);
    }
  },
);

srvRouter.delete(
  "/srvs/:id/documents/:docId",
  requirePermission("srv:create"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const { id, docId } = srvDocParamSchema.parse(req.params);
      const body = deleteSrvDocumentBodySchema.parse(req.body);
      await softDeleteSrvDocument(
        { actorId: req.user!.id, stationId, roles: req.user!.roles },
        id,
        docId,
        body?.reason,
      );
      sendOk(res, { deleted: true, id: docId });
    } catch (error) {
      next(error);
    }
  },
);

export default srvRouter;
