/**
 * @file Requisition core service for draft creation, line item management,
 * editing, and copying existing requisitions.
 */
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { HttpError, ErrorCode } from "../../../shared/errors/http.errors";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { RequisitionStatus } from "../requisition.statemachine";
import type {
  CreateRequisitionInput,
  UpdateRequisitionInput,
  UpdateRequisitionItemsInput,
} from "../requisition.schema";

/**
 * Creates a new requisition draft for the authenticated user's department.
 * Supports creating an empty draft shell (`items: []`) before adding lines via
 * `PUT /requisitions/:id/items`, or creating a draft directly with item lines.
 *
 * @param {string} userId The ID of the acting user.
 * @param {CreateRequisitionInput} input Requisition purpose, required date, and optional lines.
 * @returns {Promise<object>} The newly created requisition record with normalized items.
 */
export async function createDraftRequisition(
  userId: string,
  input: CreateRequisitionInput,
) {
  // 1. Fetch user department and station
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      departmentId: true,
      stationId: true,
      department: { select: { id: true, headId: true, stationId: true } },
    },
  });

  if (!user || !user.departmentId || !user.department) {
    throw HttpError.badRequest(
      "User is not assigned to any department. Requisitions cannot be created.",
      { code: ErrorCode.INVALID_REFERENCE },
    );
  }

  const stationId = user.department.stationId ?? user.stationId;
  if (!stationId) {
    throw HttpError.badRequest(
      "Please ask an administrator to assign this department to a station.",
      { code: ErrorCode.INVALID_REFERENCE },
    );
  }

  // 2. Derive requisition type
  const isHead = user.department.headId === user.id;
  const requisitionType = isHead ? "DEPARTMENT_HEAD" : "DEPARTMENT_STAFF";

  // 3. Validate items and fetch Units of Measure only when lines are provided
  const lineInputs = input.items ?? [];
  const uomMap = new Map<string, string>();

  if (lineInputs.length > 0) {
    const uniqueItemIds = Array.from(new Set(lineInputs.map((i) => i.itemId)));
    const items = await prisma.item.findMany({
      where: { id: { in: uniqueItemIds }, status: "ACTIVE", deletedAt: null },
      select: { id: true, unitOfMeasureId: true },
    });

    if (items.length !== uniqueItemIds.length) {
      throw HttpError.badRequest(
        "One or more selected items are invalid, inactive, or deleted.",
        { code: ErrorCode.INVALID_REFERENCE },
      );
    }

    for (const item of items) {
      uomMap.set(item.id, item.unitOfMeasureId);
    }
  }

  // 4. Perform creation in a transaction with audit log & event
  return prisma.$transaction(async (tx) => {
    const requisition = await tx.requisition.create({
      data: {
        departmentId: user.departmentId!,
        stationId,
        requestedById: user.id,
        requisitionType,
        status: RequisitionStatus.DRAFT,
        purpose: input.purpose,
        requiredDate: input.requiredDate,
        contentVersion: 1,
        items: {
          create: lineInputs.map((line, index) => ({
            lineNumber: index + 1,
            itemId: line.itemId,
            quantityRequested: new Prisma.Decimal(line.quantity),
            unitOfMeasureId: uomMap.get(line.itemId)!,
            worksOrderNumber: line.worksOrderNumber ?? null,
            remarks: line.remarks ?? null,
          })),
        },
        events: {
          create: {
            action: "CREATED",
            fromStatus: null,
            toStatus: RequisitionStatus.DRAFT,
            actorId: user.id,
            note: "Requisition draft created",
          },
        },
      },
      include: {
        items: {
          orderBy: { lineNumber: "asc" },
          include: { item: true, unitOfMeasure: true },
        },
        events: true,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: user.id,
        actorUsername: user.username,
        action: "CREATE",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisition.id,
        newValues: {
          purpose: input.purpose,
          type: requisitionType,
          itemCount: lineInputs.length,
        },
        result: AuditResult.SUCCESS,
      },
    });

    return {
      ...requisition,
      items: requisition.items.map((line) => ({
        ...line,
        quantityRequested: Number(line.quantityRequested),
        quantityIssued:
          line.quantityIssued !== null ? Number(line.quantityIssued) : null,
      })),
    };
  });
}

/**
 * Updates requisition header details (purpose, required date) while in DRAFT or RETURNED_FOR_CORRECTION.
 * Increments contentVersion.
 *
 * @param {string} userId
 * @param {string} requisitionId
 * @param {UpdateRequisitionInput} input
 * @returns {Promise<object>}
 */
export async function updateRequisitionHeader(
  userId: string,
  requisitionId: string,
  input: UpdateRequisitionInput,
) {
  const requisition = await prisma.requisition.findUnique({
    where: { id: requisitionId },
    select: {
      id: true,
      requestedById: true,
      status: true,
      contentVersion: true,
    },
  });

  if (!requisition) {
    throw HttpError.notFound("Requisition not found.");
  }

  if (requisition.requestedById !== userId) {
    throw HttpError.forbidden("You can only edit your own requisitions.");
  }

  if (
    requisition.status !== RequisitionStatus.DRAFT &&
    requisition.status !== RequisitionStatus.RETURNED_FOR_CORRECTION
  ) {
    throw HttpError.conflict(
      "Requisition can only be edited while in DRAFT or RETURNED_FOR_CORRECTION status.",
      { code: ErrorCode.INVALID_STATUS_TRANSITION },
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        ...(input.purpose ? { purpose: input.purpose } : {}),
        ...(input.requiredDate ? { requiredDate: input.requiredDate } : {}),
        contentVersion: { increment: 1 },
      },
      include: { items: { include: { item: true, unitOfMeasure: true } } },
    });

    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: "UPDATE",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        newValues: { purpose: input.purpose, requiredDate: input.requiredDate },
        result: AuditResult.SUCCESS,
      },
    });

    return updated;
  });
}

/**
 * Replaces all line items on a draft or returned requisition.
 *
 * @param {string} userId
 * @param {string} requisitionId
 * @param {UpdateRequisitionItemsInput} input
 * @returns {Promise<object>}
 */
export async function updateRequisitionItems(
  userId: string,
  requisitionId: string,
  input: UpdateRequisitionItemsInput,
) {
  const requisition = await prisma.requisition.findUnique({
    where: { id: requisitionId },
    select: { id: true, requestedById: true, status: true },
  });

  if (!requisition) throw HttpError.notFound("Requisition not found.");
  if (requisition.requestedById !== userId) {
    throw HttpError.forbidden("You can only edit your own requisitions.");
  }
  if (
    requisition.status !== RequisitionStatus.DRAFT &&
    requisition.status !== RequisitionStatus.RETURNED_FOR_CORRECTION
  ) {
    throw HttpError.conflict(
      "Items can only be modified while in DRAFT or RETURNED_FOR_CORRECTION status.",
      { code: ErrorCode.INVALID_STATUS_TRANSITION },
    );
  }

  const itemIds = input.items.map((i) => i.itemId);
  const items = await prisma.item.findMany({
    where: { id: { in: itemIds }, status: "ACTIVE", deletedAt: null },
    select: { id: true, unitOfMeasureId: true },
  });

  if (items.length !== itemIds.length) {
    throw HttpError.badRequest("One or more selected items are invalid.", {
      code: ErrorCode.INVALID_REFERENCE,
    });
  }

  const uomMap = new Map(items.map((i) => [i.id, i.unitOfMeasureId]));

  return prisma.$transaction(async (tx) => {
    // Delete existing lines and re-create
    await tx.requisitionItem.deleteMany({ where: { requisitionId } });

    const updated = await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        contentVersion: { increment: 1 },
        items: {
          create: input.items.map((line, index) => ({
            lineNumber: index + 1,
            itemId: line.itemId,
            quantityRequested: new Prisma.Decimal(line.quantity),
            unitOfMeasureId: uomMap.get(line.itemId)!,
            worksOrderNumber: line.worksOrderNumber ?? null,
            remarks: line.remarks ?? null,
          })),
        },
      },
      include: { items: { include: { item: true, unitOfMeasure: true } } },
    });

    return updated;
  });
}

/**
 * Copies an existing requisition into a new DRAFT requisition (lines only, never numbers or signatures).
 *
 * @param {string} userId
 * @param {string} sourceRequisitionId
 * @returns {Promise<object>} The new requisition draft.
 */
export async function copyRequisition(
  userId: string,
  sourceRequisitionId: string,
) {
  const source = await prisma.requisition.findUnique({
    where: { id: sourceRequisitionId },
    include: { items: true },
  });

  if (!source) throw HttpError.notFound("Source requisition not found.");

  // Check access: Requester can copy their own, or Head can copy department requisitions
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, departmentId: true, stationId: true },
  });

  if (!user || user.departmentId !== source.departmentId) {
    throw HttpError.forbidden(
      "You do not have permission to copy this requisition.",
    );
  }

  return createDraftRequisition(userId, {
    purpose: `Copy of: ${source.purpose}`,
    requiredDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Default 1 week out
    items: source.items.map((item) => ({
      itemId: item.itemId,
      quantity: Number(item.quantityRequested),
      worksOrderNumber: item.worksOrderNumber,
      remarks: item.remarks,
    })),
  });
}

/**
 * Discards (soft deletes or cancels) an un-numbered draft requisition.
 *
 * @param {string} userId
 * @param {string} requisitionId
 * @returns {Promise<void>}
 */
export async function discardRequisitionDraft(
  userId: string,
  requisitionId: string,
) {
  const requisition = await prisma.requisition.findUnique({
    where: { id: requisitionId },
    select: {
      id: true,
      requestedById: true,
      status: true,
      requisitionNumber: true,
    },
  });

  if (!requisition) throw HttpError.notFound("Requisition not found.");
  if (requisition.requestedById !== userId) {
    throw HttpError.forbidden("You can only discard your own drafts.");
  }
  if (
    requisition.status !== RequisitionStatus.DRAFT ||
    requisition.requisitionNumber !== null
  ) {
    throw HttpError.conflict(
      "Only un-numbered draft requisitions can be discarded.",
      { code: ErrorCode.INVALID_STATUS_TRANSITION },
    );
  }

  return prisma.$transaction(async (tx) => {
    await tx.requisition.update({
      where: { id: requisitionId },
      data: { deletedAt: new Date(), status: RequisitionStatus.CANCELLED },
    });

    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: "DELETE",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        result: AuditResult.SUCCESS,
      },
    });
  });
}
