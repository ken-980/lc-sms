/**
 * @file Express router for Item Master and Stock Ledger operations.
 */
import { Router } from "express";

import { authenticate } from "../../../shared/middleware/authenticate";
import { HttpError } from "../../../shared/errors/http.errors";
import { sendCreated, sendOk } from "../../../shared/http/respond";
import {
  createItem,
  createFolio,
  recordOpeningBalance,
  searchActiveItems,
} from "../services/item.ledger.service";
import {
  listFolioEntriesQuerySchema,
  listFoliosQuerySchema,
  listLedgerBalancesQuerySchema,
} from "../schemas/ledger.query.schema";
import {
  assertNotAdminUser,
  getStationFolioById,
  listFolioEntries,
  listStationBalances,
  listStationFolios,
  resolveStationId,
} from "../services/ledger.read.service";

const ledgerRouter = Router();

ledgerRouter.use(authenticate);

// Read-only Stores Ledger endpoints
ledgerRouter.get("/ledger/folios", async (req, res, next) => {
  try {
    const stationId = await resolveStationId(req);
    const query = listFoliosQuerySchema.parse(req.query);
    const result = await listStationFolios(stationId, query);
    sendOk(res, result);
  } catch (error) {
    next(error);
  }
});

ledgerRouter.get("/ledger/folios/:id", async (req, res, next) => {
  try {
    const user = assertNotAdminUser(req.user);
    const stationId = await resolveStationId(req);
    const detail = await getStationFolioById(
      stationId,
      String(req.params.id),
      user.roles,
    );
    sendOk(res, { data: detail });
  } catch (error) {
    next(error);
  }
});

ledgerRouter.get("/ledger/folios/:id/entries", async (req, res, next) => {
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
});

ledgerRouter.get("/ledger/balances", async (req, res, next) => {
  try {
    const stationId = await resolveStationId(req);
    const query = listLedgerBalancesQuerySchema.parse(req.query);
    const result = await listStationBalances(stationId, query);
    sendOk(res, result);
  } catch (error) {
    next(error);
  }
});

// moved to public
// Public requester item search (no quantities leaked)
ledgerRouter.get("/items/search", async (req, res, next) => {
  try {
    const query = typeof req.query.q === "string" ? req.query.q : undefined;
    const items = await searchActiveItems(query);
    console.log(`Search result in pl ${items}`);
    sendOk(res, items);
  } catch (error) {
    next(error);
  }
});

// Stock Control: Create Item
ledgerRouter.post("/items", async (req, res, next) => {
  try {
    if (!req.user) throw HttpError.unauthorized();
    const item = await createItem(req.user.id, "GARO-STATION-ID", req.body);
    sendCreated(res, item);
  } catch (error) {
    next(error);
  }
});

// Stock Control: Create Folio
ledgerRouter.post("/ledger/folios", async (req, res, next) => {
  try {
    if (!req.user) throw HttpError.unauthorized();
    const folio = await createFolio(req.user.id, "GARO-STATION-ID", req.body);
    sendCreated(res, folio);
  } catch (error) {
    next(error);
  }
});

// Stock Control: Record Opening Balance
ledgerRouter.post(
  "/ledger/folios/:id/opening-balance",
  async (req, res, next) => {
    try {
      if (!req.user) throw HttpError.unauthorized();
      const entry = await recordOpeningBalance(
        req.user.id,
        req.params.id,
        req.body,
      );
      sendCreated(res, entry);
    } catch (error) {
      next(error);
    }
  },
);

export default ledgerRouter;
