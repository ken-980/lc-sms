/**
 * @file Requisition data-scoped read queries and Head reject/recall workflow actions.
//  */
// import { prisma } from "../../lib/prisma";
// import { ErrorCode, HttpError } from "../../shared/errors/http.errors";
// import { AuditAction, AuditModule, AuditResult } from "../../shared/audit/audit.types";

import { prisma } from "../../../lib/prisma";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import {
  AuditAction,
  AuditModule,
  AuditResult,
} from "../../../shared/audit/audit.types";
import {
  RequisitionStatus,
  assertValidTransition,
  type RequisitionStatusType,
} from "./../requisition.statemachine";

/**
 * Lists requisitions scoped to the caller's role and department.
 * - `mine`: requisitions created by the caller (non-deleted).
 * - `approvals`: non-draft requisitions in the Department Head's department.
 *
 * @param {string} userId
 * @param {"mine" | "approvals"} scope
 * @param {string} [statusFilter]
 * @returns {Promise<object[]>}
 */
export async function listDepartmentRequisitions(
  userId: string,
  scope: "mine" | "approvals",
  statusFilter?: string,
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      departmentId: true,
      department: { select: { id: true, headId: true } },
    },
  });

  if (!user || !user.departmentId) {
    throw HttpError.forbidden("User is not assigned to a department.");
  }

  if (scope === "approvals") {
    if (user.department?.headId !== userId) {
      throw HttpError.forbidden(
        "Only the Department Head can view department approvals.",
      );
    }

    return prisma.requisition.findMany({
      where: {
        departmentId: user.departmentId,
        deletedAt: null,
        status: statusFilter
          ? (statusFilter as RequisitionStatusType)
          : { not: RequisitionStatus.DRAFT },
      },
      include: {
        requestedBy: {
          select: { id: true, fullName: true, staffId: true, rank: true },
        },
        items: {
          include: {
            item: { select: { id: true, code: true, name: true } },
            unitOfMeasure: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  return prisma.requisition.findMany({
    where: {
      requestedById: userId,
      deletedAt: null,
      ...(statusFilter
        ? { status: statusFilter as RequisitionStatusType }
        : {}),
    },
    include: {
      items: {
        include: {
          item: { select: { id: true, code: true, name: true } },
          unitOfMeasure: true,
        },
      },
      siv: {
        select: { id: true, sivNumber: true, status: true, issuedAt: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Fetches full requisition detail (header, lines, timeline events, signatures, SIV)
 * enforcing strict data scope (404 stealth on unauthorized cross-user/cross-dept access).
 *
 * @param {string} userId
 * @param {string} requisitionId
 * @returns {Promise<object>}
 */
export async function getDepartmentRequisitionById(
  userId: string,
  requisitionId: string,
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      departmentId: true,
      department: { select: { headId: true } },
    },
  });

  if (!user || !user.departmentId) {
    throw HttpError.notFound("Requisition not found.");
  }

  const requisition = await prisma.requisition.findFirst({
    where: { id: requisitionId, deletedAt: null },
    include: {
      department: { select: { id: true, code: true, name: true } },
      station: { select: { id: true, code: true, name: true } },
      requestedBy: {
        select: { id: true, fullName: true, staffId: true, rank: true },
      },
      approvedBy: { select: { id: true, fullName: true, rank: true } },
      items: {
        orderBy: { lineNumber: "asc" },
        include: {
          item: {
            select: { id: true, code: true, name: true, description: true },
          },
          unitOfMeasure: true,
        },
      },
      events: {
        orderBy: { createdAt: "asc" },
        include: {
          actor: { select: { id: true, fullName: true, rank: true } },
        },
      },
      signatures: {
        orderBy: { signedAt: "asc" },
        select: {
          id: true,
          capacity: true,
          signerNameSnapshot: true,
          signerRankSnapshot: true,
          signatureImageId: true,
          signedAt: true,
          voidedAt: true,
          voidedReason: true,
        },
      },
      siv: {
        select: {
          id: true,
          sivNumber: true,
          status: true,
          issueDate: true,
          issuedAt: true,
          collectedAt: true,
          problemReportedAt: true,
          problemNote: true,
        },
      },
    },
  });

  if (!requisition || requisition.departmentId !== user.departmentId) {
    throw HttpError.notFound("Requisition not found.");
  }

  const isHead = user.department?.headId === userId;
  const isOwner = requisition.requestedById === userId;

  // Staff see only their own; Head sees own + submitted (non-draft) department requisitions
  if (!isOwner && (!isHead || requisition.status === RequisitionStatus.DRAFT)) {
    throw HttpError.notFound("Requisition not found.");
  }

  return requisition;
}

/**
 * Department Head permanently rejects a Staff requisition.
 *
 * @param {string} headUserId
 * @param {string} requisitionId
 * @param {string} note Mandatory rejection reason.
 * @returns {Promise<object>}
 */
export async function rejectRequisition(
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
      "Only the Department Head can reject this requisition.",
    );
  }
  if (reqRecord.requestedById === headUserId) {
    throw HttpError.forbidden(
      "Separation of duties: You cannot reject your own requisition.",
      ErrorCode.SEPARATION_OF_DUTIES,
    );
  }

  assertValidTransition(
    reqRecord.status as RequisitionStatusType,
    RequisitionStatus.REJECTED_BY_DEPARTMENT_HEAD,
  );

  return prisma.$transaction(async (tx) => {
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
        note,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: headUserId,
        action: AuditAction.REJECT,
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        oldValues: { status: reqRecord.status },
        newValues: {
          status: RequisitionStatus.REJECTED_BY_DEPARTMENT_HEAD,
          note,
        },
        result: AuditResult.SUCCESS,
      },
    });

    await tx.notification.create({
      data: {
        userId: reqRecord.requestedById,
        type: "REQUISITION_REJECTED",
        title: "Requisition Rejected",
        body: `Your requisition ${reqRecord.requisitionNumber} was rejected: ${note}`,
        linkPath: `/department/requisitions/${requisitionId}`,
        recordType: "Requisition",
        recordId: requisitionId,
      },
    });

    return updated;
  });
}

/**
 * Department Head recalls a posted requisition before Stores starts processing.
 * Staff requisitions return to APPROVED_BY_DEPARTMENT_HEAD; Head requisitions return to DRAFT
 * and void their requester signature.
 *
 * @param {string} headUserId
 * @param {string} requisitionId
 * @param {string} note Mandatory recall reason.
 * @returns {Promise<object>}
 */
export async function recallRequisition(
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
      "Only the Department Head can recall posted requisitions.",
    );
  }
  if (reqRecord.processingStartedAt !== null) {
    throw HttpError.conflict(
      "Requisition cannot be recalled after Stores has started processing it.",
      { code: ErrorCode.INVALID_STATUS_TRANSITION },
    );
  }

  const targetStatus =
    reqRecord.requisitionType === "DEPARTMENT_HEAD"
      ? RequisitionStatus.DRAFT
      : RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD;

  assertValidTransition(
    reqRecord.status as RequisitionStatusType,
    targetStatus,
  );

  return prisma.$transaction(async (tx) => {
    if (reqRecord.requisitionType === "DEPARTMENT_HEAD") {
      await tx.documentSignature.updateMany({
        where: { requisitionId, capacity: "REQUESTER", voidedAt: null },
        data: {
          voidedAt: new Date(),
          voidedReason: `Recalled to draft: ${note}`,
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
        fromStatus: reqRecord.status,
        toStatus: targetStatus,
        actorId: headUserId,
        note,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: headUserId,
        action: "RECALL",
        module: AuditModule.REQUISITION,
        recordType: "Requisition",
        recordId: requisitionId,
        oldValues: { status: reqRecord.status },
        newValues: { status: targetStatus, note },
        result: AuditResult.SUCCESS,
      },
    });

    return updated;
  });
}
