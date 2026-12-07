/**
 * @file Requisition state-machine transition rules validator.
 * Enforces allowed status transitions and contextual preconditions.
 */
import { HttpError, ErrorCode } from "../../shared/errors/http.errors";

export const RequisitionStatus = {
  DRAFT: "DRAFT",
  PENDING_DEPARTMENTAL_APPROVAL: "PENDING_DEPARTMENTAL_APPROVAL",
  RETURNED_FOR_CORRECTION: "RETURNED_FOR_CORRECTION",
  REJECTED_BY_DEPARTMENT_HEAD: "REJECTED_BY_DEPARTMENT_HEAD",
  APPROVED_BY_DEPARTMENT_HEAD: "APPROVED_BY_DEPARTMENT_HEAD",
  PENDING_STORES_VERIFICATION: "PENDING_STORES_VERIFICATION",
  ISSUED_AWAITING_COLLECTION: "ISSUED_AWAITING_COLLECTION",
  COLLECTED: "COLLECTED",
  REJECTED_INSUFFICIENT_STOCK: "REJECTED_INSUFFICIENT_STOCK",
  CANCELLED: "CANCELLED",
} as const;

export type RequisitionStatusType =
  (typeof RequisitionStatus)[keyof typeof RequisitionStatus];

/** Allowed transition mapping and actor/condition requirements. */
const ALLOWED_TRANSITIONS: Record<
  RequisitionStatusType,
  readonly RequisitionStatusType[]
> = {
  DRAFT: [
    RequisitionStatus.PENDING_DEPARTMENTAL_APPROVAL,
    RequisitionStatus.PENDING_STORES_VERIFICATION,
    RequisitionStatus.CANCELLED,
  ],
  PENDING_DEPARTMENTAL_APPROVAL: [
    RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD,
    RequisitionStatus.REJECTED_BY_DEPARTMENT_HEAD,
    RequisitionStatus.RETURNED_FOR_CORRECTION,
    RequisitionStatus.CANCELLED,
  ],
  RETURNED_FOR_CORRECTION: [
    RequisitionStatus.PENDING_DEPARTMENTAL_APPROVAL,
    RequisitionStatus.CANCELLED,
  ],
  REJECTED_BY_DEPARTMENT_HEAD: [],
  APPROVED_BY_DEPARTMENT_HEAD: [
    RequisitionStatus.PENDING_STORES_VERIFICATION,
    RequisitionStatus.CANCELLED,
  ],
  PENDING_STORES_VERIFICATION: [
    RequisitionStatus.APPROVED_BY_DEPARTMENT_HEAD, // Recall by head (staff req)
    RequisitionStatus.DRAFT, // Recall by head (head req)
    RequisitionStatus.ISSUED_AWAITING_COLLECTION,
    RequisitionStatus.REJECTED_INSUFFICIENT_STOCK,
  ],
  ISSUED_AWAITING_COLLECTION: [RequisitionStatus.COLLECTED],
  COLLECTED: [],
  REJECTED_INSUFFICIENT_STOCK: [],
  CANCELLED: [],
};

/**
 * Validates whether a status transition is permitted by the workflow rules.
 *
 * @param {RequisitionStatusType} currentStatus
 * @param {RequisitionStatusType} targetStatus
 * @throws {HttpError} When the transition is forbidden.
 */
export function assertValidTransition(
  currentStatus: RequisitionStatusType,
  targetStatus: RequisitionStatusType,
): void {
  const allowedTargets = ALLOWED_TRANSITIONS[currentStatus] ?? [];

  if (!allowedTargets.includes(targetStatus)) {
    throw HttpError.conflict(
      `Invalid requisition status transition from "${currentStatus}" to "${targetStatus}".`,
      {
        code: ErrorCode.INVALID_STATUS_TRANSITION,
        details: { currentStatus, targetStatus, allowedTargets },
      },
    );
  }
}
