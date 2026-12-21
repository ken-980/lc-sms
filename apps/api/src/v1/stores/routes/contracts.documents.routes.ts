// /**
//  * @file Express routes for Store Contracts and StoredDocument photo operations.
//  */
// import express, { Router } from "express";
// import { prisma } from "../../../lib/prisma";
// import { authenticate } from "../../../shared/middleware/authenticate";
// import { requireFullSession } from "../../../shared/middleware/guard";
// import { requireRecentReauth } from "../../../shared/middleware/reauth.guard";
// import { requirePermission } from "../../../shared/middleware/permission.guard";
// import { sendCreated, sendList, sendOk } from "../../../shared/http/respond";
// import { resolveStationId } from "../services/ledger.read.service";
// // import {
// //   cancelContract,
// //   closeContract,
// //   createContract,
// //   getContractDetail,
// //   getContractOutstandingLines,
// //   listContracts,
// //   patchContract,
// // } from "../services/contracts.service";
// import {
//   getDocumentFile,
//   softRemoveDocument,
//   uploadDocumentPhoto,
// } from "../services/documents.service";
// import {
//   createContractBodySchema,
//   listContractsQuerySchema,
//   patchContractBodySchema,
//   reasonBodySchema,
//   uploadDocumentQuerySchema,
// } from "../schemas/contracts.documents.schema";

// const contractsDocumentsRouter = Router();
// contractsDocumentsRouter.use(authenticate, requireFullSession);

// const rawImageParser = express.raw({
//   type: ["image/jpeg", "image/png", "image/webp"],
//   limit: "10mb",
// });

// // Contracts
// contractsDocumentsRouter.post(
//   "/contracts",
//   requirePermission("contract:create"),
//   async (req, res, next) => {
//     try {
//       const stationId = await resolveStationId(req);
//       const body = createContractBodySchema.parse(req.body);
//       const contract = await createContract(req.user!.id, stationId, body);
//       sendCreated(res, contract);
//     } catch (error) {
//       next(error);
//     }
//   },
// );

// contractsDocumentsRouter.get(
//   "/contracts",
//   requirePermission("contract:read"),
//   async (req, res, next) => {
//     try {
//       const stationId = await resolveStationId(req);
//       const query = listContractsQuerySchema.parse(req.query);
//       const result = await listContracts(stationId, query);
//       sendList(res, result.rows, {
//         page: result.page,
//         pageSize: result.pageSize,
//         total: result.total,
//       });
//     } catch (error) {
//       next(error);
//     }
//   },
// );

// contractsDocumentsRouter.get(
//   "/contracts/:id",
//   requirePermission("contract:read"),
//   async (req, res, next) => {
//     try {
//       const stationId = await resolveStationId(req);
//       const detail = await getContractDetail(stationId, String(req.params.id));
//       sendOk(res, detail);
//     } catch (error) {
//       next(error);
//     }
//   },
// );

// contractsDocumentsRouter.get(
//   "/contracts/:id/outstanding-lines",
//   requirePermission("contract:read"),
//   async (req, res, next) => {
//     try {
//       const stationId = await resolveStationId(req);
//       const lines = await getContractOutstandingLines(
//         stationId,
//         String(req.params.id),
//       );
//       sendOk(res, lines);
//     } catch (error) {
//       next(error);
//     }
//   },
// );

// contractsDocumentsRouter.patch(
//   "/contracts/:id",
//   requirePermission("contract:update"),
//   async (req, res, next) => {
//     try {
//       const stationId = await resolveStationId(req);
//       const body = patchContractBodySchema.parse(req.body);
//       const updated = await patchContract(
//         req.user!.id,
//         stationId,
//         String(req.params.id),
//         body,
//       );
//       sendOk(res, updated);
//     } catch (error) {
//       next(error);
//     }
//   },
// );

// contractsDocumentsRouter.post(
//   "/contracts/:id/close",
//   requirePermission("contract:update"),
//   async (req, res, next) => {
//     try {
//       const stationId = await resolveStationId(req);
//       const updated = await closeContract(
//         req.user!.id,
//         stationId,
//         String(req.params.id),
//       );
//       sendOk(res, updated);
//     } catch (error) {
//       next(error);
//     }
//   },
// );

// contractsDocumentsRouter.post(
//   "/contracts/:id/cancel",
//   requirePermission("contract:update"),
//   async (req, res, next) => {
//     try {
//       const stationId = await resolveStationId(req);
//       const { reason } = reasonBodySchema.parse(req.body);
//       const updated = await cancelContract(
//         req.user!.id,
//         stationId,
//         String(req.params.id),
//         reason,
//       );
//       sendOk(res, updated);
//     } catch (error) {
//       next(error);
//     }
//   },
// );

// // Document photos
// contractsDocumentsRouter.post(
//   "/contracts/:id/documents",
//   requirePermission("document:upload"),
//   rawImageParser,
//   async (req, res, next) => {
//     try {
//       const stationId = await resolveStationId(req);
//       const query = uploadDocumentQuerySchema.parse(req.query);
//       const doc = await uploadDocumentPhoto({
//         parentType: "contract",
//         parentId: String(req.params.id),
//         stationId,
//         actorId: req.user!.id,
//         rawBuffer: req.body as Buffer,
//         kind: query.kind,
//         pageNumber: query.page,
//         description: query.description,
//         originalFileName: req.get("x-file-name") ?? undefined,
//       });
//       sendCreated(res, doc);
//     } catch (error) {
//       next(error);
//     }
//   },
// );

// contractsDocumentsRouter.post(
//   "/srvs/:id/documents",
//   requirePermission("document:upload"),
//   rawImageParser,
//   async (req, res, next) => {
//     try {
//       const stationId = await resolveStationId(req);
//       const query = uploadDocumentQuerySchema.parse(req.query);
//       const doc = await uploadDocumentPhoto({
//         parentType: "srv",
//         parentId: String(req.params.id),
//         stationId,
//         actorId: req.user!.id,
//         rawBuffer: req.body as Buffer,
//         kind: query.kind,
//         pageNumber: query.page,
//         description: query.description,
//         originalFileName: req.get("x-file-name") ?? undefined,
//       });
//       sendCreated(res, doc);
//     } catch (error) {
//       next(error);
//     }
//   },
// );

// contractsDocumentsRouter.get(
//   "/documents/:id/file",
//   requirePermission("contract:read"),
//   async (req, res, next) => {
//     try {
//       const user = req.user!;
//       const dbUser = await prisma.user.findUnique({
//         where: { id: user.id },
//         select: { stationId: true },
//       });
//       const file = await getDocumentFile({
//         documentId: String(req.params.id),
//         userStationId: dbUser?.stationId ?? null,
//         roles: user.roles,
//       });
//       res.setHeader("Content-Type", file.mimeType);
//       res.setHeader("Cache-Control", "private, no-store");
//       res.setHeader("X-Content-Type-Options", "nosniff");
//       res.status(200).send(file.buffer);
//     } catch (error) {
//       next(error);
//     }
//   },
// );

// contractsDocumentsRouter.delete(
//   "/documents/:id",
//   requirePermission("document:upload"),
//   requireRecentReauth,
//   async (req, res, next) => {
//     try {
//       const { reason } = reasonBodySchema.parse(req.body);
//       const updated = await softRemoveDocument({
//         documentId: String(req.params.id),
//         actorId: req.user!.id,
//         reason,
//       });
//       sendOk(res, updated);
//     } catch (error) {
//       next(error);
//     }
//   },
// );

// export default contractsDocumentsRouter;
