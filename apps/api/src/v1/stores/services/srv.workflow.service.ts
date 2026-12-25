/**
 * @file Rewired SRV posting and post-preview using `writeLedgerEntries` and
 * `previewLedgerEntries` (quantities-only, no prices/taxes/averageUnitCost).
 */
import { createHash } from "node:crypto";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { record } from "../../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import {
  previewLedgerEntries,
  writeLedgerEntries,
  type LedgerTypeCode,
  type LedgerWriteEntryType,
  type LedgerWriteInput,
} from "./ledger.writer.service";
import { getSrvSettings } from "./srv.service";

const REAUTH_MAX_AGE_MS = 5 * 60 * 1000;
const SEQUENCE_RETRY_MAX = 5;

export interface WorkflowActor {
  actorId: string;
  stationId: string;
  roles: string[];
}

export interface SrvActorContext {
  actorId: string;
  sessionId: string;
  lastReauthAt: Date | null;
  stationId: string;
  roles: string[];
  ipAddress?: string;
  userAgent?: string;
}

function assertStationAccess(actor: WorkflowActor, srvStationId: string) {
  if (actor.roles.includes("SUPER_ADMIN")) return;
  if (actor.stationId !== srvStationId) {
    throw HttpError.forbidden("SRV belongs to another station.");
  }
}

export async function returnSrvForRework(
  actor: WorkflowActor,
  srvId: string,
  reason?: string,
) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT id FROM srvs WHERE id = ${srvId}::uuid FOR UPDATE`;

    const srv = await tx.srv.findFirst({
      where: { id: srvId, stationId: actor.stationId },
      select: { id: true, status: true, srvNumber: true, recordedById: true },
    });
    if (!srv) throw HttpError.notFound("SRV not found at this station.");
    assertStationAccess(actor, actor.stationId);

    if (srv.status !== "PENDING_VERIFICATION") {
      throw HttpError.conflict(
        "Only PENDING_VERIFICATION SRVs can be returned.",
        { code: ErrorCode.INVALID_STATUS_TRANSITION },
      );
    }

    const note = reason?.trim() || "Returned for rework";
    await tx.documentSignature.updateMany({
      where: { srvId: srv.id, capacity: "STORE_KEEPER", voidedAt: null },
      data: { voidedAt: new Date(), voidedReason: note },
    });
    const updated = await tx.srv.update({
      where: { id: srv.id },
      data: { status: "DRAFT", verifiedById: null, verifiedAt: null },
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
        newValues: { reason: note },
        result: AuditResult.SUCCESS,
      },
      tx,
    );
    await tx.notification.create({
      data: {
        userId: srv.recordedById,
        type: "SRV_RETURNED",
        title: "SRV Returned to Draft",
        body: `SRV ${srv.srvNumber ?? srv.id} was returned: ${note}`,
      },
    });

    return updated;
  });
}

export function mapSrvSourceToEntryType(
  entrySource: string,
): LedgerWriteEntryType {
  switch (entrySource) {
    case "OPENING_BALANCE":
      return "OPENING_BALANCE";
    case "DONATION":
      return "DONATION";
    case "RETURN":
      return "RETURN";
    case "TRANSFER_IN":
      return "TRANSFER_IN";
    case "CONTRACT_DELIVERY":
    case "OTHER":
    default:
      return "RECEIPT";
  }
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
  receiptVoucherNumber?: string | null;
  invoiceNumber: string | null;
  items: Array<{
    lineNumber: number;
    itemId: string;
    folioId: string;
    receiptUnitId: string;
    conversionFactor: Prisma.Decimal;
    quantityReceived: Prisma.Decimal;
    quantityAccepted: Prisma.Decimal;
    baseQuantityAccepted: Prisma.Decimal;
    targetLedgerType?: LedgerTypeCode | null;
  }>;
}): string {
  const payload = JSON.stringify({
    id: srv.id,
    stationId: srv.stationId,
    entrySource: srv.entrySource,
    receiptDate: srv.receiptDate.toISOString(),
    receiptVoucherNumber: srv.receiptVoucherNumber ?? null,
    invoiceNumber: srv.invoiceNumber,
    items: srv.items.map((i) => ({
      lineNumber: i.lineNumber,
      itemId: i.itemId,
      folioId: i.folioId,
      receiptUnitId: i.receiptUnitId,
      conversionFactor: i.conversionFactor.toString(),
      quantityReceived: i.quantityReceived.toString(),
      quantityAccepted: i.quantityAccepted.toString(),
      baseQuantityAccepted: i.baseQuantityAccepted.toString(),
      targetLedgerType: i.targetLedgerType ?? null,
    })),
  });
  return createHash("sha256").update(payload).digest("hex");
}

function buildSrvLedgerInputs(
  srv: {
    id: string;
    stationId: string;
    entrySource: string;
    receiptVoucherNumber?: string | null;
    srvNumber?: string | null;
    receivedFrom?: string | null;
    onAccountOf?: string | null;
    items: Array<{
      itemId: string;
      folioId: string;
      baseQuantityAccepted: Prisma.Decimal;
      targetLedgerType?: LedgerTypeCode | null;
    }>;
  },
  actor: {
    actorId: string;
    signerNameSnapshot: string;
    signatureImageId: string | null;
  },
): LedgerWriteInput[] {
  const entryType = mapSrvSourceToEntryType(srv.entrySource);
  const voucherLabel =
    srv.entrySource === "OPENING_BALANCE"
      ? null
      : (srv.receiptVoucherNumber ?? srv.srvNumber ?? null);

  return srv.items
    .filter((line) => Number(line.baseQuantityAccepted) > 0)
    .map((line) => ({
      stationId: srv.stationId,
      folioId: line.folioId,
      itemId: line.itemId,
      entryType,
      quantityIn: Number(line.baseQuantityAccepted),
      quantityOut: 0,
      voucherLabel,
      partyLabel: srv.receivedFrom ?? null,
      purpose: srv.onAccountOf ? srv.onAccountOf.slice(0, 200) : null,
      actorId: actor.actorId,
      signerNameSnapshot: actor.signerNameSnapshot,
      signatureImageId: actor.signatureImageId,
      targetLedgerType: line.targetLedgerType ?? null,
      srvId: srv.id,
    }));
}

async function allocateSrvNumber(
  tx: Prisma.TransactionClient,
  stationId: string,
  year: number,
): Promise<string> {
  for (let attempt = 0; attempt < SEQUENCE_RETRY_MAX; attempt++) {
    try {
      const sequence = await tx.documentSequence.upsert({
        where: {
          documentType_stationId_year: {
            documentType: "SRV",
            stationId,
            year,
          },
        },
        update: { lastNumber: { increment: 1 } },
        create: {
          documentType: "SRV",
          stationId,
          year,
          lastNumber: 1,
        },
      });
      return `SRV-${year}-${String(sequence.lastNumber).padStart(7, "0")}`;
    } catch (error: unknown) {
      const isUniqueConflict =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002";
      if (!isUniqueConflict || attempt === SEQUENCE_RETRY_MAX - 1) {
        throw error;
      }
    }
  }
  throw HttpError.conflict("Could not allocate SRV sequence number.");
}

/**
 * Submits a draft SRV for verification and signs its current contents.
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
    if (!srv.items.some((item) => Number(item.quantityAccepted) > 0)) {
      throw HttpError.unprocessable(
        "At least one SRV line must have quantityAccepted > 0.",
        ErrorCode.VALIDATION_ERROR,
      );
    }
    if (
      srv.entrySource === "CONTRACT_DELIVERY" &&
      settings.invoicePhotoRequired &&
      !srv.documents.some((document) => document.kind === "TAX_INVOICE")
    ) {
      throw HttpError.unprocessable(
        "TAX_INVOICE photo is required before submitting a CONTRACT_DELIVERY SRV.",
        "INVOICE_PHOTO_REQUIRED",
      );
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
    const contentHash = computeSrvContentHash(srv);
    const signer = await tx.user.findUniqueOrThrow({
      where: { id: actor.actorId },
      select: { fullName: true },
    });

    await tx.documentSignature.updateMany({
      where: { srvId: srv.id, capacity: "STORE_KEEPER", voidedAt: null },
      data: {
        voidedAt: new Date(),
        voidedReason: "Superseded by resubmission",
      },
    });

    await tx.documentSignature.create({
      data: {
        capacity: "STORE_KEEPER",
        signerId: actor.actorId,
        signatureImageId: signatureImage.id,
        signerNameSnapshot: signer.fullName,
        contentHash,
        sessionId: actor.sessionId,
        ipAddress: actor.ipAddress ?? null,
        userAgent: actor.userAgent ?? null,
        srvId: srv.id,
      },
    });

    const updatedSrv = await tx.srv.update({
      where: { id: srv.id },
      data: { srvNumber, status: "PENDING_VERIFICATION" },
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
        newValues: {
          srvNumber,
          signatureCapacity: "STORE_KEEPER",
          signatureImageId: signatureImage.id,
          contentHash,
        },
        result: AuditResult.SUCCESS,
        sessionId: actor.sessionId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );
    return updatedSrv;
  });
}

/**
 * Returns a pending SRV to its recorder for correction.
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
      select: { id: true, status: true, srvNumber: true, recordedById: true },
    });
    if (!srv) throw HttpError.notFound("SRV not found at this station.");
    if (srv.status !== "PENDING_VERIFICATION") {
      throw HttpError.conflict(
        "Only PENDING_VERIFICATION SRVs can be returned.",
        { code: ErrorCode.INVALID_STATUS_TRANSITION },
      );
    }

    await tx.documentSignature.updateMany({
      where: { srvId: srv.id, capacity: "STORE_KEEPER", voidedAt: null },
      data: { voidedAt: new Date(), voidedReason: note },
    });
    const updated = await tx.srv.update({
      where: { id: srv.id },
      data: { status: "DRAFT", verifiedById: null, verifiedAt: null },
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
    await tx.notification.create({
      data: {
        userId: srv.recordedById,
        type: "SRV_RETURNED",
        title: "SRV Returned to Draft",
        body: `SRV ${srv.srvNumber ?? srv.id} was returned: ${note}`,
      },
    });
    return updated;
  });
}

/**
 * Computes the read-only post preview for an SRV without mutating state.
 */
export async function previewSrvPost(stationId: string, srvId: string) {
  const srv = await prisma.srv.findFirst({
    where: { id: srvId, stationId },
    include: { items: { orderBy: { lineNumber: "asc" } } },
  });
  if (!srv) throw HttpError.notFound("SRV not found at this station.");

  const inputs = buildSrvLedgerInputs(srv, {
    actorId: srv.recordedById,
    signerNameSnapshot: "",
    signatureImageId: null,
  });

  return prisma.$transaction(async (tx) => {
    const previews = await previewLedgerEntries(tx, inputs);
    return {
      srvId: srv.id,
      status: srv.status,
      entrySource: srv.entrySource,
      lines: previews,
    };
  });
}

/**
 * Posts a `PENDING_VERIFICATION` SRV atomically via `writeLedgerEntries`.
 * Never writes `StockFolio.balance` or `averageUnitCost`.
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
    if (srv.status !== "PENDING_VERIFICATION") {
      throw HttpError.conflict(
        "Only PENDING_VERIFICATION SRVs can be posted.",
        { code: ErrorCode.INVALID_STATUS_TRANSITION },
      );
    }

    if (actor.actorId === srv.recordedById) {
      throw HttpError.forbidden(
        "You cannot verify or post an SRV that you recorded.",
        ErrorCode.FORBIDDEN,
      );
    }

    const recorderRoles = await tx.userRole.findMany({
      where: { userId: srv.recordedById },
      include: { role: { select: { code: true } } },
    });
    const recorderIsSenior = recorderRoles.some(
      (r) => r.role.code === "SENIOR_STORE_KEEPER",
    );

    if (recorderIsSenior) {
      if (!actor.roles.includes("STOCK_CONTROL_OFFICER")) {
        throw HttpError.forbidden(
          "An SRV recorded by a Senior Storekeeper must be posted by a Stock Control Officer.",
          ErrorCode.FORBIDDEN,
        );
      }
    } else if (!actor.roles.includes("SENIOR_STORE_KEEPER")) {
      throw HttpError.forbidden(
        "A Senior Storekeeper must verify and post this SRV.",
        ErrorCode.FORBIDDEN,
      );
    }

    const recorderSig = srv.signatures[0];
    const currentHash = computeSrvContentHash(srv);
    if (!recorderSig || recorderSig.contentHash !== currentHash) {
      throw HttpError.conflict(
        "SRV content hash no longer matches the recorder's signature.",
        { code: ErrorCode.CONFLICT },
      );
    }

    if (srv.entrySource === "OPENING_BALANCE") {
      const folioIds = Array.from(new Set(srv.items.map((i) => i.folioId)));
      if (folioIds.length > 0) {
        const existingOpening = await tx.stockLedgerEntry.findFirst({
          where: {
            folioId: { in: folioIds },
            entryType: "OPENING_BALANCE",
          },
          select: { id: true },
        });
        if (existingOpening) {
          throw HttpError.conflict(
            "An opening balance has already been recorded for one or more folios on this SRV.",
            { code: ErrorCode.CONFLICT },
          );
        }
      }
    }

    const now = new Date();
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
        srvId: srv.id,
        capacity: "SUPERVISING_OFFICER",
        signerId: actor.actorId,
        signerNameSnapshot: verifier.fullName,
        signatureImageId: signatureImage.id,
        contentHash: currentHash,
        sessionId: actor.sessionId,
        ipAddress: actor.ipAddress ?? null,
        userAgent: actor.userAgent ?? null,
      },
    });

    const ledgerInputs = buildSrvLedgerInputs(srv, {
      actorId: actor.actorId,
      signerNameSnapshot: verifier.fullName,
      signatureImageId: signatureImage.id,
    });

    const ledgerEntries = await writeLedgerEntries(tx, ledgerInputs);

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
        newValues: {
          srvNumber: srv.srvNumber,
          entryCount: ledgerEntries.length,
        },
        result: AuditResult.SUCCESS,
        sessionId: actor.sessionId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return postedSrv;
  });
}

/**
 * Cancels a draft or pending-verification SRV.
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
      },
    });
    if (!srv) throw HttpError.notFound("SRV not found at this station.");

    if (srv.status === "DRAFT") {
      if (srv.recordedById !== actor.actorId) {
        throw HttpError.forbidden("Only the recorder can cancel a DRAFT SRV.");
      }
    } else if (srv.status === "PENDING_VERIFICATION") {
      const mayCancel =
        srv.recordedById === actor.actorId ||
        actor.roles.includes("SENIOR_STORE_KEEPER") ||
        actor.roles.includes("STOCK_CONTROL_OFFICER");
      if (!mayCancel) {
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
