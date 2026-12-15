/**
 * @file Requisition workflow service managing secure submission, atomic numbering,
 * cryptographic document signing, Head approvals, approve-and-post, head own-post,
 * returns, rejections, recalls, and stores posting.
 */
import type { Request } from "express";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { getRequestMeta, record } from "../../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import {
  RequisitionStatus,
  type RequisitionStatusType,
  assertValidTransition,
} from "../requisition.statemachine";
import { generateDocumentContentHash } from "../signature.hash";
import { prepareSigningContext } from "../signing.guard";

const requisitionWithDetailsArgs = {
  include: {
    items: {
      orderBy: { lineNumber: "asc" as const },
      include: {
        item: {
          select: {
            id: true,
            code: true,
            name: true,
            status: true,
            deletedAt: true,
          },
        },
        unitOfMeasure: {
          select: {
            id: true,
            code: true,
            name: true,
            allowsDecimals: true,
          },
        },
      },
    },
    department: {
      select: {
        id: true,
        code: true,
        name: true,
        headId: true,
        stationId: true,
        station: { select: { id: true, code: true } },
      },
    },
    station: {
      select: {
        id: true,
        code: true,
      },
    },
  },
} satisfies Prisma.RequisitionDefaultArgs;

type RequisitionWithDetails = Prisma.RequisitionGetPayload<{
  include: typeof requisitionWithDetailsArgs.include;
}>;

export interface CanonicalRequisitionInput {
  id: string;
  contentVersion: number;
  departmentId: string;
  requisitionNumber?: string | null;
  purpose: string | null;
  requiredDate: Date | string | null;
  items: Array<{
    itemId: string;
    quantityRequested: Prisma.Decimal | number | string;
    unitOfMeasureId: string;
    worksOrderNumber?: string | null;
    remarks?: string | null;
  }>;
}

/**
 * Builds deterministic canonical payload for SHA-256 content hashing.
 *
 * @param {CanonicalRequisitionInput} requisition
 * @returns {object}
 */
export function buildCanonicalRequisitionPayload(
  requisition: CanonicalRequisitionInput,
) {
  return {
    id: requisition.id,
    contentVersion: requisition.contentVersion,
    departmentId: requisition.departmentId,
    purpose: requisition.purpose,
    requiredDate: requisition.requiredDate
      ? new Date(requisition.requiredDate).toISOString().split("T")[0]
      : null,
    items: requisition.items
      .map((item) => ({
        itemId: item.itemId,
        quantityRequested: Number(item.quantityRequested),
        unitOfMeasureId: item.unitOfMeasureId,
        worksOrderNumber: item.worksOrderNumber ?? null,
        remarks: item.remarks ?? null,
      }))
      .sort((a, b) => a.itemId.localeCompare(b.itemId)),
  };
}

/**
 * Locks a requisition row inside a transaction using `FOR UPDATE` so concurrent
 * mutations see committed/locked state and cannot race on stale reads.
 *
 * @param {Prisma.TransactionClient} tx
 * @param {string} requisitionId
 * @returns {Promise<RequisitionWithDetails>}
 */
async function lockAndFetchRequisition(
  tx: Prisma.TransactionClient,
  requisitionId: string,
): Promise<RequisitionWithDetails> {
  const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM requisitions WHERE id = ${requisitionId}::uuid FOR UPDATE
  `;

  if (lockedRows.length === 0) {
    throw HttpError.notFound("Requisition not found.");
  }

  const reqRecord = await tx.requisition.findUnique({
    where: { id: requisitionId },
    ...requisitionWithDetailsArgs,
  });

  if (!reqRecord || reqRecord.deletedAt) {
    throw HttpError.notFound("Requisition not found.");
  }

  return reqRecord;
}

/**
 * Atomically allocates the next document number for a station and year without gaps,
 * retrying on unique-constraint races when a new year's sequence row is first created.
 *
 * @param {Prisma.TransactionClient} tx
 * @param {"REQUISITION" | "SIV"} documentType
 * @param {string} stationId
 * @param {number} year
 * @param {string} stationCode
 * @returns {Promise<string>}
 */
export async function allocateDocumentNumber(
  tx: Prisma.TransactionClient,
  documentType: "REQUISITION" | "SIV",
  stationId: string,
  year: number,
  stationCode: string,
): Promise<string> {
  const maxAttempts = 5;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const sequence = await tx.documentSequence.upsert({
        where: {
          documentType_stationId_year: { documentType, stationId, year },
        },
        update: { lastNumber: { increment: 1 } },
        create: { documentType, stationId, year, lastNumber: 1 },
        select: { lastNumber: true },
      });

      const paddedNum = String(sequence.lastNumber).padStart(
        documentType === "REQUISITION" ? 6 : 7,
        "0",
      );
      return documentType === "REQUISITION"
        ? `REQ-${stationCode}-${year}-${paddedNum}`
        : `SIV-${year}-${paddedNum}`;
    } catch (error: unknown) {
      const isUniqueConflict =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002";
      if (!isUniqueConflict || attempt === maxAttempts) {
        throw error;
      }
    }
  }

  throw HttpError.conflict("Unable to allocate document number.", {
    code: ErrorCode.TRANSACTION_CONFLICT,
  });
}

/**
 * Fetches active, non-deleted storekeepers at a station.
 *
 * @param {Prisma.TransactionClient} tx
 * @param {string} stationId
 * @returns {Promise<Array<{ id: string }>>}
 */
async function findActiveStationStorekeepers(
  tx: Prisma.TransactionClient,
  stationId: string,
): Promise<Array<{ id: string }>> {
  return tx.user.findMany({
    where: {
      stationId,
      status: "ACTIVE",
      deletedAt: null,
      userRoles: {
        some: {
          status: "ACTIVE",
          role: { code: { in: ["STORE_KEEPER", "SENIOR_STORE_KEEPER"] } },
        },
      },
    },
    select: { id: true },
  });
}

function validateSubmissionFields(reqRecord: RequisitionWithDetails): void {
  if (!reqRecord.purpose || reqRecord.purpose.trim().length < 3) {
    throw HttpError.badRequest(
      "A requisition purpose is required before submission.",
    );
  }
  if (!reqRecord.requiredDate) {
    throw HttpError.badRequest(
      "A required date is required before submission.",
    );
  }
  if (!reqRecord.items || reqRecord.items.length === 0) {
    throw HttpError.badRequest(
      "Requisition must contain at least one item line.",
    );
  }
  const hasInactiveOrDeletedItem = reqRecord.items.some(
    (line) => line.item.status !== "ACTIVE" || line.item.deletedAt !== null,
  );
  if (hasInactiveOrDeletedItem) {
    throw HttpError.badRequest(
      "One or more requisition items are inactive or no longer available.",
      { code: ErrorCode.INVALID_REFERENCE },
    );
  }
}

/**
 * Submits a Staff requisition (`DEPARTMENT_STAFF`) for department head approval.
 */
export async function submitRequisition(params: {
  req?: Request;
  userId: string;
  sessionId: string;
  lastReauthAt: Date | null | undefined;
  requisitionId: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const { req, userId, sessionId, lastReauthAt, requisitionId } = params;
  const meta = req
    ? getRequestMeta(req)
    : {
        actorId: userId,
        actorUsername: null,
        sessionId,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        requestId: undefined,
      };

  return prisma.$transaction(async (tx) => {
    const reqRecord = await lockAndFetchRequisition(tx, requisitionId);

    if (reqRecord.requestedById !== userId) {
      throw HttpError.forbidden("You can only submit your own requisitions.");
    }

    if (reqRecord.requisitionType !== "DEPARTMENT_STAFF") {
      throw HttpError.badRequest(
        "Department Head requisitions must be posted directly rather than submitted for departmental approval.",
        { code: ErrorCode.INVALID_STATUS_TRANSITION },
      );
    }

    assertValidTransition(
      reqRecord.status as RequisitionStatusType,
      RequisitionStatus.PENDING_DEPARTMENTAL_APPROVAL,
    );

    validateSubmissionFields(reqRecord);

    if (!reqRecord.department.headId) {
      throw HttpError.badRequest(
        "This department has no Department Head. Please ask an administrator to assign one.",
        { code: ErrorCode.INVALID_REFERENCE },
      );
    }

    const currentYear = new Date().getFullYear();
    const stationCode = reqRecord.station.code;
    const requisitionNumber =
      reqRecord.requisitionNumber ??
      (await allocateDocumentNumber(
        tx,
        "REQUISITION",
        reqRecord.stationId,
        currentYear,
        stationCode,
      ));

    const signing = await prepareSigningContext({
      tx,
      signerId: userId,
      lastReauthAt,
      canonicalPayload: buildCanonicalRequisitionPayload({
        ...reqRecord,
        requisitionNumber,
      }),
    });

    await tx.documentSignature.create({
      data: {
        capacity: "REQUESTER",
        requisitionId,
        signerId: userId,
        signerNameSnapshot: signing.signerNameSnapshot,
        signerRankSnapshot: signing.signerRankSnapshot,
        signatureImageId: signing.signatureImageId,
        contentHash: signing.contentHash,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        sessionId,
      },
    });

    const submittedAt = new Date();
    const updated = await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        status: RequisitionStatus.PENDING_DEPARTMENTAL_APPROVAL,
        requisitionNumber,
        submittedAt,
      },
      include: { items: { include: { item: true, unitOfMeasure: true } } },
    });

    await tx.requisitionEvent.create({
      data: {
        requisitionId,
        action: "SUBMITTED",
        fromStatus: reqRecord.status,
        toStatus: RequisitionStatus.PENDING_DEPARTMENTAL_APPROVAL,
        actorId: userId,
        note: "Submitted for departmental approval",
      },
    });

    await record(
      {
        ...meta,
        actorId: userId,
        sessionId,
        action: "requisition.submit",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        oldValues: { status: reqRecord.status },
        newValues: {
          status: RequisitionStatus.PENDING_DEPARTMENTAL_APPROVAL,
          requisitionNumber,
          contentVersion: reqRecord.contentVersion,
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    await tx.notification.create({
      data: {
        userId: reqRecord.department.headId,
        type: "REQUISITION_AWAITING_APPROVAL",
        title: "New Requisition Awaiting Approval",
        body: `Requisition ${requisitionNumber} has been submitted for your approval.`,
        linkPath: `/department/requisitions/${requisitionId}`,
        recordType: "Requisition",
        recordId: requisitionId,
      },
    });

    return updated;
  });
}

/**
 * Department Head approves a Staff requisition (`APPROVED_BY_DEPARTMENT_HEAD`).
 */
export async function approveRequisition(params: {
  req?: Request;
  headUserId: string;
  sessionId: string;
  lastReauthAt: Date | null | undefined;
  requisitionId: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const { req, headUserId, sessionId, lastReauthAt, requisitionId } = params;
  const meta = req
    ? getRequestMeta(req)
    : {
        actorId: headUserId,
        actorUsername: null,
        sessionId,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        requestId: undefined,
      };

  return prisma.$transaction(async (tx) => {
    const reqRecord = await lockAndFetchRequisition(tx, requisitionId);

    if (reqRecord.department.headId !== headUserId) {
      throw HttpError.forbidden(
        "Only the designated Department Head can approve this requisition.",
      );
    }
    if (reqRecord.requestedById === headUserId) {
      throw HttpError.forbidden(
        "Separation of duties: You cannot approve your own requisition.",
        ErrorCode.SEPARATION_OF_DUTIES,
      );
    }

    assertValidTransition(
      reqRecord.status as RequisitionStatusType,
      RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD,
    );

    const signing = await prepareSigningContext({
      tx,
      signerId: headUserId,
      lastReauthAt,
      canonicalPayload: buildCanonicalRequisitionPayload(reqRecord),
    });

    await tx.documentSignature.create({
      data: {
        capacity: "DEPARTMENT_HEAD_APPROVER",
        requisitionId,
        signerId: headUserId,
        signerNameSnapshot: signing.signerNameSnapshot,
        signerRankSnapshot: signing.signerRankSnapshot,
        signatureImageId: signing.signatureImageId,
        contentHash: signing.contentHash,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        sessionId,
      },
    });

    const approvedAt = new Date();
    const updated = await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        status: RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD,
        approvedById: headUserId,
        approvedAt,
      },
    });

    await tx.requisitionEvent.create({
      data: {
        requisitionId,
        action: "APPROVED",
        fromStatus: reqRecord.status,
        toStatus: RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD,
        actorId: headUserId,
        note: "Approved by Department Head",
      },
    });

    await record(
      {
        ...meta,
        actorId: headUserId,
        sessionId,
        action: "requisition.approve",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        oldValues: { status: reqRecord.status },
        newValues: {
          status: RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD,
          approvedById: headUserId,
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    await tx.notification.create({
      data: {
        userId: reqRecord.requestedById,
        type: "REQUISITION_APPROVED",
        title: "Requisition Approved",
        body: `Your requisition ${reqRecord.requisitionNumber ?? requisitionId} has been approved by the Department Head.`,
        linkPath: `/department/requisitions/${requisitionId}`,
        recordType: "Requisition",
        recordId: requisitionId,
      },
    });

    return updated;
  });
}

/**
 * Atomically approves a pending departmental requisition AND posts it to Stores
 * in a single transaction, verifying the requester's live signature content hash.
 */
export async function approveAndPostRequisition(params: {
  req?: Request;
  headUserId: string;
  sessionId: string;
  lastReauthAt: Date | null | undefined;
  requisitionId: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const { req, headUserId, sessionId, lastReauthAt, requisitionId } = params;
  const meta = req
    ? getRequestMeta(req)
    : {
        actorId: headUserId,
        actorUsername: null,
        sessionId,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        requestId: undefined,
      };

  return prisma.$transaction(async (tx) => {
    const reqRecord = await lockAndFetchRequisition(tx, requisitionId);

    if (reqRecord.status !== RequisitionStatus.PENDING_DEPARTMENTAL_APPROVAL) {
      throw HttpError.conflict(
        `Requisition must be in PENDING_DEPARTMENTAL_APPROVAL to approve and post (current: ${reqRecord.status}).`,
        { code: ErrorCode.INVALID_STATUS_TRANSITION },
      );
    }

    if (reqRecord.department.headId !== headUserId) {
      throw HttpError.forbidden(
        "Only the designated Department Head can approve and post this requisition.",
      );
    }

    if (reqRecord.requestedById === headUserId) {
      throw HttpError.forbidden(
        "Separation of duties: You cannot approve your own requisition.",
        ErrorCode.SEPARATION_OF_DUTIES,
      );
    }

    const currentCanonicalHash = generateDocumentContentHash(
      buildCanonicalRequisitionPayload(reqRecord),
    );

    const liveRequesterSig = await tx.documentSignature.findFirst({
      where: {
        requisitionId,
        capacity: "REQUESTER",
        voidedAt: null,
      },
      orderBy: { signedAt: "desc" },
      select: { id: true, contentHash: true },
    });

    if (
      !liveRequesterSig ||
      liveRequesterSig.contentHash !== currentCanonicalHash
    ) {
      throw HttpError.conflict(
        "Requisition content has changed since the requester signed it. Return it for re-signing before approving.",
        { code: ErrorCode.CONFLICT },
      );
    }

    const signing = await prepareSigningContext({
      tx,
      signerId: headUserId,
      lastReauthAt,
      canonicalPayload: buildCanonicalRequisitionPayload(reqRecord),
    });

    await tx.documentSignature.create({
      data: {
        capacity: "DEPARTMENT_HEAD_APPROVER",
        requisitionId,
        signerId: headUserId,
        signerNameSnapshot: signing.signerNameSnapshot,
        signerRankSnapshot: signing.signerRankSnapshot,
        signatureImageId: signing.signatureImageId,
        contentHash: signing.contentHash,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        sessionId,
      },
    });

    const approvedAt = new Date();
    assertValidTransition(
      RequisitionStatus.PENDING_DEPARTMENTAL_APPROVAL,
      RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD,
    );
    await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        status: RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD,
        approvedById: headUserId,
        approvedAt,
      },
    });

    const postedToStoresAt = new Date();
    assertValidTransition(
      RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD,
      RequisitionStatus.PENDING_STORES_VERIFICATION,
    );
    const updated = await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        status: RequisitionStatus.PENDING_STORES_VERIFICATION,
        postedToStoresAt,
      },
      include: { items: { include: { item: true, unitOfMeasure: true } } },
    });

    await tx.requisitionEvent.create({
      data: {
        requisitionId,
        action: "APPROVED",
        fromStatus: RequisitionStatus.PENDING_DEPARTMENTAL_APPROVAL,
        toStatus: RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD,
        actorId: headUserId,
        note: "Approved by Department Head",
      },
    });

    await tx.requisitionEvent.create({
      data: {
        requisitionId,
        action: "POSTED_TO_STORES",
        fromStatus: RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD,
        toStatus: RequisitionStatus.PENDING_STORES_VERIFICATION,
        actorId: headUserId,
        note: "Posted to Stores queue",
      },
    });

    await record(
      {
        ...meta,
        actorId: headUserId,
        sessionId,
        action: "requisition.approve",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        oldValues: { status: RequisitionStatus.PENDING_DEPARTMENTAL_APPROVAL },
        newValues: {
          status: RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD,
          approvedById: headUserId,
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    await record(
      {
        ...meta,
        actorId: headUserId,
        sessionId,
        action: "requisition.post",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        oldValues: { status: RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD },
        newValues: {
          status: RequisitionStatus.PENDING_STORES_VERIFICATION,
          postedToStoresAt: postedToStoresAt.toISOString(),
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    await tx.notification.create({
      data: {
        userId: reqRecord.requestedById,
        type: "REQUISITION_APPROVED_AND_POSTED",
        title: "Requisition Approved & Posted to Stores",
        body: `Your requisition ${reqRecord.requisitionNumber ?? requisitionId} was approved and posted to Stores.`,
        linkPath: `/department/requisitions/${requisitionId}`,
        recordType: "Requisition",
        recordId: requisitionId,
      },
    });

    const storekeepers = await findActiveStationStorekeepers(
      tx,
      reqRecord.stationId,
    );
    if (storekeepers.length > 0) {
      await tx.notification.createMany({
        data: storekeepers.map((sk) => ({
          userId: sk.id,
          type: "REQUISITION_POSTED_TO_STORES",
          title: "New Requisition in Stores Queue",
          body: `Requisition ${reqRecord.requisitionNumber ?? requisitionId} is ready for processing.`,
          linkPath: `/stores/requisitions/${requisitionId}`,
          recordType: "Requisition",
          recordId: requisitionId,
        })),
      });
    }

    return updated;
  });
}

/**
 * Department Head returns a requisition for correction (note required).
 */
export async function returnRequisition(params: {
  req?: Request;
  headUserId: string;
  sessionId?: string;
  requisitionId: string;
  note: string;
}) {
  const { req, headUserId, requisitionId, note } = params;
  const trimmedNote = note.trim();
  if (!trimmedNote) {
    throw HttpError.badRequest(
      "A return note is required when returning a requisition for correction.",
    );
  }

  const meta = req
    ? getRequestMeta(req)
    : {
        actorId: headUserId,
        actorUsername: null,
        sessionId: params.sessionId ?? null,
        ipAddress: undefined,
        userAgent: undefined,
        requestId: undefined,
      };

  return prisma.$transaction(async (tx) => {
    const reqRecord = await lockAndFetchRequisition(tx, requisitionId);

    if (reqRecord.department.headId !== headUserId) {
      throw HttpError.forbidden(
        "Only the Department Head can return this requisition.",
      );
    }

    assertValidTransition(
      reqRecord.status as RequisitionStatusType,
      RequisitionStatus.RETURNED_FOR_CORRECTION,
    );

    await tx.documentSignature.updateMany({
      where: { requisitionId, capacity: "REQUESTER", voidedAt: null },
      data: {
        voidedAt: new Date(),
        voidedReason: `Returned for correction: ${trimmedNote}`,
      },
    });

    const updated = await tx.requisition.update({
      where: { id: requisitionId },
      data: { status: RequisitionStatus.RETURNED_FOR_CORRECTION },
    });

    await tx.requisitionEvent.create({
      data: {
        requisitionId,
        action: "RETURNED",
        fromStatus: reqRecord.status,
        toStatus: RequisitionStatus.RETURNED_FOR_CORRECTION,
        actorId: headUserId,
        note: trimmedNote,
      },
    });

    await record(
      {
        ...meta,
        actorId: headUserId,
        action: "requisition.return",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        oldValues: { status: reqRecord.status },
        newValues: {
          status: RequisitionStatus.RETURNED_FOR_CORRECTION,
          note: trimmedNote,
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    await tx.notification.create({
      data: {
        userId: reqRecord.requestedById,
        type: "REQUISITION_RETURNED",
        title: "Requisition Returned for Correction",
        body: `Your requisition ${reqRecord.requisitionNumber ?? requisitionId} was returned: ${trimmedNote}`,
        linkPath: `/department/requisitions/${requisitionId}`,
        recordType: "Requisition",
        recordId: requisitionId,
      },
    });

    return updated;
  });
}

/**
 * Department Head rejects a pending departmental requisition (reason required).
 */
export async function rejectRequisition(params: {
  req?: Request;
  headUserId: string;
  sessionId?: string;
  requisitionId: string;
  reason: string;
}) {
  const { req, headUserId, requisitionId, reason } = params;
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    throw HttpError.badRequest(
      "A rejection reason is required when rejecting a requisition.",
    );
  }

  const meta = req
    ? getRequestMeta(req)
    : {
        actorId: headUserId,
        actorUsername: null,
        sessionId: params.sessionId ?? null,
        ipAddress: undefined,
        userAgent: undefined,
        requestId: undefined,
      };

  return prisma.$transaction(async (tx) => {
    const reqRecord = await lockAndFetchRequisition(tx, requisitionId);

    if (reqRecord.department.headId !== headUserId) {
      throw HttpError.forbidden(
        "Only the Department Head can reject this requisition.",
      );
    }

    assertValidTransition(
      reqRecord.status as RequisitionStatusType,
      RequisitionStatus.REJECTED_BY_DEPARTMENT_HEAD,
    );

    const updated = await tx.requisition.update({
      where: { id: requisitionId },
      data: { status: RequisitionStatus.REJECTED_BY_DEPARTMENT_HEAD },
    });

    await tx.requisitionEvent.create({
      data: {
        requisitionId,
        action: "REJECTED",
        fromStatus: reqRecord.status,
        toStatus: RequisitionStatus.REJECTED_BY_DEPARTMENT_HEAD,
        actorId: headUserId,
        note: trimmedReason,
      },
    });

    await record(
      {
        ...meta,
        actorId: headUserId,
        action: "requisition.reject",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        oldValues: { status: reqRecord.status },
        newValues: {
          status: RequisitionStatus.REJECTED_BY_DEPARTMENT_HEAD,
          reason: trimmedReason,
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    await tx.notification.create({
      data: {
        userId: reqRecord.requestedById,
        type: "REQUISITION_REJECTED",
        title: "Requisition Rejected",
        body: `Your requisition ${reqRecord.requisitionNumber ?? requisitionId} was rejected: ${trimmedReason}`,
        linkPath: `/department/requisitions/${requisitionId}`,
        recordType: "Requisition",
        recordId: requisitionId,
      },
    });

    return updated;
  });
}

/**
 * Posts an approved Staff requisition OR a Department Head's own DRAFT requisition
 * to Stores (`PENDING_STORES_VERIFICATION`).
 * For `DEPARTMENT_HEAD` own requisitions: requires caller to be the department head
 * and requester, enforces re-auth & signature image, allocates `requisitionNumber`,
 * records `REQUESTER` signature, sets `submittedAt` and `postedToStoresAt`, records
 * `POSTED_TO_STORES` event, audits `requisition.post`, and notifies active storekeepers.
 */
export async function postRequisitionToStores(params: {
  req?: Request;
  userId: string;
  sessionId?: string;
  lastReauthAt?: Date | null;
  requisitionId: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const { req, userId, lastReauthAt, requisitionId } = params;
  const sessionId = params.sessionId ?? "00000000-0000-0000-0000-000000000000";
  const meta = req
    ? getRequestMeta(req)
    : {
        actorId: userId,
        actorUsername: null,
        sessionId: params.sessionId ?? null,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        requestId: undefined,
      };

  return prisma.$transaction(async (tx) => {
    const reqRecord = await lockAndFetchRequisition(tx, requisitionId);

    const isHead = reqRecord.department.headId === userId;
    if (!isHead) {
      throw HttpError.forbidden(
        "Only the Department Head can post requisitions to Stores.",
      );
    }

    const targetStatus = RequisitionStatus.PENDING_STORES_VERIFICATION;
    assertValidTransition(
      reqRecord.status as RequisitionStatusType,
      targetStatus,
    );

    const isHeadOwnDraft =
      reqRecord.requisitionType === "DEPARTMENT_HEAD" &&
      reqRecord.status === RequisitionStatus.DRAFT;

    let requisitionNumber = reqRecord.requisitionNumber;
    let submittedAt = reqRecord.submittedAt;

    if (isHeadOwnDraft) {
      if (reqRecord.requestedById !== userId) {
        throw HttpError.forbidden(
          "Only the requesting Department Head can post their own draft requisition.",
        );
      }

      validateSubmissionFields(reqRecord);

      requisitionNumber =
        requisitionNumber ??
        (await allocateDocumentNumber(
          tx,
          "REQUISITION",
          reqRecord.stationId,
          new Date().getFullYear(),
          reqRecord.station.code,
        ));

      const signing = await prepareSigningContext({
        tx,
        signerId: userId,
        lastReauthAt,
        canonicalPayload: buildCanonicalRequisitionPayload({
          ...reqRecord,
          requisitionNumber,
        }),
      });

      await tx.documentSignature.create({
        data: {
          capacity: "REQUESTER",
          requisitionId,
          signerId: userId,
          signerNameSnapshot: signing.signerNameSnapshot,
          signerRankSnapshot: signing.signerRankSnapshot,
          signatureImageId: signing.signatureImageId,
          contentHash: signing.contentHash,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          sessionId,
        },
      });

      submittedAt = submittedAt ?? new Date();
    }

    const postedToStoresAt = new Date();
    const updated = await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        status: targetStatus,
        ...(requisitionNumber ? { requisitionNumber } : {}),
        ...(submittedAt ? { submittedAt } : {}),
        postedToStoresAt,
      },
      include: { items: { include: { item: true, unitOfMeasure: true } } },
    });

    await tx.requisitionEvent.create({
      data: {
        requisitionId,
        action: "POSTED_TO_STORES",
        fromStatus: reqRecord.status,
        toStatus: targetStatus,
        actorId: userId,
        note: "Posted to Stores queue",
      },
    });

    await record(
      {
        ...meta,
        actorId: userId,
        sessionId: params.sessionId ?? null,
        action: "requisition.post",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        oldValues: { status: reqRecord.status },
        newValues: {
          status: targetStatus,
          requisitionNumber: updated.requisitionNumber,
          postedToStoresAt: postedToStoresAt.toISOString(),
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    const storekeepers = await findActiveStationStorekeepers(
      tx,
      reqRecord.stationId,
    );
    if (storekeepers.length > 0) {
      await tx.notification.createMany({
        data: storekeepers.map((sk) => ({
          userId: sk.id,
          type: "REQUISITION_POSTED_TO_STORES",
          title: "New Requisition in Stores Queue",
          body: `Requisition ${updated.requisitionNumber ?? requisitionId} is ready for processing.`,
          linkPath: `/stores/requisitions/${requisitionId}`,
          recordType: "Requisition",
          recordId: requisitionId,
        })),
      });
    }

    return updated;
  });
}

/**
 * Recalls a requisition from `PENDING_STORES_VERIFICATION` before a Storekeeper
 * has opened/started processing it.
 */
export async function recallRequisition(params: {
  req?: Request;
  headUserId: string;
  sessionId?: string;
  requisitionId: string;
  note: string;
}) {
  const { req, headUserId, requisitionId, note } = params;
  const trimmedNote = note.trim();
  if (!trimmedNote) {
    throw HttpError.badRequest("A recall note is required.");
  }

  const meta = req
    ? getRequestMeta(req)
    : {
        actorId: headUserId,
        actorUsername: null,
        sessionId: params.sessionId ?? null,
        ipAddress: undefined,
        userAgent: undefined,
        requestId: undefined,
      };

  return prisma.$transaction(async (tx) => {
    const reqRecord = await lockAndFetchRequisition(tx, requisitionId);

    if (reqRecord.department.headId !== headUserId) {
      throw HttpError.forbidden(
        "Only the Department Head can recall a requisition from Stores.",
      );
    }

    if (reqRecord.status !== RequisitionStatus.PENDING_STORES_VERIFICATION) {
      throw HttpError.conflict(
        "Only requisitions in PENDING_STORES_VERIFICATION can be recalled.",
        { code: ErrorCode.INVALID_STATUS_TRANSITION },
      );
    }

    if (reqRecord.processingStartedAt !== null) {
      throw HttpError.conflict(
        "Requisition has already been opened by Stores and cannot be recalled.",
        { code: ErrorCode.CONFLICT },
      );
    }

    const targetStatus =
      reqRecord.requisitionType === "DEPARTMENT_HEAD"
        ? RequisitionStatus.DRAFT
        : RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD;

    assertValidTransition(
      RequisitionStatus.PENDING_STORES_VERIFICATION,
      targetStatus,
    );

    if (targetStatus === RequisitionStatus.DRAFT) {
      await tx.documentSignature.updateMany({
        where: { requisitionId, voidedAt: null },
        data: {
          voidedAt: new Date(),
          voidedReason: `Recalled from Stores: ${trimmedNote}`,
        },
      });
    }

    const updated = await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        status: targetStatus,
        postedToStoresAt: null,
      },
    });

    await tx.requisitionEvent.create({
      data: {
        requisitionId,
        action: "RECALLED",
        fromStatus: RequisitionStatus.PENDING_STORES_VERIFICATION,
        toStatus: targetStatus,
        actorId: headUserId,
        note: trimmedNote,
      },
    });

    await record(
      {
        ...meta,
        actorId: headUserId,
        action: "requisition.recall",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        oldValues: { status: RequisitionStatus.PENDING_STORES_VERIFICATION },
        newValues: { status: targetStatus, note: trimmedNote },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return updated;
  });
}
