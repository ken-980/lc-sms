/**
 * @file Express request handlers for Storekeeper queue processing, SIV line decisions,
 * SIV issuance, Senior Storekeeper countersigning, and collection confirmations.
 */
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../../lib/prisma";
import { requireUser } from "../../../shared/middleware/authenticate";
import { sendCreated, sendOk } from "../../../shared/http/respond";
import { SESSION_COOKIE_NAME } from "../../../shared/services/session.store.service";
import {
  countersignAndIssueSiv,
  startRequisitionProcessing,
  submitSiv,
  updateSivLine,
} from "../services/siv.service";
import {
  getStationSivById,
  listStationSivs,
  listStoresRequisitionQueue,
} from "../services/siv.query.service";
import {
  confirmCollection,
  confirmCollectionOnBehalf,
  reportReceiptProblem,
} from "../services/collection.service";

import { getSession } from "../../../shared/services/session.store.service";
import { getSessionReauthTimestamp } from "../../../shared/services/session.store.service";

/** Validation schema for updating a single SIV line decision. */
const updateSivLineSchema = z.object({
  quantityIssued: z
    .number()
    .min(0, "Quantity issued cannot be negative")
    .finite(),
  shortfallReason: z
    .enum(["NOT_IN_STOCK", "INSUFFICIENT_STOCK", "CANNOT_FULFIL", "OTHER"])
    .optional(),
  notes: z.string().trim().max(255).optional(),
});

/** Validation schema for on-behalf confirmation or problem reporting. */
const noteSchema = z.object({
  note: z
    .string()
    .trim()
    .min(3, "A note of at least 3 characters is required")
    .max(500),
});

function readSessionToken(req: Request): string | undefined {
  return (
    req.sessionToken ??
    (typeof req.cookies?.[SESSION_COOKIE_NAME] === "string"
      ? req.cookies[SESSION_COOKIE_NAME]
      : undefined)
  );
}

/**
 * Fetches `lastReauthAt` from the active session for legally binding signatures.
 */
/**
 * Fetches `lastReauthAt` from the active Redis session for legally binding signatures.
 */
// async function getSessionReauthTimestamp(
//   sessionId: string,
// ): Promise<Date | null> {
//   if (!sessionId) return null;

//   const session = await getSession(sessionId);
//   if (!session?.lastReauthAt) return null;

//   const parsed = new Date(session.lastReauthAt);
//   return Number.isNaN(parsed.getTime()) ? null : parsed;
// }

/**
 * Lists requisitions waiting in the station's Stores verification queue.
 */
export async function listQueueHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    console.log("[listQueueHandler] reached", { userId: req.user?.id });
    const user = requireUser(req);
    const queue = await listStoresRequisitionQueue(user.id);
    sendOk(res, queue);
  } catch (error) {
    next(error);
  }
}

/**
 * Storekeeper opens a posted requisition to start processing and creates a DRAFT SIV.
 */
export async function startProcessingHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const siv = await startRequisitionProcessing(
      user.id,
      String(req.params.id),
    );
    sendCreated(res, siv);
  } catch (error) {
    next(error);
  }
}

/**
 * Lists SIVs at the Storekeeper's station (`?status=DRAFT|PENDING_COUNTERSIGNATURE|...`).
 */
export async function listSivsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const status =
      typeof req.query.status === "string" ? req.query.status : undefined;
    const sivs = await listStationSivs(user.id, status);
    sendOk(res, sivs);
  } catch (error) {
    next(error);
  }
}

/**
 * Fetches full detail of a single SIV including live folio balances and signatures.
 */
export async function getSivHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const siv = await getStationSivById(user.id, String(req.params.id));
    sendOk(res, siv);
  } catch (error) {
    next(error);
  }
}

/**
 * Updates issued quantity, shortfall reason, and remarks on a DRAFT SIV line item.
 */
export async function updateSivLineHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const input = updateSivLineSchema.parse(req.body);
    const updatedLine = await updateSivLine(
      user.id,
      String(req.params.id),
      input,
    );
    sendOk(res, updatedLine);
  } catch (error) {
    next(error);
  }
}
/**
 * Storekeeper signs and submits the SIV:
 * - All lines Nil -> rejects requisition for insufficient stock.
 * - Junior Storekeeper -> moves to `PENDING_COUNTERSIGNATURE`.
 * - Senior Storekeeper -> issues immediately and deducts stock ledger.
 */
export async function submitSivHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const lastReauthAt = await getSessionReauthTimestamp(readSessionToken(req));

    const result = await submitSiv(
      user.id,
      user.sessionId,
      lastReauthAt,
      String(req.params.id),
      req.ip,
      req.get("user-agent"),
    );
    sendOk(res, result);
  } catch (error) {
    next(error);
  }
}

/**
 * Senior Storekeeper countersigns a `PENDING_COUNTERSIGNATURE` SIV and deducts stock ledger.
 */
export async function countersignSivHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const lastReauthAt = await getSessionReauthTimestamp(readSessionToken(req));

    const result = await countersignAndIssueSiv(
      user.id,
      user.sessionId,
      lastReauthAt,
      String(req.params.id),
      req.ip,
      req.get("user-agent"),
    );
    sendOk(res, result);
  } catch (error) {
    next(error);
  }
}

/**
 * Requisition requester confirms collection of issued items (with re-auth signature).
 */
export async function confirmCollectionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const lastReauthAt = await getSessionReauthTimestamp(readSessionToken(req));

    const updated = await confirmCollection(
      user.id,
      user.sessionId,
      lastReauthAt,
      String(req.params.id),
      req.ip,
      req.get("user-agent"),
    );
    sendOk(res, updated);
  } catch (error) {
    next(error);
  }
}
/**
 * Department Head confirms collection on behalf of an unresponsive requester.
 */
export async function confirmCollectionOnBehalfHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const { note } = noteSchema.parse(req.body);
    const updated = await confirmCollectionOnBehalf(
      user.id,
      String(req.params.id),
      note,
    );
    sendOk(res, updated);
  } catch (error) {
    next(error);
  }
}

/**
 * Requisition requester reports a discrepancy or problem with issued items.
 */
export async function reportProblemHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const { note } = noteSchema.parse(req.body);
    const result = await reportReceiptProblem(
      user.id,
      String(req.params.id),
      note,
    );
    sendOk(res, result);
  } catch (error) {
    next(error);
  }
}
