/**
 * @file Express router for Item Master and Stock Ledger operations.
 */
import { Router } from "express";

import { authenticate } from "../../../shared/middleware/authenticate";
import { HttpError } from "../../../shared/errors/http.errors";
import {
  createItem,
  createFolio,
  recordOpeningBalance,
  searchActiveItems,
} from "../services/item.ledger.service";

const router = Router();

router.use(authenticate);

// Public requester item search (no quantities leaked)
router.get("/items/search", async (req, res, next) => {
  try {
    const query = typeof req.query.q === "string" ? req.query.q : undefined;
    const items = await searchActiveItems(query);
    res.json({ data: items });
  } catch (error) {
    next(error);
  }
});

// Stock Control: Create Item
router.post("/items", async (req, res, next) => {
  try {
    if (!req.user) throw HttpError.unauthorized();
    const item = await createItem(req.user.id, "GARO-STATION-ID", req.body);
    res.status(201).json({ data: item });
  } catch (error) {
    next(error);
  }
});

// Stock Control: Create Folio
router.post("/ledger/folios", async (req, res, next) => {
  try {
    if (!req.user) throw HttpError.unauthorized();
    const folio = await createFolio(req.user.id, "GARO-STATION-ID", req.body);
    res.status(201).json({ data: folio });
  } catch (error) {
    next(error);
  }
});

// Stock Control: Record Opening Balance
router.post("/ledger/folios/:id/opening-balance", async (req, res, next) => {
  try {
    if (!req.user) throw HttpError.unauthorized();
    const entry = await recordOpeningBalance(
      req.user.id,
      req.params.id,
      req.body,
    );
    res.status(201).json({ data: entry });
  } catch (error) {
    next(error);
  }
});

export default router;
