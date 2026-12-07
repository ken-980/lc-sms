/**
 * @file Collection service managing item receipt confirmation, on-behalf confirmations
 * by Department Heads, and receipt problem reporting.
 */

import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { HttpError, ErrorCode } from "../../../shared/errors/http.errors";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { RequisitionStatus } from "../../requisitions/requisition.statemachine";
import { generateDocumentContentHash } from "../../requisitions/signature.hash";

const REAUTH_MAX_AGE_MS = 5 * 60 * 1000;

function assertReauthRecent(lastReauthAt: Date | null | undefined): void {
  if (
    !lastReauthAt ||
    Date.now() - new Date(lastReauthAt).getTime() > REAUTH_MAX_AGE_MS
  ) {
    throw HttpError.unauthorized(
      "Re-authentication required to sign receipt.",
      ErrorCode.REAUTH_REQUIRED,
    );
  }
}

/**
 * Requisition requester confirms collection of issued items in their account.
 */
export async function confirmCollection(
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
    include: { siv: true, department: { select: { stationId: true } } },
  });

  if (!reqRecord || !reqRecord.siv) {
    throw HttpError.notFound("Requisition or associated SIV not found.");
  }
  if (reqRecord.requestedById !== userId) {
    throw HttpError.forbidden(
      "Only the original requester can confirm collection.",
    );
  }
  if (reqRecord.status !== RequisitionStatus.ISSUED_AWAITING_COLLECTION) {
    throw HttpError.conflict("Requisition is not awaiting collection.");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      fullName: true,
      rank: true,
      signatureImages: { where: { isActive: true }, take: 1 },
    },
  });

  const contentHash = generateDocumentContentHash({
    requisitionId,
    sivId: reqRecord.siv.id,
    status: "COLLECTED",
  });

  return prisma.$transaction(async (tx) => {
    // 1. Sign receipt
    await tx.documentSignature.create({
      data: {
        capacity: "RECIPIENT",
        sivId: reqRecord.siv!.id,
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

    const now = new Date();

    // 2. Update SIV
    await tx.siv.update({
      where: { id: reqRecord.siv!.id },
      data: {
        status: "COLLECTED",
        collectedById: userId,
        collectedAt: now,
      },
    });

    // 3. Update Requisition
    const updatedReq = await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        status: RequisitionStatus.COLLECTED,
        collectedAt: now,
      },
    });

    // 4. Audit & Event
    await tx.requisitionEvent.create({
      data: {
        requisitionId,
        action: "COLLECTED",
        fromStatus: RequisitionStatus.ISSUED_AWAITING_COLLECTION,
        toStatus: RequisitionStatus.COLLECTED,
        actorId: userId,
        note: "Requester confirmed collection of items",
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: "UPDATE",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        newValues: { status: RequisitionStatus.COLLECTED },
        result: AuditResult.SUCCESS,
      },
    });

    return updatedReq;
  });
}

/**
 * Department Head confirms collection on behalf of an unresponsive requester.
 */
export async function confirmCollectionOnBehalf(
  headUserId: string,
  requisitionId: string,
  note: string,
) {
  const reqRecord = await prisma.requisition.findUnique({
    where: { id: requisitionId },
    include: { siv: true, department: true },
  });

  if (!reqRecord || !reqRecord.siv)
    throw HttpError.notFound("Requisition or SIV not found.");
  if (reqRecord.department.headId !== headUserId) {
    throw HttpError.forbidden(
      "Only the Department Head can confirm collection on behalf.",
    );
  }
  if (reqRecord.status !== RequisitionStatus.ISSUED_AWAITING_COLLECTION) {
    throw HttpError.conflict("Requisition is not awaiting collection.");
  }
  if (!note || note.trim().length < 3) {
    throw HttpError.badRequest(
      "A valid explanation note is required for on-behalf confirmation.",
    );
  }

  const now = new Date();

  return prisma.$transaction(async (tx) => {
    await tx.siv.update({
      where: { id: reqRecord.siv!.id },
      data: {
        status: "COLLECTED",
        collectedById: headUserId,
        collectedAt: now,
        collectedOnBehalf: true,
        collectionNote: note.trim(),
      },
    });

    const updated = await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        status: RequisitionStatus.COLLECTED,
        collectedAt: now,
      },
    });

    await tx.requisitionEvent.create({
      data: {
        requisitionId,
        action: "COLLECTED_ON_BEHALF",
        fromStatus: RequisitionStatus.ISSUED_AWAITING_COLLECTION,
        toStatus: RequisitionStatus.COLLECTED,
        actorId: headUserId,
        note: `Confirmed on behalf of requester: ${note.trim()}`,
      },
    });

    return updated;
  });
}

/**
 * Requester reports a problem with their issued items instead of confirming.
 */
export async function reportReceiptProblem(
  userId: string,
  requisitionId: string,
  problemNote: string,
) {
  const reqRecord = await prisma.requisition.findUnique({
    where: { id: requisitionId },
    include: { siv: { select: { id: true, stationId: true } } },
  });

  if (!reqRecord || !reqRecord.siv)
    throw HttpError.notFound("Requisition or SIV not found.");
  if (reqRecord.requestedById !== userId)
    throw HttpError.forbidden("Only the requester can report a problem.");
  if (reqRecord.status !== RequisitionStatus.ISSUED_AWAITING_COLLECTION) {
    throw HttpError.conflict("Requisition is not awaiting collection.");
  }

  return prisma.$transaction(async (tx) => {
    await tx.siv.update({
      where: { id: reqRecord.siv!.id },
      data: {
        problemReportedAt: new Date(),
        problemNote: problemNote.trim(),
      },
    });

    await tx.requisitionEvent.create({
      data: {
        requisitionId,
        action: "RECEIPT_PROBLEM_REPORTED",
        fromStatus: reqRecord.status,
        toStatus: reqRecord.status,
        actorId: userId,
        note: problemNote.trim(),
      },
    });

    // Notify station storekeepers
    const storekeepers = await tx.user.findMany({
      where: {
        stationId: reqRecord.siv!.stationId,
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
          type: "RECEIPT_PROBLEM_REPORTED",
          title: "Receipt Problem Reported",
          body: `Requester reported an issue for requisition ${reqRecord.requisitionNumber}: ${problemNote}`,
          linkPath: `/stores/requisitions/${requisitionId}`,
          recordType: "Requisition",
          recordId: requisitionId,
        })),
      });
    }

    return { success: true };
  });
}
