/**
 * @file Requisition workflow service managing secure submission, atomic numbering,
 * cryptographic document signing, Head approvals, returns, rejections, and stores posting.
 */
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { HttpError, ErrorCode } from "../../../shared/errors/http.errors";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import {
  RequisitionStatus,
  assertValidTransition,
} from "../requisition.statemachine";
import { generateDocumentContentHash } from "../signature.hash";

const REAUTH_MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Asserts that the session was re-authenticated recently enough to sign documents.
 *
 * @param {Date | null | undefined} lastReauthAt
 * @throws {HttpError} 401 when re-authentication is required.
 */
function assertReauthRecent(lastReauthAt: Date | null | undefined): void {
  if (
    !lastReauthAt ||
    Date.now() - new Date(lastReauthAt).getTime() > REAUTH_MAX_AGE_MS
  ) {
    throw HttpError.unauthorized(
      "Re-authentication required to sign documents.",
      ErrorCode.REAUTH_REQUIRED,
    );
  }
}

/**
 * Atomically allocates the next document number for a station and year without gaps.
 *
 * @param {Prisma.TransactionClient} tx
 * @param {"REQUISITION" | "SIV"} documentType
 * @param {string} stationId
 * @param {number} year
 * @returns {Promise<string>} Formatted document number e.g., REQ-GARO-2026-000001
 */
async function allocateDocumentNumber(
  tx: Prisma.TransactionClient,
  documentType: "REQUISITION" | "SIV",
  stationId: string,
  year: number,
  stationCode: string,
): Promise<string> {
  const sequence = await tx.documentSequence.upsert({
    where: {
      documentType_stationId_year: { documentType, stationId, year },
    },
    update: { lastNumber: { increment: 1 } },
    create: { documentType, stationId, year, lastNumber: 1 },
  });

  const paddedNum = String(sequence.lastNumber).padStart(
    documentType === "REQUISITION" ? 6 : 7,
    "0",
  );
  return documentType === "REQUISITION"
    ? `REQ-${stationCode}-${year}-${paddedNum}`
    : `SIV-${year}-${paddedNum}`;
}

/**
 * Builds canonical document data for SHA-256 content hashing.
 */
function buildCanonicalRequisitionPayload(requisition: any) {
  return {
    id: requisition.id,
    contentVersion: requisition.contentVersion,
    departmentId: requisition.departmentId,
    purpose: requisition.purpose,
    requiredDate: requisition.requiredDate
      ? new Date(requisition.requiredDate).toISOString().split("T")[0]
      : null,
    items: requisition.items
      .map((item: any) => ({
        itemId: item.itemId,
        quantityRequested: Number(item.quantityRequested),
        unitOfMeasureId: item.unitOfMeasureId,
        worksOrderNumber: item.worksOrderNumber ?? null,
        remarks: item.remarks ?? null,
      }))
      .sort((a: any, b: any) => a.itemId.localeCompare(b.itemId)),
  };
}

/**
 * Submits a Staff requisition for department head approval.
 */
export async function submitRequisition(
  userId: string,
  sessionId: string,
  lastReauthAt: Date | null,
  requisitionId: string,
  ipAddress?: string,
  userAgent?: string,
) {
  assertReauthRecent(lastReauthAt);

  const reqRecord = await prisma.requisition.findUnique({
    where: { id: requisitionId },
    include: {
      items: true,
      department: {
        select: { id: true, headId: true, station: { select: { code: true } } },
      },
      station: { select: { code: true } },
    },
  });

  if (!reqRecord) throw HttpError.notFound("Requisition not found.");
  if (reqRecord.requestedById !== userId) {
    throw HttpError.forbidden("You can only submit your own requisitions.");
  }

  assertValidTransition(
    reqRecord.status as any,
    RequisitionStatus.PENDING_DEPARTMENTAL_APPROVAL,
  );

  if (!reqRecord.department.headId) {
    throw HttpError.badRequest(
      "This department has no Department Head. Please ask an administrator to assign one.",
      { code: ErrorCode.INVALID_REFERENCE },
    );
  }

  const currentYear = new Date().getFullYear();
  const stationCode = reqRecord.station.code;

  return prisma.$transaction(async (tx) => {
    // 1. Allocate number if first submission
    const requisitionNumber =
      reqRecord.requisitionNumber ??
      (await allocateDocumentNumber(
        tx,
        "REQUISITION",
        reqRecord.stationId,
        currentYear,
        stationCode,
      ));

    // 2. Generate canonical content hash & create DocumentSignature
    const canonicalPayload = buildCanonicalRequisitionPayload({
      ...reqRecord,
      requisitionNumber,
    });
    const contentHash = generateDocumentContentHash(canonicalPayload);

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        fullName: true,
        rank: true,
        signatureImages: { where: { isActive: true }, take: 1 },
      },
    });

    await tx.documentSignature.create({
      data: {
        capacity: "REQUESTER",
        requisitionId,
        signerId: userId,
        signerNameSnapshot: user?.fullName ?? "Unknown",
        signerRankSnapshot: user?.rank ?? null,
        signatureImageId: user?.signatureImages[0]?.id ?? null,
        contentHash,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
        sessionId,
      },
    });

    // 3. Update requisition status
    const updated = await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        status: RequisitionStatus.PENDING_DEPARTMENTAL_APPROVAL,
        requisitionNumber,
        submittedAt: new Date(),
      },
      include: { items: { include: { item: true, unitOfMeasure: true } } },
    });

    // 4. Record event & audit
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

    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: "SUBMIT",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        newValues: {
          status: RequisitionStatus.PENDING_DEPARTMENTAL_APPROVAL,
          requisitionNumber,
        },
        result: AuditResult.SUCCESS,
      },
    });

    // 5. Notify Department Head
    await tx.notification.create({
      data: {
        userId: reqRecord.department.headId!,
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
 * Department Head approves a Staff requisition.
 */
export async function approveRequisition(
  headUserId: string,
  sessionId: string,
  lastReauthAt: Date | null,
  requisitionId: string,
  ipAddress?: string,
  userAgent?: string,
) {
  assertReauthRecent(lastReauthAt);

  const reqRecord = await prisma.requisition.findUnique({
    where: { id: requisitionId },
    include: { department: true, items: true },
  });

  if (!reqRecord) throw HttpError.notFound("Requisition not found.");
  if (reqRecord.department.headId !== headUserId) {
    throw HttpError.forbidden(
      "Only the designated Department Head can approve this requisition.",
    );
  }
  if (reqRecord.requestedById === headUserId) {
    throw HttpError.forbidden(
      "Separation of duties: You cannot approve your own requisition.",
    );
  }

  assertValidTransition(
    reqRecord.status as any,
    RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD,
  );

  const canonicalPayload = buildCanonicalRequisitionPayload(reqRecord);
  const contentHash = generateDocumentContentHash(canonicalPayload);

  const headUser = await prisma.user.findUnique({
    where: { id: headUserId },
    select: {
      fullName: true,
      rank: true,
      signatureImages: { where: { isActive: true }, take: 1 },
    },
  });

  return prisma.$transaction(async (tx) => {
    await tx.documentSignature.create({
      data: {
        capacity: "DEPARTMENT_HEAD_APPROVER",
        requisitionId,
        signerId: headUserId,
        signerNameSnapshot: headUser?.fullName ?? "Unknown",
        signerRankSnapshot: headUser?.rank ?? null,
        signatureImageId: headUser?.signatureImages[0]?.id ?? null,
        contentHash,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
        sessionId,
      },
    });

    const updated = await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        status: RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD,
        approvedById: headUserId,
        approvedAt: new Date(),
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

    await tx.notification.create({
      data: {
        userId: reqRecord.requestedById,
        type: "REQUISITION_APPROVED",
        title: "Requisition Approved",
        body: `Your requisition ${reqRecord.requisitionNumber} has been approved by the Department Head.`,
        linkPath: `/department/requisitions/${requisitionId}`,
        recordType: "Requisition",
        recordId: requisitionId,
      },
    });

    return updated;
  });
}

/**
 * Department Head returns a requisition for correction.
 */
export async function returnRequisition(
  headUserId: string,
  requisitionId: string,
  note: string,
) {
  const reqRecord = await prisma.requisition.findUnique({
    where: { id: requisitionId },
    include: { department: true },
  });

  if (!reqRecord) throw HttpError.notFound("Requisition not found.");
  if (reqRecord.department.headId !== headUserId) {
    throw HttpError.forbidden(
      "Only the Department Head can return this requisition.",
    );
  }

  assertValidTransition(
    reqRecord.status as any,
    RequisitionStatus.RETURNED_FOR_CORRECTION,
  );

  return prisma.$transaction(async (tx) => {
    // Void live requester signature
    await tx.documentSignature.updateMany({
      where: { requisitionId, capacity: "REQUESTER", voidedAt: null },
      data: {
        voidedAt: new Date(),
        voidedReason: `Returned for correction: ${note}`,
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
        note,
      },
    });

    await tx.notification.create({
      data: {
        userId: reqRecord.requestedById,
        type: "REQUISITION_RETURNED",
        title: "Requisition Returned for Correction",
        body: `Your requisition ${reqRecord.requisitionNumber} was returned: ${note}`,
        linkPath: `/department/requisitions/${requisitionId}`,
        recordType: "Requisition",
        recordId: requisitionId,
      },
    });

    return updated;
  });
}

/**
 * Department Head posts an approved (or head-created) requisition to Stores.
 */
export async function postRequisitionToStores(
  userId: string,
  requisitionId: string,
) {
  const reqRecord = await prisma.requisition.findUnique({
    where: { id: requisitionId },
    include: {
      department: { select: { headId: true, stationId: true } },
      station: { select: { id: true, code: true } },
    },
  });

  if (!reqRecord) throw HttpError.notFound("Requisition not found.");

  // Can be posted by Head if status is APPROVED (staff type) or DRAFT (head type)
  const isHead = reqRecord.department.headId === userId;
  if (!isHead)
    throw HttpError.forbidden(
      "Only the Department Head can post requisitions to Stores.",
    );

  const targetStatus = RequisitionStatus.PENDING_STORES_VERIFICATION;
  assertValidTransition(reqRecord.status as any, targetStatus);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        status: targetStatus,
        postedToStoresAt: new Date(),
      },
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

    // Notify station storekeepers
    const storekeepers = await tx.user.findMany({
      where: {
        stationId: reqRecord.stationId,
        userRoles: {
          some: {
            status: "ACTIVE",
            role: { code: { in: ["STORE_KEEPER", "SENIOR_STORE_KEEPER"] } },
          },
        },
      },
      select: { id: true },
    });

    if (storekeepers.length > 0) {
      await tx.notification.createMany({
        data: storekeepers.map((sk) => ({
          userId: sk.id,
          type: "REQUISITION_POSTED_TO_STORES",
          title: "New Requisition in Stores Queue",
          body: `Requisition ${reqRecord.requisitionNumber} is ready for processing.`,
          linkPath: `/stores/requisitions/${requisitionId}`,
          recordType: "Requisition",
          recordId: requisitionId,
        })),
      });
    }

    return updated;
  });
}
