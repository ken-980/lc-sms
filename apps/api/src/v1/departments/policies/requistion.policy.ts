/**
 * @file Service-layer authorization and workflow policy for Department Requisitions.
 * Enforces live DB department membership, separation of duties, and valid transitions.
 */
import { prisma } from "../../../lib/prisma";
import { HttpError, ErrorCode } from "../../../shared/errors/http.errors";

export type RequisitionStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "PENDING_DEPARTMENTAL_APPROVAL"
  | "APPROVED_BY_DEPARTMENT_HEAD"
  | "PENDING_STORES_VERIFICATION"
  | "PENDING_STOCK"
  | "PARTIALLY_ISSUED"
  | "FULLY_ISSUED"
  | "REJECTED_INSUFFICIENT_STOCK"
  | "REJECTED_BY_DEPARTMENT_HEAD"
  | "RETURNED_FOR_CORRECTION"
  | "CANCELLED";

export interface RequisitionTarget {
  id: string;
  departmentId: string;
  createdById: string;
  creatorRoles: string[];
  status: RequisitionStatus;
}

/**
 * Loads the actor's live department assignment from PostgreSQL to prevent stale
 * Redis session departmentId bugs after department transfers.
 *
 * @param {string} userId
 * @returns {Promise<{ id: string; departmentId: string }>}
 * @throws {HttpError} 403 if user has no assigned department or is inactive.
 */
export async function resolveActiveDepartmentActor(userId: string) {
  const actor = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, departmentId: true, status: true, deletedAt: true },
  });

  if (!actor || actor.deletedAt || actor.status !== "ACTIVE") {
    throw HttpError.unauthorized(
      "Account is inactive or unavailable.",
      ErrorCode.UNAUTHORIZED,
    );
  }

  if (!actor.departmentId) {
    throw HttpError.forbidden(
      "User is not assigned to any department.",
      ErrorCode.FORBIDDEN,
    );
  }

  return { id: actor.id, departmentId: actor.departmentId };
}

export const departmentRequisitionPolicy = {
  /**
   * Determines initial status on requisition submission.
   * Staff submissions go to `PENDING_DEPARTMENTAL_APPROVAL`.
   * Department Head submissions bypass departmental approval straight to `PENDING_STORES_VERIFICATION`.
   *
   * @param {string[]} actorRoles
   * @returns {RequisitionStatus}
   */
  getNextStatusOnSubmit(actorRoles: string[]): RequisitionStatus {
    if (actorRoles.includes("DEPARTMENT_HEAD")) {
      return "PENDING_STORES_VERIFICATION";
    }
    return "PENDING_DEPARTMENTAL_APPROVAL";
  },

  /**
   * Verifies whether a Department user can read a requisition.
   * Returns 404 (not 403) when cross-department or unauthorized so existence is not leaked.
   *
   * @param {{ userId: string; roles: string[]; departmentId: string }} actor
   * @param {RequisitionTarget} requisition
   * @throws {HttpError} 404 if outside actor's visibility scope.
   */
  assertCanRead(
    actor: { userId: string; roles: string[]; departmentId: string },
    requisition: RequisitionTarget,
  ): void {
    // Cross-department access is always hidden with 404
    if (requisition.departmentId !== actor.departmentId) {
      throw HttpError.notFound("Requisition not found.");
    }

    // Heads can read all requisitions in their own department; Staff only their own
    const isHead = actor.roles.includes("DEPARTMENT_HEAD");
    if (!isHead && requisition.createdById !== actor.userId) {
      throw HttpError.notFound("Requisition not found.");
    }
  },

  /**
   * Verifies that Staff/Head can edit a requisition (creator only, and only in DRAFT or RETURNED_FOR_CORRECTION).
   */
  assertCanEdit(
    actor: { userId: string; departmentId: string },
    requisition: RequisitionTarget,
  ): void {
    if (
      requisition.departmentId !== actor.departmentId ||
      requisition.createdById !== actor.userId
    ) {
      throw HttpError.notFound("Requisition not found.");
    }

    if (
      requisition.status !== "DRAFT" &&
      requisition.status !== "RETURNED_FOR_CORRECTION"
    ) {
      throw HttpError.conflict(
        "Only draft or returned requisitions can be edited.",
        {
          code: ErrorCode.INVALID_STATUS_TRANSITION,
          details: { status: requisition.status },
        },
      );
    }
  },

  /**
   * Enforces all Department Head approval/rejection/return rules:
   * 1. Caller must hold DEPARTMENT_HEAD.
   * 2. Requisition must belong to the Head's own department (404 otherwise).
   * 3. Head cannot approve their own requisition (403 SEPARATION_OF_DUTIES).
   * 4. Requisition must have been created by DEPARTMENT_STAFF, not another Head.
   * 5. Requisition must be in PENDING_DEPARTMENTAL_APPROVAL (409 INVALID_STATUS_TRANSITION).
   */
  assertCanDecide(
    actor: { userId: string; roles: string[]; departmentId: string },
    requisition: RequisitionTarget,
  ): void {
    if (!actor.roles.includes("DEPARTMENT_HEAD")) {
      throw HttpError.forbidden(
        "Only a Department Head can approve or reject requisitions.",
        ErrorCode.FORBIDDEN,
      );
    }

    if (requisition.departmentId !== actor.departmentId) {
      throw HttpError.notFound("Requisition not found.");
    }

    if (requisition.createdById === actor.userId) {
      throw HttpError.forbidden(
        "You cannot approve or reject your own requisition.",
        ErrorCode.SEPARATION_OF_DUTIES,
      );
    }

    if (!requisition.creatorRoles.includes("DEPARTMENT_STAFF")) {
      throw HttpError.forbidden(
        "Department Heads can only act on requisitions submitted by Department Staff.",
        ErrorCode.SEPARATION_OF_DUTIES,
      );
    }

    if (requisition.status !== "PENDING_DEPARTMENTAL_APPROVAL") {
      throw HttpError.conflict(
        "Requisition is not awaiting departmental approval.",
        {
          code: ErrorCode.INVALID_STATUS_TRANSITION,
          details: { currentStatus: requisition.status },
        },
      );
    }
  },
};
