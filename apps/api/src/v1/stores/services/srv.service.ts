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
} from "../schemas/srv.schema";
import {
  computeSrvCosting,
  type SrvWarning,
  type StockCostBasis,
} from "./srv.costing";

function isWholeNumber(value: number): boolean {
  return Math.abs(value - Math.round(value)) < 1e-9;
}

/**
 * Reads `stock_cost_basis` and photo requirement settings with safe defaults.
 *
 * @returns {Promise<{ costBasis: StockCostBasis; invoicePhotoRequired: boolean; contractPhotoRequired: boolean }>}
 */
export async function getSrvSettings() {
  const rows = await prisma.systemSetting.findMany({
    where: {
      key: {
        in: [
          "stock_cost_basis",
          "srv_invoice_photo_required",
          "contract_photo_required",
        ],
      },
    },
  });

  const map = new Map<string, unknown>();
  for (const r of rows) map.set(r.key, r.value);

  const rawBasis = map.get("stock_cost_basis");
  const costBasis: StockCostBasis =
    rawBasis === "TAX_EXCLUSIVE" ? "TAX_EXCLUSIVE" : "TAX_INCLUSIVE";

  return {
    costBasis,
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

  if (input.contractId) {
    const contract = await prisma.storeContract.findFirst({
      where: { id: input.contractId, stationId: actor.stationId },
      select: { id: true, status: true },
    });
    if (!contract) {
      throw HttpError.notFound("Contract not found at this station.");
    }
    if (contract.status !== "ACTIVE") {
      throw HttpError.conflict("Contract is not ACTIVE.", {
        code: ErrorCode.INVALID_STATUS_TRANSITION,
      });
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
        contractId: input.contractId ?? null,
        deliveryNoteNumber: input.deliveryNoteNumber ?? null,
        returnVoucherRef: input.returnVoucherRef ?? null,
        invoiceNumber: input.invoiceNumber ?? null,
        invoiceDate: input.invoiceDate ? new Date(input.invoiceDate) : null,
        supplierTin: input.supplierTin ?? null,
        invoiceExclusiveTotal:
          input.invoiceExclusiveTotal !== undefined
            ? new Prisma.Decimal(input.invoiceExclusiveTotal)
            : null,
        vatAmount:
          input.vatAmount !== undefined
            ? new Prisma.Decimal(input.vatAmount)
            : null,
        invoiceTotal:
          input.invoiceTotal !== undefined
            ? new Prisma.Decimal(input.invoiceTotal)
            : null,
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
    contractItemId: string | null;
    receiptUnitId: string;
    conversionFactor: number;
    quantityReceived: number;
    quantityAccepted: number;
    quantityRejected: number;
    rejectionReason: string | null;
    baseQuantityAccepted: number;
    unitPrice: number;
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
      contractItemId: line.contractItemId ?? null,
      receiptUnitId: line.receiptUnitId,
      conversionFactor,
      quantityReceived: line.quantityReceived,
      quantityAccepted: line.quantityAccepted,
      quantityRejected,
      rejectionReason:
        quantityRejected > 0 ? (line.rejectionReason ?? null) : null,
      baseQuantityAccepted,
      unitPrice: line.unitPrice,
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
      "FOLIO_MISSING",
    );
  }

  const settings = await getSrvSettings();
  const srvHeader = await prisma.srv.findUnique({
    where: { id: srvId },
    select: { invoiceExclusiveTotal: true, invoiceTotal: true },
  });

  const costing = computeSrvCosting(
    preparedLines.map((l) => ({
      lineNumber: l.lineNumber,
      baseQuantityAccepted: l.baseQuantityAccepted,
      unitPrice: l.unitPrice,
    })),
    {
      costBasis: settings.costBasis,
      invoiceExclusiveTotal:
        srvHeader?.invoiceExclusiveTotal != null
          ? Number(srvHeader.invoiceExclusiveTotal)
          : null,
      invoiceTotal:
        srvHeader?.invoiceTotal != null ? Number(srvHeader.invoiceTotal) : null,
    },
  );

  const costByLineNumber = new Map(costing.lines.map((c) => [c.lineNumber, c]));

  return prisma.$transaction(async (tx) => {
    await tx.srvItem.deleteMany({ where: { srvId } });

    await tx.srvItem.createMany({
      data: preparedLines.map((l) => {
        const c = costByLineNumber.get(l.lineNumber)!;
        return {
          srvId,
          lineNumber: l.lineNumber,
          itemId: l.itemId,
          folioId: l.folioId,
          contractItemId: l.contractItemId,
          receiptUnitId: l.receiptUnitId,
          conversionFactor: new Prisma.Decimal(l.conversionFactor),
          quantityReceived: new Prisma.Decimal(l.quantityReceived),
          quantityAccepted: new Prisma.Decimal(l.quantityAccepted),
          quantityRejected: new Prisma.Decimal(l.quantityRejected),
          rejectionReason: l.rejectionReason,
          baseQuantityAccepted: new Prisma.Decimal(l.baseQuantityAccepted),
          unitPrice: new Prisma.Decimal(l.unitPrice),
          amount: new Prisma.Decimal(c.amount),
          taxAllocated: new Prisma.Decimal(c.taxAllocated),
          ledgerUnitCost: new Prisma.Decimal(c.ledgerUnitCost),
          ledgerValue: new Prisma.Decimal(c.ledgerValue),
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
      data: { totalValue: new Prisma.Decimal(costing.totalValue) },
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
          totalValue: costing.totalValue,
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
      contract: {
        include: {
          items: {
            include: {
              srvItems: { where: { srv: { status: "POSTED" } } },
            },
          },
        },
      },
    },
  });

  if (!srv) return [];
  const warnings: SrvWarning[] = [];
  const settings = await getSrvSettings();

  // 1. Invoice exclusive + VAT vs invoiceTotal
  if (
    srv.invoiceExclusiveTotal != null &&
    srv.vatAmount != null &&
    srv.invoiceTotal != null
  ) {
    const sum = Number(srv.invoiceExclusiveTotal) + Number(srv.vatAmount);
    if (Math.abs(sum - Number(srv.invoiceTotal)) > 0.01) {
      warnings.push({
        code: "INVOICE_TOTAL_MISMATCH",
        message: "Invoice exclusive + VAT differs from invoiceTotal.",
        meta: {
          expectedTotal: sum,
          invoiceTotal: Number(srv.invoiceTotal),
        },
      });
    }
  }

  // 2. Duplicate supplier TIN + invoice number on another non-cancelled SRV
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

  // 3. Missing required photos
  if (settings.invoicePhotoRequired) {
    const hasInvoicePhoto = srv.documents.some((d) => d.kind === "TAX_INVOICE");
    if (!hasInvoicePhoto) {
      warnings.push({
        code: "MISSING_REQUIRED_PHOTO",
        message: "Missing required TAX_INVOICE photo on SRV.",
      });
    }
  }
  if (
    srv.entrySource === "CONTRACT_DELIVERY" &&
    settings.contractPhotoRequired &&
    srv.contractId
  ) {
    const contractDocs = await prisma.storedDocument.count({
      where: { contractId: srv.contractId, removedAt: null },
    });
    if (contractDocs === 0) {
      warnings.push({
        code: "MISSING_REQUIRED_PHOTO",
        message: "Missing required contract photo.",
      });
    }
  }

  // 4. Quantity above contract remaining
  if (srv.contract) {
    const remainingByContractItem = new Map<string, number>();
    for (const ci of srv.contract.items) {
      const received = ci.srvItems.reduce(
        (s, x) => s + Number(x.baseQuantityAccepted),
        0,
      );
      remainingByContractItem.set(
        ci.id,
        Math.max(0, Number(ci.quantity) - received),
      );
    }
    for (const line of srv.items) {
      if (!line.contractItemId) continue;
      const rem = remainingByContractItem.get(line.contractItemId);
      if (rem !== undefined && Number(line.baseQuantityAccepted) > rem) {
        warnings.push({
          code: "EXCEEDS_CONTRACT_REMAINING",
          message: `Line ${line.lineNumber} exceeds remaining contract quantity (${rem}).`,
          meta: { lineNumber: line.lineNumber, remaining: rem },
        });
      }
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

  const where: Prisma.SrvWhereInput = {
    stationId: actor.stationId,
    ...(isJuniorOnly ? { recordedById: actor.actorId } : {}),
    ...(query.status ? { status: query.status } : {}),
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
export async function getSrvDetail(stationId: string, srvId: string) {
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
        orderBy: { signedAt: "asc" },
      },
      contract: {
        select: {
          id: true,
          referenceNumber: true,
          title: true,
          supplierName: true,
        },
      },
      recordedBy: { select: { id: true, fullName: true } },
      verifiedBy: { select: { id: true, fullName: true } },
    },
  });

  if (!srv) throw HttpError.notFound("SRV not found at this station.");

  const latestReturnEvent = srv.events.find((e) => e.action === "RETURNED");
  const warnings = await computeSrvWarnings(srv.id);

  return {
    ...srv,
    latestReturnNote: latestReturnEvent?.note ?? null,
    warnings,
  };
}
