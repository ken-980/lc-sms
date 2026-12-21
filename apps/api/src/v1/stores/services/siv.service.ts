/**
 * @file Storekeeper SIV processing, line-item decisions, countersignatures,
 * and secure ledger reduction service.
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
      "Re-authentication required to sign documents.",
      ErrorCode.REAUTH_REQUIRED,
    );
  }
}

/**
 * Allocates the next SIV document number atomically.
 */
async function allocateSivNumber(
  tx: Prisma.TransactionClient,
  stationId: string,
  year: number,
): Promise<string> {
  const sequence = await tx.documentSequence.upsert({
    where: {
      documentType_stationId_year: { documentType: "SIV", stationId, year },
    },
    update: { lastNumber: { increment: 1 } },
    create: { documentType: "SIV", stationId, year, lastNumber: 1952 }, // Continues after paper book
  });

  const paddedNum = String(sequence.lastNumber).padStart(7, "0");
  return `SIV-${year}-${paddedNum}`;
}

/**
 * 1. Storekeeper opens a posted requisition to start processing.
 * Creates the SIV draft and copies requisition lines into SIV items.
 */
export async function startRequisitionProcessing(
  storekeeperUserId: string,
  requisitionId: string,
) {
  const user = await prisma.user.findUnique({
    where: { id: storekeeperUserId },
    include: {
      userRoles: { include: { role: true }, where: { status: "ACTIVE" } },
    },
  });

  if (!user) throw HttpError.unauthorized();

  const storekeeperRole = user.userRoles.find((ur) =>
    ["STORE_KEEPER", "SENIOR_STORE_KEEPER"].includes(ur.role.code),
  );

  if (!storekeeperRole) {
    throw HttpError.forbidden("Only Storekeepers can process requisitions.");
  }

  const isJunior = storekeeperRole.role.code === "STORE_KEEPER";

  const reqRecord = await prisma.requisition.findUnique({
    where: { id: requisitionId },
    include: { items: { include: { item: true } }, station: true },
  });

  if (!reqRecord) throw HttpError.notFound("Requisition not found.");
  if (reqRecord.status !== RequisitionStatus.PENDING_STORES_VERIFICATION) {
    throw HttpError.conflict(
      "Requisition is not pending Stores verification.",
      {
        code: ErrorCode.INVALID_STATUS_TRANSITION,
      },
    );
  }
  if (reqRecord.processingStartedAt !== null) {
    throw HttpError.conflict(
      "Processing has already been started for this requisition.",
      {
        code: ErrorCode.CONFLICT,
      },
    );
  }

  return prisma.$transaction(async (tx) => {
    // Lock requisition
    const lockedReq = await tx.requisition.findUnique({
      where: { id: requisitionId },
      select: { id: true, processingStartedAt: true },
    });

    if (lockedReq?.processingStartedAt !== null) {
      throw HttpError.conflict("Concurrent processing attempt detected.", {
        code: ErrorCode.TRANSACTION_CONFLICT,
      });
    }

    await tx.requisition.update({
      where: { id: requisitionId },
      data: {
        processingStartedById: storekeeperUserId,
        processingStartedAt: new Date(),
      },
    });

    const itemIds = Array.from(new Set(reqRecord.items.map((l) => l.itemId)));
    const folios = await tx.stockFolio.findMany({
      where: {
        stationId: reqRecord.stationId,
        itemId: { in: itemIds },
      },
      select: {
        id: true,
        itemId: true,
        folioNumber: true,
        balance: true,
      },
    });
    const folioByItemId = new Map(folios.map((f) => [f.itemId, f]));

    // Create SIV Draft; only default to full issue when a station folio exists
    const siv = await tx.siv.create({
      data: {
        stationId: reqRecord.stationId,
        requisitionId,
        status: "DRAFT",
        issuedById: storekeeperUserId,
        requiresCountersignature: isJunior,
        issueDate: new Date(),
        items: {
          create: reqRecord.items.map((line, index) => {
            const folio = folioByItemId.get(line.itemId);
            const hasFolio = Boolean(folio);

            return {
              lineNumber: index + 1,
              requisitionItemId: line.id,
              itemId: line.itemId,
              unitOfMeasureId: line.unitOfMeasureId,
              folioId: hasFolio ? folio!.id : null,
              folioNumberPrint: hasFolio ? folio!.folioNumber : null,
              quantityRequested: line.quantityRequested,
              quantityIssued: hasFolio
                ? line.quantityRequested
                : new Prisma.Decimal(0),
              lineOutcome: hasFolio ? "ISSUED_IN_FULL" : "NIL",
            };
          }),
        },
      },
      include: { items: true },
    });

    await tx.requisitionEvent.create({
      data: {
        requisitionId,
        action: "PROCESSING_STARTED",
        fromStatus: reqRecord.status,
        toStatus: reqRecord.status,
        actorId: storekeeperUserId,
        note: "Storekeeper started processing requisition",
      },
    });

    return siv;
  });
}

/**
 * 2. Storekeeper updates quantity issued, shortfall reason, and notes on an SIV draft line.
 */
export async function updateSivLine(
  storekeeperUserId: string,
  sivItemId: string,
  input: {
    quantityIssued: number;
    shortfallReason?:
      | "NOT_IN_STOCK"
      | "INSUFFICIENT_STOCK"
      | "CANNOT_FULFIL"
      | "OTHER";
    notes?: string;
  },
) {
  const sivItem = await prisma.sivItem.findUnique({
    where: { id: sivItemId },
    include: {
      siv: {
        select: { id: true, status: true, issuedById: true, stationId: true },
      },
      item: true,
    },
  });

  if (!sivItem) throw HttpError.notFound("SIV line item not found.");
  if (sivItem.siv.status !== "DRAFT") {
    throw HttpError.conflict(
      "SIV lines are locked once the SIV leaves DRAFT.",
      {
        code: ErrorCode.INVALID_STATUS_TRANSITION,
      },
    );
  }
  if (sivItem.siv.issuedById !== storekeeperUserId) {
    throw HttpError.forbidden(
      "Only the issuing Storekeeper can modify these lines.",
    );
  }

  const requested = Number(sivItem.quantityRequested);
  const issued = input.quantityIssued;

  if (issued < 0 || issued > requested) {
    throw HttpError.badRequest(
      "Quantity issued must be between 0 and requested quantity.",
    );
  }

  let lineOutcome: "ISSUED_IN_FULL" | "ISSUED_IN_PART" | "NIL" =
    "ISSUED_IN_FULL";
  if (issued === 0) lineOutcome = "NIL";
  else if (issued < requested) lineOutcome = "ISSUED_IN_PART";

  if (issued < requested && !input.shortfallReason) {
    throw HttpError.badRequest(
      "A shortfall reason is required when issuing less than requested.",
    );
  }

  // Resolve active folio for item at station
  const folio = await prisma.stockFolio.findUnique({
    where: {
      itemId_stationId: {
        itemId: sivItem.itemId,
        stationId: sivItem.siv.stationId,
      },
    },
    select: { id: true, folioNumber: true, balance: true },
  });

  if (!folio && issued > 0) {
    throw HttpError.badRequest(
      "Item has no stock folio at this station. Line must be set to Nil.",
      {
        code: ErrorCode.INVALID_REFERENCE,
      },
    );
  }

  return prisma.sivItem.update({
    where: { id: sivItemId },
    data: {
      quantityIssued: new Prisma.Decimal(issued),
      lineOutcome,
      shortfallReason: input.shortfallReason ?? null,
      notes: input.notes?.trim() ?? null,
      folioId: folio?.id ?? null,
      folioNumberPrint: folio?.folioNumber ?? null,
    },
  });
}

/**
 * Helper executing the inventory deduction and finalizing issuance in a secure transaction.
 */
async function executeStockIssueTransaction(
  tx: Prisma.TransactionClient,
  sivId: string,
  actorUserId: string,
) {
  const siv = await tx.siv.findUnique({
    where: { id: sivId },
    include: {
      requisition: { include: { items: true } },
      items: { include: { folio: true } },
      station: { select: { id: true, code: true } },
    },
  });

  if (!siv) throw HttpError.notFound("SIV not found.");

  const currentYear = new Date().getFullYear();
  const sivNumber =
    siv.sivNumber ?? (await allocateSivNumber(tx, siv.stationId, currentYear));

  // Lock and update folios in ascending ID order to prevent deadlocks
  const folioIdsToLock = Array.from(
    new Set(
      siv.items
        .filter((i) => Number(i.quantityIssued) > 0 && i.folioId)
        .map((i) => i.folioId!),
    ),
  ).sort();

  for (const fId of folioIdsToLock) {
    await tx.$queryRaw`SELECT id FROM stock_folios WHERE id = ${fId} FOR UPDATE`;
  }

  let allFull = true;

  for (const line of siv.items) {
    const qtyOut = Number(line.quantityIssued);
    if (qtyOut === 0) {
      allFull = false;
      continue;
    }
    if (line.lineOutcome !== "ISSUED_IN_FULL") {
      allFull = false;
    }

    const folio = line.folio;
    if (!folio) {
      throw HttpError.unprocessable("Folio missing for issued item line.");
    }

    const balanceAfter = folio.balance.sub(qtyOut);

    if (balanceAfter.isNegative()) {
      throw HttpError.conflict(
        `Insufficient stock on folio ${folio.folioNumber} for item.`,
        {
          code: ErrorCode.INSUFFICIENT_STOCK,
        },
      );
    }

    // Record ledger entry (trigger validates balance and updates folio.balance)
    const page = await tx.ledgerPage.findFirst({
      where: { folioId: folio.id, status: "ACTIVE" },
      orderBy: { pageNumber: "desc" },
      select: { id: true },
    });
    if (!page) throw HttpError.unprocessable("No active ledger page found for this folio.");
    const lastRow = await tx.stockLedgerEntry.aggregate({
      where: { pageId: page.id },
      _max: { rowNumber: true },
    });
    const signer = await tx.user.findUnique({
      where: { id: actorUserId },
      select: { fullName: true },
    });
    await tx.stockLedgerEntry.create({
      data: {
        folioId: folio.id,
        pageId: page.id,
        rowNumber: (lastRow._max.rowNumber ?? 0) + 1,
        entryDate: new Date(),
        entryType: "ISSUE",
        quantityIn: new Prisma.Decimal(0),
        quantityOut: new Prisma.Decimal(qtyOut),
        balanceAfter,
        partyLabel: "Department issue",
        sivId: siv.id,
        createdById: actorUserId,
        signerNameSnapshot: signer?.fullName ?? "",
      },
    });
  }

  const issueOutcome = allFull ? "FULLY_ISSUED" : "PARTIALLY_ISSUED";
  const now = new Date();

  // Update SIV
  await tx.siv.update({
    where: { id: sivId },
    data: {
      status: "ISSUED_AWAITING_COLLECTION",
      sivNumber,
      issuedAt: now,
    },
  });

  // Update Requisition items and status
  for (const line of siv.items) {
    await tx.requisitionItem.update({
      where: { id: line.requisitionItemId },
      data: {
        quantityIssued: line.quantityIssued,
        lineOutcome: line.lineOutcome,
        shortfallReason: line.shortfallReason,
        storesRemarks: line.notes,
      },
    });
  }

  await tx.requisition.update({
    where: { id: siv.requisitionId },
    data: {
      status: RequisitionStatus.ISSUED_AWAITING_COLLECTION,
      issuedAt: now,
      issueOutcome,
    },
  });

  await tx.requisitionEvent.create({
    data: {
      requisitionId: siv.requisitionId,
      action: "ISSUED",
      fromStatus: RequisitionStatus.PENDING_STORES_VERIFICATION,
      toStatus: RequisitionStatus.ISSUED_AWAITING_COLLECTION,
      actorId: actorUserId,
      note: `SIV ${sivNumber} issued (${issueOutcome})`,
    },
  });

  // Notify Requester
  await tx.notification.create({
    data: {
      userId: siv.requisition.requestedById,
      type: "SIV_ISSUED_AWAITING_COLLECTION",
      title: "Items Ready for Collection",
      body: `Your requisition items have been issued under SIV ${sivNumber}. Please collect and confirm.`,
      linkPath: `/department/requisitions/${siv.requisitionId}`,
      recordType: "Requisition",
      recordId: siv.requisitionId,
    },
  });
}

/**
 * 3. Storekeeper submits SIV. Junior goes to PENDING_COUNTERSIGNATURE; Senior issues immediately.
 */
export async function submitSiv(
  storekeeperUserId: string,
  sessionId: string,
  lastReauthAt: Date | null,
  sivId: string,
  ipAddress?: string,
  userAgent?: string,
) {
  assertReauthRecent(lastReauthAt);

  const siv = await prisma.siv.findUnique({
    where: { id: sivId },
    include: {
      items: true,
      requisition: { select: { requestedById: true, requisitionNumber: true } },
    },
  });

  if (!siv) throw HttpError.notFound("SIV not found.");
  if (siv.status !== "DRAFT")
    throw HttpError.conflict("SIV is not in DRAFT status.");
  if (siv.issuedById !== storekeeperUserId)
    throw HttpError.forbidden(
      "Only the issuing Storekeeper can submit this SIV.",
    );

  // Check if all lines are Nil
  const allNil = siv.items.every((i) => Number(i.quantityIssued) === 0);

  return prisma.$transaction(async (tx) => {
    if (allNil) {
      // Cancel SIV and reject requisition for insufficient stock
      await tx.siv.update({
        where: { id: sivId },
        data: {
          status: "CANCELLED",
          cancelReason: "All items Nil (insufficient stock)",
        },
      });

      await tx.requisition.update({
        where: { id: siv.requisitionId },
        data: { status: RequisitionStatus.REJECTED_INSUFFICIENT_STOCK },
      });

      for (const line of siv.items) {
        await tx.requisitionItem.update({
          where: { id: line.requisitionItemId },
          data: { quantityIssued: 0, lineOutcome: "NIL" },
        });
      }

      await tx.requisitionEvent.create({
        data: {
          requisitionId: siv.requisitionId,
          action: "REJECTED_NO_STOCK",
          fromStatus: RequisitionStatus.PENDING_STORES_VERIFICATION,
          toStatus: RequisitionStatus.REJECTED_INSUFFICIENT_STOCK,
          actorId: storekeeperUserId,
          note: "Requisition rejected due to zero stock on all items.",
        },
      });

      return { actionTaken: "REJECTED_NO_STOCK" };
    }

    const storekeeperUser = await tx.user.findUnique({
      where: { id: storekeeperUserId },
      select: {
        fullName: true,
        rank: true,
        signatureImages: { where: { isActive: true }, take: 1 },
      },
    });

    // Create signature record
    const contentHash = generateDocumentContentHash(siv);
    await tx.documentSignature.create({
      data: {
        capacity: "STORE_KEEPER",
        sivId,
        signerId: storekeeperUserId,
        signerNameSnapshot: storekeeperUser?.fullName ?? "Unknown",
        signerRankSnapshot: storekeeperUser?.rank ?? null,
        signatureImageId: storekeeperUser?.signatureImages[0]?.id ?? null,
        contentHash,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
        sessionId,
      },
    });

    if (siv.requiresCountersignature) {
      // Junior storekeeper -> Send for countersignature
      await tx.siv.update({
        where: { id: sivId },
        data: { status: "PENDING_COUNTERSIGNATURE" },
      });

      // Notify senior storekeepers
      const seniors = await tx.user.findMany({
        where: {
          stationId: siv.stationId,
          userRoles: {
            some: { status: "ACTIVE", role: { code: "SENIOR_STORE_KEEPER" } },
          },
        },
        select: { id: true },
      });

      if (seniors.length > 0) {
        await tx.notification.createMany({
          data: seniors.map((s) => ({
            userId: s.id,
            type: "SIV_PENDING_COUNTERSIGNATURE",
            title: "SIV Awaiting Countersignature",
            body: `SIV for requisition ${siv.requisition.requisitionNumber} requires your countersignature.`,
            linkPath: `/stores/sivs/${sivId}`,
            recordType: "Siv",
            recordId: sivId,
          })),
        });
      }

      return { actionTaken: "PENDING_COUNTERSIGNATURE" };
    } else {
      // Senior storekeeper issuing directly without countersignature
      await executeStockIssueTransaction(tx, sivId, storekeeperUserId);
      return { actionTaken: "ISSUED" };
    }
  });
}

/**
 * 4. Senior Storekeeper countersigns and executes issue.
 */
export async function countersignAndIssueSiv(
  seniorUserId: string,
  sessionId: string,
  lastReauthAt: Date | null,
  sivId: string,
  ipAddress?: string,
  userAgent?: string,
) {
  assertReauthRecent(lastReauthAt);

  const siv = await prisma.siv.findUnique({
    where: { id: sivId },
    include: { issuedBy: true },
  });

  if (!siv) throw HttpError.notFound("SIV not found.");
  if (siv.status !== "PENDING_COUNTERSIGNATURE") {
    throw HttpError.conflict("SIV is not awaiting countersignature.");
  }
  if (siv.issuedById === seniorUserId) {
    throw HttpError.forbidden(
      "Separation of duties: Issuer cannot countersign their own SIV.",
    );
  }

  const seniorUser = await prisma.user.findUnique({
    where: { id: seniorUserId },
    include: {
      userRoles: { include: { role: true }, where: { status: "ACTIVE" } },
      signatureImages: { where: { isActive: true }, take: 1 },
    },
  });

  const isSenior = seniorUser?.userRoles.some(
    (ur) => ur.role.code === "SENIOR_STORE_KEEPER",
  );
  if (!isSenior) {
    throw HttpError.forbidden(
      "Only a Senior Storekeeper can countersign SIVs.",
    );
  }

  const contentHash = generateDocumentContentHash(siv);

  return prisma.$transaction(async (tx) => {
    await tx.documentSignature.create({
      data: {
        capacity: "SUPERVISING_OFFICER",
        sivId,
        signerId: seniorUserId,
        signerNameSnapshot: seniorUser?.fullName ?? "Unknown",
        signerRankSnapshot: seniorUser?.rank ?? null,
        signatureImageId: seniorUser?.signatureImages?.[0]?.id ?? null,
        contentHash,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
        sessionId,
      },
    });

    await tx.siv.update({
      where: { id: sivId },
      data: {
        countersignedById: seniorUserId,
        countersignedAt: new Date(),
      },
    });

    await executeStockIssueTransaction(tx, sivId, seniorUserId);
    return { success: true };
  });
}
