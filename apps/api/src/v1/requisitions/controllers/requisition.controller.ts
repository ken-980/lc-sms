/**
 * @file Express request handlers for Department Staff and Department Head
 * requisition operations. Delegates business rules to requisition services
 * and formats responses using shared HTTP helpers.
 */
import type { NextFunction, Request, Response } from "express";
import { prisma } from "../../../lib/prisma";
import { requireUser } from "../../../shared/middleware/authenticate";
import {
  sendCreated,
  sendNoContent,
  sendOk,
} from "../../../shared/http/respond";
import {
  createRequisitionSchema,
  requisitionActionWithNoteSchema,
  updateRequisitionItemsSchema,
  updateRequisitionSchema,
} from "../requisition.schema";
import {
  copyRequisition,
  createDraftRequisition,
  discardRequisitionDraft,
  updateRequisitionHeader,
  updateRequisitionItems,
} from "../services/requisition.service";
import {
  approveRequisition,
  postRequisitionToStores,
  returnRequisition,
  submitRequisition,
} from "../services/requisition.workflow.service";

import { assertHasActiveSignature } from "../signing.guard";

import {
  getDepartmentRequisitionById,
  listDepartmentRequisitions,
  recallRequisition,
  rejectRequisition,
} from "../services/requisition.query.service";

import { getSessionReauthTimestamp } from "../../../shared/services/session.store.service";

// /**
//  * Fetches `lastReauthAt` from the active database session for signing checks.
//  *
//  * @param {string} sessionId
//  * @returns {Promise<Date | null>}
//  */
// async function getSessionReauthTimestamp(
//   sessionId: string,
// ): Promise<Date | null> {
//   const session = await prisma.session.findUnique({
//     where: { id: sessionId },
//     select: { lastReauthAt: true },
//   });
//   return session?.lastReauthAt ?? null;
// }

/**
 * Lists requisitions for the authenticated department user (`?scope=mine|approvals&status=...`).
 */
export async function listRequisitionsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const scope = req.query.scope === "approvals" ? "approvals" : "mine";
    const status =
      typeof req.query.status === "string" ? req.query.status : undefined;

    const requisitions = await listDepartmentRequisitions(
      user.id,
      scope,
      status,
    );
    sendOk(res, requisitions);
  } catch (error) {
    next(error);
  }
}

export async function createRequisitionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    await assertHasActiveSignature(user.id);

    const input = createRequisitionSchema.parse(req.body);
    const requisition = await createDraftRequisition(user.id, input);
    sendCreated(res, requisition);
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieves a single requisition with line items, audit events, and signatures.
 */
export async function getRequisitionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const requisition = await getDepartmentRequisitionById(
      user.id,
      String(req.params.id),
    );
    sendOk(res, requisition);
  } catch (error) {
    next(error);
  }
}

/**
 * Creates a new DRAFT requisition for the caller's department.
 */
export async function createDraftHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const input = createRequisitionSchema.parse(req.body);
    const created = await createDraftRequisition(user.id, input);
    sendCreated(res, created);
  } catch (error) {
    next(error);
  }
}

/**
 * Updates header fields (purpose, requiredDate) on a DRAFT or RETURNED requisition.
 */
export async function updateHeaderHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const input = updateRequisitionSchema.parse(req.body);
    const updated = await updateRequisitionHeader(
      user.id,
      String(req.params.id),
      input,
    );
    sendOk(res, updated);
  } catch (error) {
    next(error);
  }
}

/**
 * Replaces line items on a DRAFT or RETURNED requisition.
 */
export async function updateItemsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const input = updateRequisitionItemsSchema.parse(req.body);
    const updated = await updateRequisitionItems(
      user.id,
      String(req.params.id),
      input,
    );
    sendOk(res, updated);
  } catch (error) {
    next(error);
  }
}

/**
 * Copies lines from an existing department requisition into a new DRAFT.
 */
export async function copyRequisitionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    await assertHasActiveSignature(user.id);
    const copied = await copyRequisition(user.id, String(req.params.id));
    sendCreated(res, copied);
  } catch (error) {
    next(error);
  }
}

/**
 * Discards an un-numbered DRAFT requisition.
 */
export async function discardDraftHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    await discardRequisitionDraft(user.id, String(req.params.id));
    sendNoContent(res);
  } catch (error) {
    next(error);
  }
}

/**
 * Staff submits (or resubmits) their requisition for Department Head approval.
 * Requires recent re-authentication.
 */
export async function submitRequisitionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const lastReauthAt = await getSessionReauthTimestamp(user.sessionId);

    const submitted = await submitRequisition({
      req,
      userId: user.id,
      sessionId: user.sessionId,
      lastReauthAt,
      requisitionId: String(req.params.id),
    });
    sendOk(res, submitted);
  } catch (error) {
    next(error);
  }
}

/**
 * Department Head approves a Staff requisition. Requires recent re-authentication.
 */
export async function approveRequisitionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const lastReauthAt = await getSessionReauthTimestamp(user.sessionId);

    const approved = await approveRequisition({
      req,
      headUserId: user.id,
      sessionId: user.sessionId,
      lastReauthAt,
      requisitionId: String(req.params.id),
    });
    sendOk(res, approved);
  } catch (error) {
    next(error);
  }
}

/**
 * Department Head returns a Staff requisition for correction with a mandatory note.
 */
export async function returnRequisitionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const { note } = requisitionActionWithNoteSchema.parse(req.body);
    const returned = await returnRequisition({
      req,
      headUserId: user.id,
      sessionId: user.sessionId,
      requisitionId: String(req.params.id),
      note,
    });
    sendOk(res, returned);
  } catch (error) {
    next(error);
  }
}

/**
 * Department Head rejects a Staff requisition with a mandatory note.
 */
export async function rejectRequisitionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const { note } = requisitionActionWithNoteSchema.parse(req.body);
    const rejected = await rejectRequisition(
      user.id,
      String(req.params.id),
      note,
    );
    sendOk(res, rejected);
  } catch (error) {
    next(error);
  }
}

/**
 * Department Head posts an approved (or Head-owned) requisition to the Stores queue.
 */
export async function postToStoreHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const lastReauthAt = await getSessionReauthTimestamp(req.sessionToken);
    const posted = await postRequisitionToStores({
      req,
      userId: user.id,
      sessionId: user.sessionId,
      lastReauthAt,
      requisitionId: String(req.params.id),
    });
    sendOk(res, posted);
  } catch (error) {
    next(error);
  }
}

/**
 * Department Head recalls a posted requisition before Stores begins processing.
 */
export async function recallRequisitionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = requireUser(req);
    const { note } = requisitionActionWithNoteSchema.parse(req.body);
    const recalled = await recallRequisition(
      user.id,
      String(req.params.id),
      note,
    );
    sendOk(res, recalled);
  } catch (error) {
    next(error);
  }
}
