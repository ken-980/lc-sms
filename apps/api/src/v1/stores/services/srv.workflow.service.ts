/**
 * @file Atomic workflow transitions for Stores Receipt Vouchers (SRV):
 * submit, return, post (including OPENING_BALANCE confirmation), and cancel.
 */
import { createHash } from "node:crypto";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { record } from "../../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import { computeSrvCosting } from "./srv.costing";
import { getSrvSettings } from "./srv.service";

const REAUTH_MAX_AGE_MS = 5 * 60 * 1000;
const SEQUENCE_RETRY_MAX = 5;

export interface SrvActorContext {
  actorId: string;
  sessionId: string;
  lastReauthAt: Date | null;
  stationId: string;
  roles: string[];
  ipAddress?: string;
  userAgent?: string;
}

function assertRecentReauth(lastReauthAt: Date | null): void {
  if (!lastReauthAt) {
    throw HttpError.unauthorized(
      "Re-authentication required to sign documents.",
      "REAUTH_REQUIRED",
    );
  }
  if (Date.now() - lastReauthAt.getTime() > REAUTH_MAX_AGE_MS) {
    throw HttpError.unauthorized(
      "Re-authentication has expired. Please re-authenticate and retry.",
      "REAUTH_REQUIRED",
    );
  }
}

function computeSrvContentHash(srv: {
  id: string;
  stationId: string;
  entrySource: string;
  receiptDate: Date;
  invoiceNumber: string | null;
  invoiceExclusiveTotal: Prisma.Decimal | null;
  vatAmount: Prisma.Decimal | null;
  invoiceTotal: Prisma.Decimal | null;
  totalValue: Prisma.Decimal;
  items: Array<{
    lineNumber: number;
    itemId: string;
    folioId: string;
    receiptUnitId: string;
    conversionFactor: Prisma.Decimal;
    quantityReceived: Prisma.Decimal;
    quantityAccepted: Prisma.Decimal;
    baseQuantityAccepted: Prisma.Decimal;
    unitPrice: Prisma.Decimal;
    ledgerUnitCost: Prisma.Decimal;
    ledgerValue: Prisma.Decimal;
  }>;
}): string {
  const payload = JSON.stringify({
    id: srv.id,
    stationId: srv.stationId,
    entrySource: srv.entrySource,
    receiptDate: srv.receiptDate.toISOString(),
    invoiceNumber: srv.invoiceNumber,
    invoiceExclusiveTotal: srv.invoiceExclusiveTotal?.toString() ?? null,
    vatAmount: srv.vatAmount?.toString() ?? null,
    invoiceTotal: srv.invoiceTotal?.toString() ?? null,
    totalValue: srv.totalValue.toString(),
    items: srv.items.map((i) => ({
      lineNumber: i.lineNumber,
      itemId: i.itemId,
      folioId: i.folioId,
      receiptUnitId: i.receiptUnitId,
      conversionFactor: i.conversionFactor.toString(),
      quantityReceived: i.quantityReceived.toString(),
      quantityAccepted: i.quantityAccepted.toString(),
      baseQuantityAccepted: i.baseQuantityAccepted.toString(),
      unitPrice: i.unitPrice.toString(),
      ledgerUnitCost: i.ledgerUnitCost.toString(),
      ledgerValue: i.ledgerValue.toString(),
    })),
  });
  return createHash("sha256").update(payload).digest("hex");
}

/**
 * Allocates the next `SRV-<year>-<7 digits>` sequence number with retry on
 * first-use unique-constraint races.
 */
async function allocateSrvNumber(
  tx: Prisma.TransactionClient,
  stationId: string,
  year: number,
): Promise<string> {
  for (let attempt = 0; attempt < SEQUENCE_RETRY_MAX; attempt++) {
    try {
      const seq = await tx.documentSequence.upsert({
        where: {
          documentType_stationId_year: {
            documentType: "SRV",
            stationId,
            year,
          },
        },
        update: {
          lastNumber: { increment: 1 },
        },
        create: {
          documentType: "SRV",
          stationId,
          year,
          lastNumber: 1,
        },
      });

      const padded = String(seq.lastNumber).padStart(7, "0");
      return `SRV-${year}-${padded}`;
    } catch (error: unknown) {
      const isUniqueConflict =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: string }).code === "P2002";
      if (!isUniqueConflict || attempt === SEQUENCE_RETRY_MAX - 1) {
        throw error;
      }
    }
  }
  throw HttpError.conflict("Could not allocate SRV sequence number.");
}

async function notifyStationRole(
  tx: Prisma.TransactionClient,
  stationId: string,
  roleCodes: string[],
  title: string,
  message: string,
  type: string,
): Promise<void> {
  const users = await tx.user.findMany({
    where: {
      stationId,
      userRoles: { some: { role: { code: { in: roleCodes } } } },
    },
    select: { id: true },
  });
  if (users.length === 0) return;

  await tx.notification
    .createMany({
      data: users.map((u) => ({ userId: u.id, type, title, message })),
      skipDuplicates: true,
    })
    .catch(() => undefined);
}

/**
 * Submits a `DRAFT` SRV for verification: checks re-auth, active signature image,
 * accepted lines, required photos, computes costs, allocates SRV number (unless
 * `OPENING_BALANCE`), signs with capacity `STORE_KEEPER`, and moves to
 * `PENDING_VERIFICATION`.
 *
 * @param {SrvActorContext} actor Recorder context.
 * @param {string} srvId Target SRV UUID.
 * @returns {Promise<unknown>} Updated SRV.
 */
export async function submitSrv(actor: SrvActorContext, srvId: string) {
  assertRecentReauth(actor.lastReauthAt);

  const signatureImage = await prisma.userSignature.findFirst({
    where: { userId: actor.actorId, isActive: true },
    select: { id: true },
  });
  if (!signatureImage) {
    throw HttpError.unprocessable(
      "An active signature image is required before submitting an SRV.",
      "SIGNATURE_REQUIRED",
    );
  }

  const settings = await getSrvSettings();

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT id FROM srvs WHERE id = ${srvId}::uuid FOR UPDATE`;

    const srv = await tx.srv.findFirst({
      where: { id: srvId, stationId: actor.stationId },
      include: {
        items: { orderBy: { lineNumber: "asc" } },
        documents: { where: { removedAt: null } },
      },
    });

    if (!srv) throw HttpError.notFound("SRV not found at this station.");
    if (srv.status !== "DRAFT") {
      throw HttpError.conflict("Only DRAFT SRVs can be submitted.", {
        code: ErrorCode.INVALID_STATUS_TRANSITION,
      });
    }
    if (srv.recordedById !== actor.actorId) {
      throw HttpError.forbidden("Only the SRV recorder can submit this draft.");
    }

    const hasAcceptedLine = srv.items.some(
      (i) => Number(i.quantityAccepted) > 0,
    );
    if (!hasAcceptedLine) {
      throw HttpError.unprocessable(
        "At least one SRV line must have quantityAccepted > 0.",
        ErrorCode.VALIDATION_ERROR,
      );
    }

    if (srv.entrySource === "CONTRACT_DELIVERY") {
      if (settings.contractPhotoRequired && srv.contractId) {
        const contractPhotoCount = await tx.storedDocument.count({
          where: { contractId: srv.contractId, removedAt: null },
        });
        if (contractPhotoCount === 0) {
          throw HttpError.unprocessable(
            "Contract photo is required before submitting a CONTRACT_DELIVERY SRV.",
            "CONTRACT_PHOTO_REQUIRED",
          );
        }
      }
      if (settings.invoicePhotoRequired) {
        const hasInvoice = srv.documents.some((d) => d.kind === "TAX_INVOICE");
        if (!hasInvoice) {
          throw HttpError.unprocessable(
            "TAX_INVOICE photo is required before submitting a CONTRACT_DELIVERY SRV.",
            "INVOICE_PHOTO_REQUIRED",
          );
        }
      }
    }

    // Compute costing before leaving DRAFT
    const costing = computeSrvCosting(
      srv.items.map((l) => ({
        lineNumber: l.lineNumber,
        baseQuantityAccepted: Number(l.baseQuantityAccepted),
        unitPrice: Number(l.unitPrice),
      })),
      {
        costBasis:
          srv.entrySource === "OPENING_BALANCE"
            ? "TAX_EXCLUSIVE"
            : settings.costBasis,
        invoiceExclusiveTotal:
          srv.invoiceExclusiveTotal != null
            ? Number(srv.invoiceExclusiveTotal)
            : null,
        invoiceTotal:
          srv.invoiceTotal != null ? Number(srv.invoiceTotal) : null,
      },
    );

    const costByLine = new Map(costing.lines.map((c) => [c.lineNumber, c]));
    for (const item of srv.items) {
      const c = costByLine.get(item.lineNumber);
      if (!c) continue;
      await tx.srvItem.update({
        where: { id: item.id },
        data: {
          amount: new Prisma.Decimal(c.amount),
          taxAllocated: new Prisma.Decimal(c.taxAllocated),
          ledgerUnitCost: new Prisma.Decimal(c.ledgerUnitCost),
          ledgerValue: new Prisma.Decimal(c.ledgerValue),
        },
      });
    }

    const srvNumber =
      srv.entrySource === "OPENING_BALANCE"
        ? null
        : (srv.srvNumber ??
          (await allocateSrvNumber(
            tx,
            actor.stationId,
            srv.receiptDate.getUTCFullYear(),
          )));

    const refreshed = await tx.srv.findUniqueOrThrow({
      where: { id: srv.id },
      include: { items: { orderBy: { lineNumber: "asc" } } },
    });

    const contentHash = computeSrvContentHash({
      ...refreshed,
      totalValue: new Prisma.Decimal(costing.totalValue),
    });

    const signer = await tx.user.findUniqueOrThrow({
      where: { id: actor.actorId },
      select: { fullName: true },
    });

    await tx.documentSignature.create({
      data: {
        capacity: "STORE_KEEPER",
        signerNameSnapshot: signer.fullName,
        contentHash,
        sessionId: actor.sessionId,
        ipAddress: actor.ipAddress ?? null,
        userAgent: actor.userAgent ?? null,
        srv: { connect: { id: srv.id } },
        signer: { connect: { id: actor.actorId } },
        signatureImage: { connect: { id: signatureImage.id } },
      },
    });

    const updatedSrv = await tx.srv.update({
      where: { id: srv.id },
      data: {
        srvNumber,
        totalValue: new Prisma.Decimal(costing.totalValue),
        status: "PENDING_VERIFICATION",
      },
    });

    await tx.srvEvent.create({
      data: {
        srvId: srv.id,
        action: "SUBMITTED",
        fromStatus: "DRAFT",
        toStatus: "PENDING_VERIFICATION",
        actorId: actor.actorId,
        note: srvNumber
          ? `Submitted as ${srvNumber}`
          : "Submitted opening balance",
      },
    });

    await record(
      {
        actorId: actor.actorId,
        action: "SRV_SUBMITTED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "Srv",
        recordId: srv.id,
        newValues: { srvNumber, totalValue: costing.totalValue },
        result: AuditResult.SUCCESS,
        sessionId: actor.sessionId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    const notifyRoles =
      srv.entrySource === "OPENING_BALANCE"
        ? ["SENIOR_STORE_KEEPER"]
        : ["SENIOR_STORE_KEEPER"];
    await notifyStationRole(
      tx,
      actor.stationId,
      notifyRoles,
      "SRV Pending Verification",
      `SRV ${srvNumber ?? "Opening Balance"} is awaiting verification.`,
      "SRV_SUBMITTED",
    );

    return updatedSrv;
  });
}

/**
 * Returns a `PENDING_VERIFICATION` SRV back to `DRAFT`, voids the recorder's
 * signature, logs `RETURNED`, and notifies the recorder.
 *
 * @param {SrvActorContext} actor Verifier context.
 * @param {string} srvId Target SRV UUID.
 * @param {string} note Required return note.
 * @returns {Promise<unknown>} Updated SRV.
 */
export async function returnSrv(
  actor: SrvActorContext,
  srvId: string,
  note: string,
) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT id FROM srvs WHERE id = ${srvId}::uuid FOR UPDATE`;

    const srv = await tx.srv.findFirst({
      where: { id: srvId, stationId: actor.stationId },
      select: { id: true, status: true, recordedById: true, srvNumber: true },
    });

    if (!srv) throw HttpError.notFound("SRV not found at this station.");
    if (srv.status !== "PENDING_VERIFICATION") {
      throw HttpError.conflict(
        "Only PENDING_VERIFICATION SRVs can be returned.",
        { code: ErrorCode.INVALID_STATUS_TRANSITION },
      );
    }

    await tx.documentSignature.updateMany({
      where: {
        srvId: srv.id,
        capacity: "STORE_KEEPER",
        voidedAt: null,
      },
      data: {
        voidedAt: new Date(),
        voidedReason: note,
      },
    });

    const updated = await tx.srv.update({
      where: { id: srv.id },
      data: {
        status: "DRAFT",
        verifiedById: null,
        verifiedAt: null,
      },
    });

    await tx.srvEvent.create({
      data: {
        srvId: srv.id,
        action: "RETURNED",
        fromStatus: "PENDING_VERIFICATION",
        toStatus: "DRAFT",
        actorId: actor.actorId,
        note,
      },
    });

    await record(
      {
        actorId: actor.actorId,
        action: "SRV_RETURNED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "Srv",
        recordId: srv.id,
        newValues: { note },
        result: AuditResult.SUCCESS,
        sessionId: actor.sessionId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    await tx.notification
      .create({
        data: {
          userId: srv.recordedById,
          type: "SRV_RETURNED",
          title: "SRV Returned to Draft",
          body: `SRV ${srv.srvNumber ?? srv.id} was returned: ${note}`,
        },
      })
      .catch(() => undefined);

    return updated;
  });
}

/**
 * Posts a `PENDING_VERIFICATION` SRV (including `OPENING_BALANCE` confirmation)
 * atomically: locks SRV, verifies signature content hash, locks `StockFolio` rows
 * in ascending `id`, updates SRV to `POSTED` first, inserts `StockLedgerEntry`
 * rows, updates `StockFolio.averageUnitCost` (never writing `balance`), and audits.
 *
 * @param {SrvActorContext} actor Verifier context.
 * @param {string} srvId Target SRV UUID.
 * @returns {Promise<unknown>} Posted SRV.
 */
export async function postSrv(actor: SrvActorContext, srvId: string) {
  assertRecentReauth(actor.lastReauthAt);

  const signatureImage = await prisma.userSignature.findFirst({
    where: { userId: actor.actorId, isActive: true },
    select: { id: true },
  });
  if (!signatureImage) {
    throw HttpError.unprocessable(
      "An active signature image is required before posting an SRV.",
      "SIGNATURE_REQUIRED",
    );
  }

  return prisma.$transaction(async (tx) => {
    // 1. Lock SRV
    await tx.$executeRaw`SELECT id FROM srvs WHERE id = ${srvId}::uuid FOR UPDATE`;

    const srv = await tx.srv.findFirst({
      where: { id: srvId, stationId: actor.stationId },
      include: {
        items: { orderBy: { lineNumber: "asc" } },
        signatures: {
          where: { capacity: "STORE_KEEPER", voidedAt: null },
          orderBy: { signedAt: "desc" },
          take: 1,
        },
      },
    });

    if (!srv) throw HttpError.notFound("SRV not found at this station.");

    // 2. Check PENDING_VERIFICATION & verifier segregation rules
    if (srv.status !== "PENDING_VERIFICATION") {
      throw HttpError.conflict(
        "Only PENDING_VERIFICATION SRVs can be posted.",
        { code: ErrorCode.INVALID_STATUS_TRANSITION },
      );
    }

    const recorderRoles = await tx.userRole.findMany({
      where: { userId: srv.recordedById },
      include: { role: { select: { code: true } } },
    });
    const recorderRoleSet = new Set(recorderRoles.map((r) => r.role.code));
    const recorderIsSenior = recorderRoleSet.has("SENIOR_STORE_KEEPER");

    if (recorderIsSenior) {
      if (!actor.roles.includes("STOCK_CONTROL_OFFICER")) {
        throw HttpError.forbidden(
          "An SRV recorded by a Senior Storekeeper must be posted by a Stock Control Officer.",
          ErrorCode.FORBIDDEN,
        );
      }
    } else {
      if (
        !actor.roles.includes("SENIOR_STORE_KEEPER") ||
        actor.actorId === srv.recordedById
      ) {
        throw HttpError.forbidden(
          "A Senior Storekeeper other than the recorder must verify and post this SRV.",
          ErrorCode.FORBIDDEN,
        );
      }
    }

    const recorderSig = srv.signatures[0];
    const currentHash = computeSrvContentHash(srv);
    if (!recorderSig || recorderSig.contentHash !== currentHash) {
      throw HttpError.conflict(
        "SRV content hash no longer matches the recorder's signature.",
        { code: ErrorCode.CONFLICT },
      );
    }

    // Opening balance duplicate guard per folio
    if (srv.entrySource === "OPENING_BALANCE") {
      const folioIds = Array.from(new Set(srv.items.map((i) => i.folioId)));
      if (folioIds.length > 0) {
        const existingOpening = await tx.stockLedgerEntry.findFirst({
          where: {
            folioId: { in: folioIds },
            entryType: "OPENING_BALANCE",
          },
          select: { folioId: true },
        });
        if (existingOpening) {
          throw HttpError.conflict(
            "An opening balance has already been recorded for one or more folios on this SRV.",
            { code: ErrorCode.CONFLICT },
          );
        }
      }
    }

    // 3. Lock StockFolio rows in ascending id order
    const uniqueFolioIds = Array.from(
      new Set(srv.items.map((i) => i.folioId)),
    ).sort();

    for (const folioId of uniqueFolioIds) {
      await tx.$executeRaw`SELECT id FROM stock_folios WHERE id = ${folioId}::uuid FOR UPDATE`;
    }

    const folios = await tx.stockFolio.findMany({
      where: { id: { in: uniqueFolioIds } },
      select: { id: true, balance: true, averageUnitCost: true },
    });
    const folioMap = new Map(folios.map((f) => [f.id, f]));

    const now = new Date();

    // 4. Update SRV to POSTED first (DB requires POSTED SRV before ledger rows)
    const postedSrv = await tx.srv.update({
      where: { id: srv.id },
      data: {
        status: "POSTED",
        verifiedById: actor.actorId,
        verifiedAt: now,
        postedAt: now,
      },
    });

    const verifier = await tx.user.findUniqueOrThrow({
      where: { id: actor.actorId },
      select: { fullName: true },
    });

    await tx.documentSignature.create({
      data: {
        capacity: "SUPERVISING_OFFICER",
        signerNameSnapshot: verifier.fullName,
        contentHash: currentHash,
        sessionId: actor.sessionId,
        ipAddress: actor.ipAddress ?? null,
        userAgent: actor.userAgent ?? null,
        srv: { connect: { id: srv.id } },
        signer: { connect: { id: actor.actorId } },
        signatureImage: { connect: { id: signatureImage.id } },
      },
    });

    // Track weighted average cost per folio across lines in this SRV
    const runningBalance = new Map<string, number>();
    const runningAvgCost = new Map<string, number>();
    for (const f of folios) {
      runningBalance.set(f.id, Number(f.balance));
      runningAvgCost.set(f.id, Number(f.averageUnitCost));
    }

    // 5. Insert StockLedgerEntry per line with baseQuantityAccepted > 0
    for (const line of srv.items) {
      const baseQty = Number(line.baseQuantityAccepted);
      if (baseQty <= 0) continue;

      const folio = folioMap.get(line.folioId);
      if (!folio) {
        throw HttpError.notFound(`Stock folio ${line.folioId} not found.`);
      }

      const prevBal = runningBalance.get(line.folioId) ?? 0;
      const prevAvg = runningAvgCost.get(line.folioId) ?? 0;
      const nextBal = prevBal + baseQty;
      const unitCost = Number(line.ledgerUnitCost);
      const totalValue = Number(line.ledgerValue);

      const entryType =
        srv.entrySource === "OPENING_BALANCE" ? "OPENING_BALANCE" : "RECEIPT";

      await tx.stockLedgerEntry.create({
        data: {
          folioId: line.folioId,
          entryType,
          quantityIn: new Prisma.Decimal(baseQty),
          quantityOut: new Prisma.Decimal(0),
          balanceAfter: new Prisma.Decimal(nextBal),
          unitCost: new Prisma.Decimal(unitCost),
          totalValue: new Prisma.Decimal(totalValue),
          srvId: srv.id,
          createdById: actor.actorId,
        },
      });

      const nextAvg =
        nextBal > 0
          ? (prevBal * prevAvg + baseQty * unitCost) / nextBal
          : prevAvg;

      runningBalance.set(line.folioId, nextBal);
      runningAvgCost.set(line.folioId, nextAvg);
    }

    // 6. Update StockFolio.averageUnitCost only (never overwrite balance directly)
    for (const folioId of uniqueFolioIds) {
      const nextAvg = runningAvgCost.get(folioId);
      if (nextAvg !== undefined) {
        await tx.stockFolio.update({
          where: { id: folioId },
          data: { averageUnitCost: new Prisma.Decimal(nextAvg.toFixed(4)) },
        });
      }
    }

    await tx.srvEvent.create({
      data: {
        srvId: srv.id,
        action: "POSTED",
        fromStatus: "PENDING_VERIFICATION",
        toStatus: "POSTED",
        actorId: actor.actorId,
        note: "Verified and posted to stock ledger",
      },
    });

    await record(
      {
        actorId: actor.actorId,
        action: "SRV_POSTED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "Srv",
        recordId: srv.id,
        newValues: { srvNumber: srv.srvNumber, totalValue: srv.totalValue },
        result: AuditResult.SUCCESS,
        sessionId: actor.sessionId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    await tx.notification
      .create({
        data: {
          userId: srv.recordedById,
          type: "SRV_POSTED",
          title: "SRV Posted",
          body: `SRV ${srv.srvNumber ?? "Opening Balance"} has been posted to the ledger.`,
        },
      })
      .catch(() => undefined);

    return postedSrv;
  });
}

/**
 * Cancels a `DRAFT` SRV (recorder only) or a `PENDING_VERIFICATION` SRV
 * (recorder or verifier).
 *
 * @param {SrvActorContext} actor Caller context.
 * @param {string} srvId Target SRV UUID.
 * @param {string} reason Required cancellation reason.
 * @returns {Promise<unknown>} Cancelled SRV.
 */
export async function cancelSrv(
  actor: SrvActorContext,
  srvId: string,
  reason: string,
) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT id FROM srvs WHERE id = ${srvId}::uuid FOR UPDATE`;

    const srv = await tx.srv.findFirst({
      where: { id: srvId, stationId: actor.stationId },
      select: {
        id: true,
        status: true,
        recordedById: true,
        verifiedById: true,
      },
    });

    if (!srv) throw HttpError.notFound("SRV not found at this station.");

    if (srv.status === "DRAFT") {
      if (srv.recordedById !== actor.actorId) {
        throw HttpError.forbidden("Only the recorder can cancel a DRAFT SRV.");
      }
    } else if (srv.status === "PENDING_VERIFICATION") {
      const canCancel =
        srv.recordedById === actor.actorId ||
        actor.roles.includes("SENIOR_STORE_KEEPER") ||
        actor.roles.includes("STOCK_CONTROL_OFFICER");
      if (!canCancel) {
        throw HttpError.forbidden(
          "Only the recorder or a verifier can cancel a PENDING_VERIFICATION SRV.",
        );
      }
    } else {
      throw HttpError.conflict(
        `Cannot cancel an SRV in ${srv.status} status.`,
        { code: ErrorCode.INVALID_STATUS_TRANSITION },
      );
    }

    const now = new Date();
    const updated = await tx.srv.update({
      where: { id: srv.id },
      data: {
        status: "CANCELLED",
        cancelledById: actor.actorId,
        cancelledAt: now,
        cancelReason: reason,
      },
    });

    await tx.srvEvent.create({
      data: {
        srvId: srv.id,
        action: "CANCELLED",
        fromStatus: srv.status,
        toStatus: "CANCELLED",
        actorId: actor.actorId,
        note: reason,
      },
    });

    await record(
      {
        actorId: actor.actorId,
        action: "SRV_CANCELLED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "Srv",
        recordId: srv.id,
        newValues: { reason },
        result: AuditResult.SUCCESS,
        sessionId: actor.sessionId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return updated;
  });
}
