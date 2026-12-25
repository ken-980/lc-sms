/**
 * @file Service operations for SRV drafts, line derivation, non-blocking
 * warnings, queries, and print payloads.
 */
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { record } from "../../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import type {
  CreateSrvBody,
  ListSrvsQuery,
  PutSrvLinesBody,
  UpdateSrvDraftBody,
} from "../schemas/srv.schema";
import type { SrvWarning } from "./srv.costing";

function isWholeNumber(value: number): boolean {
  return Math.abs(value - Math.round(value)) < 1e-9;
}

export interface SrvSignatureDto {
  id: string;
  capacity: string;
  role: string;
  signerId: string;
  signerName: string;
  signerRank: string | null;
  signatureImageId: string | null;
  contentHash: string | null;
  signedAt: string | null;
  isSnapshot: boolean;
  imageUrl: string | null;
  signatureImageUrl: string | null;
}

/**
 * Reads `stock_cost_basis` and photo requirement settings with safe defaults.
 *
 * @returns {Promise<{ invoicePhotoRequired: boolean; contractPhotoRequired: boolean }>}
 */
export async function getSrvSettings() {
  const rows = await prisma.systemSetting.findMany({
    where: {
      key: {
        in: ["srv_invoice_photo_required", "contract_photo_required"],
      },
    },
  });

  const map = new Map<string, unknown>();
  for (const r of rows) map.set(r.key, r.value);

  return {
    invoicePhotoRequired: map.get("srv_invoice_photo_required") !== false,
    contractPhotoRequired: map.get("contract_photo_required") !== false,
  };
}

/**
 * Creates a DRAFT SRV (station and recorder derived from the actor).
 *
 * @param {{ actorId: string; stationId: string; roles: string[] }} actor Caller context.
 * @param {CreateSrvBody} input Validated SRV header payload.
 * @returns {Promise<unknown>} Created draft SRV.
 */
export async function createSrvDraft(
  actor: { actorId: string; stationId: string; roles: string[] },
  input: CreateSrvBody,
) {
  if (input.entrySource === "OPENING_BALANCE") {
    if (!actor.roles.includes("STOCK_CONTROL_OFFICER")) {
      throw HttpError.forbidden(
        "Only Stock Control Officers can create OPENING_BALANCE SRVs.",
        ErrorCode.FORBIDDEN,
      );
    }
  }

  return prisma.$transaction(async (tx) => {
    const srv = await tx.srv.create({
      data: {
        stationId: actor.stationId,
        entrySource: input.entrySource,
        status: "DRAFT",
        receiptDate: new Date(input.receiptDate),
        receivedFrom: input.receivedFrom ?? null,
        onAccountOf: input.onAccountOf ?? null,
        deliveryNoteNumber: input.deliveryNoteNumber ?? null,
        returnVoucherRef: input.returnVoucherRef ?? null,
        invoiceNumber: input.invoiceNumber ?? null,
        invoiceDate: input.invoiceDate ? new Date(input.invoiceDate) : null,
        supplierTin: input.supplierTin ?? null,
        remarks: input.remarks ?? null,
        recordedById: actor.actorId,
      },
    });

    await tx.srvEvent.create({
      data: {
        srvId: srv.id,
        action: "CREATED",
        fromStatus: null,
        toStatus: "DRAFT",
        actorId: actor.actorId,
        note: `Draft created (${input.entrySource})`,
      },
    });

    await record(
      {
        actorId: actor.actorId,
        action: "SRV_CREATED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "Srv",
        recordId: srv.id,
        newValues: {
          stationId: actor.stationId,
          entrySource: input.entrySource,
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return srv;
  });
}

/**
 * Updates header fields on a DRAFT SRV scoped to the caller's station and recorder.
 */
/**
 * Updates header fields on a DRAFT SRV scoped to the caller's station and recorder.
 */
export async function updateSrvDraft(
  actor: { actorId: string; stationId: string; roles: string[] },
  srvId: string,
  body: UpdateSrvDraftBody,
) {
  const existing = await prisma.srv.findFirst({
    where: { id: srvId, stationId: actor.stationId },
    select: {
      id: true,
      status: true,
      recordedById: true,
      entrySource: true,
      receiptDate: true,
      receivedFrom: true,
      onAccountOf: true,
      receiptVoucherNumber: true,
      deliveryNoteNumber: true,
      returnVoucherRef: true,
      invoiceNumber: true,
      invoiceDate: true,
      supplierTin: true,
      remarks: true,
    },
  });

  if (!existing) throw HttpError.notFound("SRV not found at this station.");

  if (existing.status !== "DRAFT") {
    throw HttpError.conflict("Only DRAFT SRVs can be updated.", {
      code: ErrorCode.INVALID_STATUS_TRANSITION,
    });
  }

  if (existing.recordedById !== actor.actorId) {
    throw HttpError.forbidden("Only the SRV recorder can edit this draft.");
  }

  const nextEntrySource = body.entrySource ?? existing.entrySource;
  const nextReturnVoucherRef =
    body.returnVoucherRef !== undefined
      ? body.returnVoucherRef
      : existing.returnVoucherRef;

  if (
    nextEntrySource === "OPENING_BALANCE" &&
    !actor.roles.includes("STOCK_CONTROL_OFFICER")
  ) {
    throw HttpError.forbidden(
      "Only Stock Control Officers can set OPENING_BALANCE on SRVs.",
      ErrorCode.FORBIDDEN,
    );
  }

  if (nextEntrySource === "RETURN" && !nextReturnVoucherRef) {
    throw HttpError.badRequest(
      "returnVoucherRef is required for RETURN receipts.",
      ErrorCode.VALIDATION_ERROR,
    );
  }

  const normalizedReceiptVoucherNumber =
    body.receiptVoucherNumber === undefined
      ? undefined
      : body.receiptVoucherNumber === null
        ? null
        : body.receiptVoucherNumber.trim() || null;

  const data: Prisma.SrvUpdateInput = {
    ...(body.entrySource !== undefined
      ? { entrySource: body.entrySource }
      : {}),
    ...(body.receiptDate !== undefined
      ? { receiptDate: new Date(body.receiptDate) }
      : {}),
    ...(body.receivedFrom !== undefined
      ? { receivedFrom: body.receivedFrom }
      : {}),
    ...(body.onAccountOf !== undefined
      ? { onAccountOf: body.onAccountOf }
      : {}),
    ...(normalizedReceiptVoucherNumber !== undefined
      ? { receiptVoucherNumber: normalizedReceiptVoucherNumber }
      : {}),
    ...(body.deliveryNoteNumber !== undefined
      ? { deliveryNoteNumber: body.deliveryNoteNumber }
      : {}),
    ...(body.returnVoucherRef !== undefined
      ? { returnVoucherRef: body.returnVoucherRef }
      : {}),
    ...(body.invoiceNumber !== undefined
      ? { invoiceNumber: body.invoiceNumber }
      : {}),
    ...(body.invoiceDate !== undefined
      ? { invoiceDate: body.invoiceDate ? new Date(body.invoiceDate) : null }
      : {}),
    ...(body.supplierTin !== undefined
      ? { supplierTin: body.supplierTin }
      : {}),
    ...(body.remarks !== undefined ? { remarks: body.remarks } : {}),
  };

  return prisma.$transaction(async (tx) => {
    const updated = await tx.srv.update({
      where: { id: srvId },
      data,
      include: { items: { orderBy: { lineNumber: "asc" } } },
    });

    await record(
      {
        actorId: actor.actorId,
        action: "SRV_UPDATED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "Srv",
        recordId: srvId,
        oldValues: {
          entrySource: existing.entrySource,
          receiptDate: existing.receiptDate,
          receivedFrom: existing.receivedFrom,
          onAccountOf: existing.onAccountOf,
          receiptVoucherNumber: existing.receiptVoucherNumber,
          deliveryNoteNumber: existing.deliveryNoteNumber,
          returnVoucherRef: existing.returnVoucherRef,
          invoiceNumber: existing.invoiceNumber,
          invoiceDate: existing.invoiceDate,
          supplierTin: existing.supplierTin,
          remarks: existing.remarks,
        },
        newValues: {
          entrySource: updated.entrySource,
          receiptDate: updated.receiptDate,
          receivedFrom: updated.receivedFrom,
          onAccountOf: updated.onAccountOf,
          receiptVoucherNumber: updated.receiptVoucherNumber,
          deliveryNoteNumber: updated.deliveryNoteNumber,
          returnVoucherRef: updated.returnVoucherRef,
          invoiceNumber: updated.invoiceNumber,
          invoiceDate: updated.invoiceDate,
          supplierTin: updated.supplierTin,
          remarks: updated.remarks,
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return updated;
  });
}

/**
 * Replaces line items on a DRAFT SRV after deriving station folio, conversion
 * factor, rejected quantity, and base accepted quantity.
 *
 * @param {{ actorId: string; stationId: string }} actor Caller context.
 * @param {string} srvId Target SRV UUID.
 * @param {PutSrvLinesBody} body Validated lines payload.
 * @returns {Promise<unknown>} Updated SRV with lines.
 */
export async function replaceSrvLines(
  actor: { actorId: string; stationId: string },
  srvId: string,
  body: PutSrvLinesBody,
) {
  const srv = await prisma.srv.findFirst({
    where: { id: srvId, stationId: actor.stationId },
    select: { id: true, status: true, recordedById: true, stationId: true },
  });

  if (!srv) throw HttpError.notFound("SRV not found at this station.");
  if (srv.status !== "DRAFT") {
    throw HttpError.conflict("Only DRAFT SRV lines can be edited.", {
      code: ErrorCode.INVALID_STATUS_TRANSITION,
    });
  }
  if (srv.recordedById !== actor.actorId) {
    throw HttpError.forbidden("Only the SRV recorder can edit this draft.");
  }

  const missingFolioItems: string[] = [];
  const preparedLines: Array<{
    lineNumber: number;
    itemId: string;
    folioId: string;
    receiptUnitId: string;
    conversionFactor: number;
    quantityReceived: number;
    quantityAccepted: number;
    quantityRejected: number;
    rejectionReason: string | null;
    baseQuantityAccepted: number;
    batchNumber: string | null;
    expiryDate: Date | null;
    creditToGroup: string | null;
    creditToHead: string | null;
    creditToItem: string | null;
    notes: string | null;
  }> = [];

  for (let i = 0; i < body.lines.length; i++) {
    const line = body.lines[i];
    const lineNumber = i + 1;

    const [item, unit, folio] = await Promise.all([
      prisma.item.findUnique({
        where: { id: line.itemId },
        select: { id: true, code: true, unitOfMeasureId: true },
      }),
      prisma.unitOfMeasure.findUnique({
        where: { id: line.receiptUnitId },
        select: { id: true, allowsDecimals: true },
      }),
      prisma.stockFolio.findFirst({
        where: { itemId: line.itemId, stationId: actor.stationId },
        select: { id: true },
      }),
    ]);

    if (!item) throw HttpError.notFound(`Item ${line.itemId} not found.`);
    if (!unit)
      throw HttpError.notFound(`Unit ${line.receiptUnitId} not found.`);

    if (!folio) {
      missingFolioItems.push(item.code);
      continue;
    }

    if (!unit.allowsDecimals) {
      if (
        !isWholeNumber(line.quantityReceived) ||
        !isWholeNumber(line.quantityAccepted)
      ) {
        throw HttpError.badRequest(
          `Unit does not allow decimal quantities on line ${lineNumber}.`,
          ErrorCode.VALIDATION_ERROR,
        );
      }
    }

    let conversionFactor = 1;
    if (line.receiptUnitId !== item.unitOfMeasureId) {
      const conv = await prisma.itemUnitConversion.findUnique({
        where: {
          itemId_unitOfMeasureId: {
            itemId: line.itemId,
            unitOfMeasureId: line.receiptUnitId,
          },
        },
        select: { factorToBase: true, isActive: true },
      });
      if (!conv || !conv.isActive || Number(conv.factorToBase) <= 0) {
        throw HttpError.badRequest(
          `No active conversion factor found for item ${item.code} and receipt unit.`,
          ErrorCode.VALIDATION_ERROR,
        );
      }
      conversionFactor = Number(conv.factorToBase);
    }

    const quantityRejected = Math.max(
      0,
      line.quantityReceived - line.quantityAccepted,
    );
    const baseQuantityAccepted =
      Math.round(
        (line.quantityAccepted * conversionFactor + Number.EPSILON) * 1e4,
      ) / 1e4;

    preparedLines.push({
      lineNumber,
      itemId: line.itemId,
      folioId: folio.id,
      receiptUnitId: line.receiptUnitId,
      conversionFactor,
      quantityReceived: line.quantityReceived,
      quantityAccepted: line.quantityAccepted,
      quantityRejected,
      rejectionReason:
        quantityRejected > 0 ? (line.rejectionReason ?? null) : null,
      baseQuantityAccepted,
      batchNumber: line.batchNumber ?? null,
      expiryDate: line.expiryDate ? new Date(line.expiryDate) : null,
      creditToGroup: line.creditToGroup ?? null,
      creditToHead: line.creditToHead ?? null,
      creditToItem: line.creditToItem ?? null,
      notes: line.notes ?? null,
    });
  }

  if (missingFolioItems.length > 0) {
    // Notify Stock Control Officers at the station (best-effort outside DB lock)
    const stockControllers = await prisma.user.findMany({
      where: {
        stationId: actor.stationId,
        userRoles: { some: { role: { code: "STOCK_CONTROL_OFFICER" } } },
      },
      select: { id: true },
    });
    if (stockControllers.length > 0) {
      await prisma.notification
        .createMany({
          data: stockControllers.map((u) => ({
            userId: u.id,
            type: "FOLIO_MISSING",
            title: "Stock Folio Required",
            message: `Missing folio(s) for item(s): ${missingFolioItems.join(", ")} on SRV ${srvId}.`,
          })),
          skipDuplicates: true,
        })
        .catch(() => undefined);
    }

    throw HttpError.unprocessable(
      `Missing StockFolio at station for item(s): ${missingFolioItems.join(", ")}`,
      ErrorCode.FOLIO_MISSING,
    );
  }

  return prisma.$transaction(async (tx) => {
    await tx.srvItem.deleteMany({ where: { srvId } });

    await tx.srvItem.createMany({
      data: preparedLines.map((l) => {
        return {
          srvId,
          lineNumber: l.lineNumber,
          itemId: l.itemId,
          folioId: l.folioId,
          receiptUnitId: l.receiptUnitId,
          conversionFactor: new Prisma.Decimal(l.conversionFactor),
          quantityReceived: new Prisma.Decimal(l.quantityReceived),
          quantityAccepted: new Prisma.Decimal(l.quantityAccepted),
          quantityRejected: new Prisma.Decimal(l.quantityRejected),
          rejectionReason: l.rejectionReason,
          baseQuantityAccepted: new Prisma.Decimal(l.baseQuantityAccepted),
          batchNumber: l.batchNumber,
          expiryDate: l.expiryDate,
          creditToGroup: l.creditToGroup,
          creditToHead: l.creditToHead,
          creditToItem: l.creditToItem,
          notes: l.notes,
        };
      }),
    });

    const updated = await tx.srv.update({
      where: { id: srvId },
      data: {},
      include: { items: { orderBy: { lineNumber: "asc" } } },
    });

    await record(
      {
        actorId: actor.actorId,
        action: "SRV_LINES_UPDATED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "Srv",
        recordId: srvId,
        newValues: {
          lineCount: preparedLines.length,
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return updated;
  });
}

/**
 * Computes non-blocking warnings for an SRV.
 *
 * @param {string} srvId SRV UUID.
 * @returns {Promise<SrvWarning[]>}
 */
export async function computeSrvWarnings(srvId: string): Promise<SrvWarning[]> {
  const srv = await prisma.srv.findUnique({
    where: { id: srvId },
    include: {
      items: true,
      documents: { where: { removedAt: null } },
    },
  });

  if (!srv) return [];
  const warnings: SrvWarning[] = [];
  const settings = await getSrvSettings();

  // 1. Duplicate supplier TIN + invoice number on another non-cancelled SRV
  if (srv.supplierTin && srv.invoiceNumber) {
    const dup = await prisma.srv.findFirst({
      where: {
        id: { not: srv.id },
        status: { not: "CANCELLED" },
        supplierTin: srv.supplierTin,
        invoiceNumber: srv.invoiceNumber,
      },
      select: { id: true, srvNumber: true },
    });
    if (dup) {
      warnings.push({
        code: "DUPLICATE_INVOICE",
        message: `Supplier TIN & invoice number already appear on SRV ${dup.srvNumber ?? dup.id}.`,
        meta: { duplicateSrvId: dup.id, srvNumber: dup.srvNumber },
      });
    }
  }

  // 2. Missing required photos
  if (settings.invoicePhotoRequired) {
    const hasInvoicePhoto = srv.documents.some((d) => d.kind === "TAX_INVOICE");
    if (!hasInvoicePhoto) {
      warnings.push({
        code: "MISSING_REQUIRED_PHOTO",
        message: "Missing required TAX_INVOICE photo on SRV.",
      });
    }
  }
  return warnings;
}

/**
 * Lists SRVs scoped to the station (junior storekeepers see only their own).
 *
 * @param {{ actorId: string; stationId: string; roles: string[] }} actor
 * @param {ListSrvsQuery} query
 * @returns {Promise<{ rows: unknown[]; total: number; page: number; pageSize: number }>}
 */
const READ_ONLY_SRV_REVIEW_STATUSES = [
  "PENDING_VERIFICATION",
  "POSTED",
] as const;

export async function listSrvs(
  actor: { actorId: string; stationId: string; roles: string[] },
  query: ListSrvsQuery,
) {
  const isJuniorOnly =
    actor.roles.includes("STORE_KEEPER") &&
    !actor.roles.includes("SENIOR_STORE_KEEPER") &&
    !actor.roles.includes("STOCK_CONTROL_OFFICER") &&
    !actor.roles.includes("ACCOUNTS_OFFICER") &&
    !actor.roles.includes("INTERNAL_AUDITOR") &&
    !actor.roles.includes("SUPER_ADMIN");

  const isReadOnlyReviewer =
    !actor.roles.includes("STORE_KEEPER") &&
    !actor.roles.includes("SENIOR_STORE_KEEPER") &&
    !actor.roles.includes("STOCK_CONTROL_OFFICER") &&
    !actor.roles.includes("SUPER_ADMIN") &&
    (actor.roles.includes("ACCOUNTS_OFFICER") ||
      actor.roles.includes("INTERNAL_AUDITOR"));

  const statusFilter: Prisma.SrvWhereInput["status"] = isReadOnlyReviewer
    ? query.status
      ? READ_ONLY_SRV_REVIEW_STATUSES.includes(
          query.status as (typeof READ_ONLY_SRV_REVIEW_STATUSES)[number],
        )
        ? query.status
        : { in: [] }
      : { in: [...READ_ONLY_SRV_REVIEW_STATUSES] }
    : query.status;

  const where: Prisma.SrvWhereInput = {
    stationId: actor.stationId,
    ...(isJuniorOnly ? { recordedById: actor.actorId } : {}),
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(query.entrySource ? { entrySource: query.entrySource } : {}),
    ...(query.q
      ? {
          OR: [
            { srvNumber: { contains: query.q, mode: "insensitive" } },
            { receivedFrom: { contains: query.q, mode: "insensitive" } },
            { invoiceNumber: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.srv.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        recordedBy: { select: { id: true, fullName: true } },
        verifiedBy: { select: { id: true, fullName: true } },
        _count: { select: { items: true, documents: true } },
      },
    }),
    prisma.srv.count({ where }),
  ]);

  return { rows, total, page: query.page, pageSize: query.pageSize };
}

/**
 * Fetches full SRV detail including lines, photos, events (with latest return note),
 * signatures, and warnings.
 *
 * @param {string} stationId Resolved station ID.
 * @param {string} srvId SRV UUID.
 * @returns {Promise<unknown>}
 */

export interface SrvSignatureDto {
  id: string;
  capacity: string;
  role: string;
  signerId: string;
  signerName: string;
  signerRank: string | null;
  signatureImageId: string | null;
  contentHash: string | null;
  signedAt: string | null;
  isSnapshot: boolean;
  imageUrl: string | null;
  signatureImageUrl: string | null;
}

export interface SrvReadActor {
  actorId: string;
  roles: string[];
}

const READ_ONLY_REVIEWER_ALLOWED_STATUSES = new Set([
  "PENDING_VERIFICATION",
  "POSTED",
]);

const FALLBACK_SIGNATURE_STATUSES = new Set(["PENDING_VERIFICATION", "POSTED"]);

export async function getSrvDetail(
  stationId: string,
  srvId: string,
  actor?: SrvReadActor,
) {
  const srv = await prisma.srv.findFirst({
    where: { id: srvId, stationId },
    include: {
      items: {
        orderBy: { lineNumber: "asc" },
        include: {
          item: { select: { id: true, code: true, name: true } },
          folio: { select: { id: true, folioNumber: true } },
          receiptUnit: { select: { id: true, code: true, name: true } },
        },
      },
      documents: {
        where: { removedAt: null },
        orderBy: [{ kind: "asc" }, { pageNumber: "asc" }],
      },
      events: {
        orderBy: { createdAt: "desc" },
        include: { actor: { select: { id: true, fullName: true } } },
      },
      signatures: {
        where: { voidedAt: null },
        orderBy: { signedAt: "asc" },
        select: {
          id: true,
          capacity: true,
          signerId: true,
          signerNameSnapshot: true,
          signerRankSnapshot: true,
          signatureImageId: true,
          contentHash: true,
          signedAt: true,
        },
      },
      recordedBy: { select: { id: true, fullName: true, rank: true } },
      verifiedBy: { select: { id: true, fullName: true, rank: true } },
    },
  });

  if (!srv) throw HttpError.notFound("SRV not found at this station.");

  if (actor) {
    const isReadOnlyReviewer =
      !actor.roles.includes("STORE_KEEPER") &&
      !actor.roles.includes("SENIOR_STORE_KEEPER") &&
      !actor.roles.includes("STOCK_CONTROL_OFFICER") &&
      !actor.roles.includes("SUPER_ADMIN") &&
      (actor.roles.includes("ACCOUNTS_OFFICER") ||
        actor.roles.includes("INTERNAL_AUDITOR"));

    if (
      isReadOnlyReviewer &&
      !READ_ONLY_REVIEWER_ALLOWED_STATUSES.has(srv.status)
    ) {
      throw HttpError.forbidden(
        "Accounts Officers and Internal Auditors can only view PENDING_VERIFICATION or POSTED SRVs.",
        ErrorCode.FORBIDDEN,
      );
    }

    const isJuniorOnly =
      actor.roles.includes("STORE_KEEPER") &&
      !actor.roles.includes("SENIOR_STORE_KEEPER") &&
      !actor.roles.includes("STOCK_CONTROL_OFFICER") &&
      !actor.roles.includes("ACCOUNTS_OFFICER") &&
      !actor.roles.includes("INTERNAL_AUDITOR") &&
      !actor.roles.includes("SUPER_ADMIN");

    if (isJuniorOnly && srv.recordedById !== actor.actorId) {
      throw HttpError.forbidden(
        "You can only view SRVs you recorded.",
        ErrorCode.FORBIDDEN,
      );
    }
  }

  const latestReturnEvent = srv.events.find((e) => e.action === "RETURNED");
  const warnings = await computeSrvWarnings(srv.id);

  const signatures: SrvSignatureDto[] = srv.signatures.map((sig) => {
    const imageUrl = sig.signatureImageId
      ? `/api/v1/stores/srvs/${srv.id}/signatures/${sig.id}/image`
      : null;

    return {
      id: sig.id,
      capacity: sig.capacity,
      role: sig.capacity,
      signerId: sig.signerId,
      signerName: sig.signerNameSnapshot,
      signerRank: sig.signerRankSnapshot,
      signatureImageId: sig.signatureImageId,
      contentHash: sig.contentHash,
      signedAt: sig.signedAt.toISOString(),
      isSnapshot: true,
      imageUrl,
      signatureImageUrl: imageUrl,
    };
  });

  if (signatures.length === 0 && FALLBACK_SIGNATURE_STATUSES.has(srv.status)) {
    const candidateSigners: Array<{
      capacity: "STORE_KEEPER" | "SUPERVISING_OFFICER";
      userId: string | null;
      signerName: string;
      signerRank: string | null;
      signedAt: Date | null;
    }> = [
      {
        capacity: "STORE_KEEPER",
        userId: srv.recordedById,
        signerName: srv.recordedBy?.fullName ?? srv.recordedById,
        signerRank: srv.recordedBy?.rank ?? null,
        signedAt:
          srv.events.find((e) => e.action === "SUBMITTED")?.createdAt ?? null,
      },
    ];

    if (srv.verifiedById) {
      candidateSigners.push({
        capacity: "SUPERVISING_OFFICER",
        userId: srv.verifiedById,
        signerName: srv.verifiedBy?.fullName ?? srv.verifiedById,
        signerRank: srv.verifiedBy?.rank ?? null,
        signedAt: srv.verifiedAt ?? srv.postedAt ?? null,
      });
    }

    const userIds = Array.from(
      new Set(
        candidateSigners
          .map((c) => c.userId)
          .filter((id): id is string => Boolean(id)),
      ),
    );

    const activeSignatures =
      userIds.length > 0
        ? await prisma.userSignature.findMany({
            where: { userId: { in: userIds }, isActive: true },
            select: { id: true, userId: true },
          })
        : [];

    const activeByUser = new Map<string, string>();
    for (const row of activeSignatures) {
      if (!activeByUser.has(row.userId)) {
        activeByUser.set(row.userId, row.id);
      }
    }

    for (const candidate of candidateSigners) {
      if (!candidate.userId) continue;
      const sigImageId = activeByUser.get(candidate.userId) ?? null;
      const imageUrl = sigImageId
        ? `/api/v1/account/signatures/${sigImageId}/image`
        : null;

      signatures.push({
        id: `fallback-${candidate.capacity.toLowerCase()}-${candidate.userId}`,
        capacity: candidate.capacity,
        role: candidate.capacity,
        signerId: candidate.userId,
        signerName: candidate.signerName,
        signerRank: candidate.signerRank,
        signatureImageId: sigImageId,
        contentHash: null,
        signedAt: candidate.signedAt ? candidate.signedAt.toISOString() : null,
        isSnapshot: false,
        imageUrl,
        signatureImageUrl: imageUrl,
      });
    }
  }

  const documents = srv.documents.map((doc) => ({
    ...doc,
    url: `/api/v1/stores/documents/${doc.id}/file`,
  }));

  return {
    ...srv,
    documents,
    signatures,
    latestReturnNote: latestReturnEvent?.note ?? null,
    warnings,
  };
}
