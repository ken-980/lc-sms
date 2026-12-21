/**
 * @file Station-scoped read queries for Storekeepers and Senior Storekeepers:
 * pending verification queue, SIV list, and SIV detail inspection.
 */
import { prisma } from "../../../lib/prisma";
import { RequisitionStatus } from "../../requisitions/requisition.statemachine";
import { HttpError } from "../../../shared/errors/http.errors";

/**
 * Resolves the caller's assigned station and verifies an active Stores role.
 *
 * @param {string} userId
 * @returns {Promise<{ stationId: string; isSenior: boolean }>}
 */
async function getStorekeeperContext(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      stationId: true,
      userRoles: {
        where: { status: "ACTIVE" },
        select: { role: { select: { code: true } } },
      },
    },
  });

  if (!user || !user.stationId) {
    throw HttpError.forbidden("User is not assigned to a station.");
  }

  const roleCodes = user.userRoles.map((ur) => ur.role.code);
  const isStorekeeper =
    roleCodes.includes("STORE_KEEPER") ||
    roleCodes.includes("SENIOR_STORE_KEEPER");

  if (!isStorekeeper) {
    throw HttpError.forbidden("Active Storekeeper role required.");
  }

  return {
    stationId: user.stationId,
    isSenior: roleCodes.includes("SENIOR_STORE_KEEPER"),
  };
}

/**
 * Lists posted requisitions awaiting Stores processing at the Storekeeper's station,
 * enriched with current station folio balances for each requested item.
 *
 * @param {string} userId
 * @returns {Promise<object[]>}
 */
export async function listStoresRequisitionQueue(userId: string) {
  const { stationId } = await getStorekeeperContext(userId);

  const requisitions = await prisma.requisition.findMany({
    where: {
      stationId,
      status: RequisitionStatus.PENDING_STORES_VERIFICATION,
      deletedAt: null,
    },
    include: {
      department: { select: { id: true, code: true, name: true } },
      requestedBy: {
        select: { id: true, fullName: true, staffId: true, rank: true },
      },
      approvedBy: { select: { id: true, fullName: true, rank: true } },
      processingStartedBy: { select: { id: true, fullName: true } },
      siv: { select: { id: true, status: true, issuedById: true } },
      items: {
        orderBy: { lineNumber: "asc" },
        select: {
          id: true,
          lineNumber: true,
          quantityRequested: true,
          quantityIssued: true,
          shortfallReason: true,
          lineOutcome: true,
          item: {
            select: {
              id: true,
              code: true,
              name: true,
              folios: {
                where: { stationId },
                select: {
                  id: true,
                  folioNumber: true,
                  balance: true,
                },
              },
            },
          },
          unitOfMeasure: true,
        },
      },
    },
    orderBy: [{ postedToStoresAt: "asc" }, { requiredDate: "asc" }],
  });

  return requisitions;
}

/**
 * Lists SIVs at the Storekeeper's station (optionally filtered by status,
 * e.g., `DRAFT`, `PENDING_COUNTERSIGNATURE`, `ISSUED_AWAITING_COLLECTION`).
 *
 * @param {string} userId
 * @param {string} [statusFilter]
 * @returns {Promise<object[]>}
 */
export async function listStationSivs(userId: string, statusFilter?: string) {
  const { stationId } = await getStorekeeperContext(userId);

  return prisma.siv.findMany({
    where: {
      stationId,
      ...(statusFilter ? { status: statusFilter as any } : {}),
    },
    include: {
      requisition: {
        select: {
          id: true,
          requisitionNumber: true,
          purpose: true,
          department: { select: { id: true, code: true, name: true } },
          requestedBy: { select: { id: true, fullName: true, staffId: true } },
        },
      },
      issuedBy: { select: { id: true, fullName: true, rank: true } },
      countersignedBy: { select: { id: true, fullName: true, rank: true } },
      items: {
        orderBy: { lineNumber: "asc" },
        select: {
          id: true,
          lineNumber: true,
          quantityRequested: true,
          quantityIssued: true,
          shortfallReason: true,
          lineOutcome: true,
          notes: true,
          folioId: true,
          folioNumberPrint: true,
          item: { select: { id: true, code: true, name: true } },
          unitOfMeasure: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Retrieves full SIV detail (items, live station folio balances, signatures, requisition info)
 * scoped to the caller's station (404 stealth on cross-station access).
 *
 * @param {string} userId
 * @param {string} sivId
 * @returns {Promise<object>}
 */
export async function getStationSivById(userId: string, sivId: string) {
  const { stationId } = await getStorekeeperContext(userId);

  const siv = await prisma.siv.findFirst({
    where: { id: sivId, stationId },
    include: {
      station: { select: { id: true, code: true, name: true } },
      requisition: {
        include: {
          department: { select: { id: true, code: true, name: true } },
          requestedBy: {
            select: { id: true, fullName: true, staffId: true, rank: true },
          },
          approvedBy: { select: { id: true, fullName: true, rank: true } },
        },
      },
      issuedBy: { select: { id: true, fullName: true, rank: true } },
      countersignedBy: { select: { id: true, fullName: true, rank: true } },
      collectedBy: { select: { id: true, fullName: true, rank: true } },
      items: {
        orderBy: { lineNumber: "asc" },
        select: {
          id: true,
          lineNumber: true,
          quantityRequested: true,
          quantityIssued: true,
          shortfallReason: true,
          lineOutcome: true,
          notes: true,
          folioId: true,
          folioNumberPrint: true,
          item: {
            select: {
              id: true,
              code: true,
              name: true,
              folios: {
                where: { stationId },
                select: {
                  id: true,
                  folioNumber: true,
                  balance: true,
                },
              },
            },
          },
          unitOfMeasure: true,
          folio: {
            select: {
              id: true,
              folioNumber: true,
              balance: true,
            },
          },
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
        },
      },
    },
  });

  if (!siv) {
    throw HttpError.notFound("Store Issue Voucher not found.");
  }

  return siv;
}
