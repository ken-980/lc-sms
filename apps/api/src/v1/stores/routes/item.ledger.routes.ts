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

const ledgerRouter = Router();

ledgerRouter.use(authenticate);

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
