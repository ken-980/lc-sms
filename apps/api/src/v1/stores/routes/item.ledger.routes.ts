/**
 * @file Express router for Item Master, Unit Conversions, and Stock Ledger operations.
 */
import { Router } from "express";
import { authenticate } from "../../../shared/middleware/authenticate";
import { requireFullSession } from "../../../shared/middleware/guard";
import { requirePermission } from "../../../shared/middleware/permission.guard";
import { sendCreated, sendList, sendOk } from "../../../shared/http/respond";
import { createFolio, createItem } from "../services/item.ledger.service";
import {
  listFolioEntriesQuerySchema,
  listFoliosQuerySchema,
  listLedgerBalancesQuerySchema,
} from "../schemas/ledger.query.schema";
import {
  getStationFolioById,
  listFolioEntries,
  listStationBalances,
  listStationFolios,
  resolveStationId,
} from "../services/ledger.read.service";
import {
  createFolioBodySchema,
  createItemBodySchema,
  putItemConversionsBodySchema,
  updateItemBodySchema,
  upsertCategoryBodySchema,
  upsertUnitBodySchema,
} from "../schemas/item.conversions.schema";
import {
  createCategory,
  createUnitOfMeasure,
  getItemConversions,
  listCategories,
  listUnitsOfMeasure,
  putItemConversions,
  searchItemsForRequisition,
  updateItemMaster,
} from "../services/item.conversions.service";

const ledgerRouter = Router();

ledgerRouter.use(authenticate, requireFullSession);

// Read-only Stores Ledger endpoints (DEPARTMENT_* denied by permission checks)
ledgerRouter.get(
  "/ledger/folios",
  requirePermission("ledger:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const query = listFoliosQuerySchema.parse(req.query);
      const result = await listStationFolios(stationId, query);
      sendList(res, result.data, {
        page: result.meta.page,
        pageSize: result.meta.pageSize,
        total: result.meta.total,
      });
    } catch (error) {
      next(error);
    }
  },
);

ledgerRouter.get(
  "/ledger/folios/:id",
  requirePermission("ledger:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const detail = await getStationFolioById(
        stationId,
        String(req.params.id),
        req.user!.roles,
      );
      sendOk(res, detail);
    } catch (error) {
      next(error);
    }
  },
);

ledgerRouter.get(
  "/ledger/folios/:id/entries",
  requirePermission("ledger:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const query = listFolioEntriesQuerySchema.parse(req.query);
      const result = await listFolioEntries(
        stationId,
        String(req.params.id),
        query,
      );
      sendOk(res, result);
    } catch (error) {
      next(error);
    }
  },
);

ledgerRouter.get(
  "/ledger/balances",
  requirePermission("ledger:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const query = listLedgerBalancesQuerySchema.parse(req.query);
      const result = await listStationBalances(stationId, query);
      sendList(res, result.data, {
        page: query.page,
        pageSize: query.pageSize,
        total: result.meta.total,
      });
    } catch (error) {
      next(error);
    }
  },
);

// Requisitioner / Stores item search (no quantities exposed)
ledgerRouter.get(
  "/items/search",
  requirePermission("item:read"),
  async (req, res, next) => {
    try {
      const query = typeof req.query.q === "string" ? req.query.q : undefined;
      const items = await searchItemsForRequisition(query);
      sendOk(res, items);
    } catch (error) {
      next(error);
    }
  },
);

// Item Master & Conversions
ledgerRouter.post(
  "/items",
  requirePermission("item:create"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const body = createItemBodySchema.parse(req.body);
      const item = await createItem(req.user!.id, stationId, body);
      sendCreated(res, item);
    } catch (error) {
      next(error);
    }
  },
);

ledgerRouter.patch(
  "/items/:id",
  requirePermission("item:update"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const body = updateItemBodySchema.parse(req.body);
      const item = await updateItemMaster(
        req.user!.id,
        stationId,
        String(req.params.id),
        body,
      );
      sendOk(res, item);
    } catch (error) {
      next(error);
    }
  },
);

ledgerRouter.get(
  "/items/:id/conversions",
  requirePermission("item:read"),
  async (req, res, next) => {
    try {
      const data = await getItemConversions(String(req.params.id));
      sendOk(res, data);
    } catch (error) {
      next(error);
    }
  },
);

ledgerRouter.put(
  "/items/:id/conversions",
  requirePermission("item:update"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const body = putItemConversionsBodySchema.parse(req.body);
      const data = await putItemConversions(
        req.user!.id,
        stationId,
        String(req.params.id),
        body.conversions,
      );
      sendOk(res, data);
    } catch (error) {
      next(error);
    }
  },
);

// Categories & Units of Measure
ledgerRouter.get(
  "/item-categories",
  requirePermission("item:read"),
  async (_req, res, next) => {
    try {
      sendOk(res, await listCategories());
    } catch (error) {
      next(error);
    }
  },
);

ledgerRouter.post(
  "/item-categories",
  requirePermission("item:update"),
  async (req, res, next) => {
    try {
      const body = upsertCategoryBodySchema.parse(req.body);
      sendCreated(res, await createCategory(req.user!.id, body));
    } catch (error) {
      next(error);
    }
  },
);

ledgerRouter.post(
  "/units-of-measure",
  requirePermission("unit-of-measure:manage"),
  async (req, res, next) => {
    try {
      const body = upsertUnitBodySchema.parse(req.body);
      sendCreated(res, await createUnitOfMeasure(req.user!.id, body));
    } catch (error) {
      next(error);
    }
  },
);

ledgerRouter.post(
  "/units-of-measure",
  requirePermission("item:update"),
  async (req, res, next) => {
    try {
      const body = upsertUnitBodySchema.parse(req.body);
      sendCreated(res, await createUnitOfMeasure(req.user!.id, body));
    } catch (error) {
      next(error);
    }
  },
);

// Folio management
ledgerRouter.post(
  "/ledger/folios",
  requirePermission("ledger:manage-folios"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const body = createFolioBodySchema.parse(req.body);
      const folio = await createFolio(req.user!.id, stationId, body);
      sendCreated(res, folio);
    } catch (error) {
      next(error);
    }
  },
);

export default ledgerRouter;
