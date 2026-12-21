/**
 * @file Item Master and Provisional Ledger Folio service for Stock Control.
 * Manages item categories, units of measure, items, ledger folios, and opening balances.
 */
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { HttpError, ErrorCode } from "../../../shared/errors/http.errors";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";

/**
 * Creates a new item in the item master (Stock Control only).
 */
export async function createItem(
  userId: string,
  stationId: string,
  input: {
    code: string;
    name: string;
    description?: string;
    categoryId: string;
    unitOfMeasureId: string;
    minimumStock?: number;
    maximumStock?: number;
    reorderLevel?: number;
    isSensitive?: boolean;
  },
) {
  return prisma.$transaction(async (tx) => {
    const item = await tx.item.create({
      data: {
        code: input.code.trim().toUpperCase(),
        name: input.name.trim(),
        description: input.description?.trim(),
        categoryId: input.categoryId,
        unitOfMeasureId: input.unitOfMeasureId,
        minimumStock:
          input.minimumStock !== undefined
            ? new Prisma.Decimal(input.minimumStock)
            : null,
        maximumStock:
          input.maximumStock !== undefined
            ? new Prisma.Decimal(input.maximumStock)
            : null,
        reorderLevel:
          input.reorderLevel !== undefined
            ? new Prisma.Decimal(input.reorderLevel)
            : null,
        isSensitive: input.isSensitive ?? false,
        createdById: userId,
      },
      include: { category: true, unitOfMeasure: true },
    });

    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: "CREATE",
        module: AuditModule.ITEM,
        recordType: "Item",
        recordId: item.id,
        newValues: { code: item.code, name: item.name },
        result: AuditResult.SUCCESS,
      },
    });

    return item;
  });
}

/**
 * Creates a ledger folio for an item at a specific station (e.g., "F/4").
 */
export async function createFolio(
  userId: string,
  stationId: string,
  input: {
    itemId: string;
    folioNumber: string;
  },
) {
  const item = await prisma.item.findUnique({ where: { id: input.itemId } });
  if (!item || item.deletedAt) {
    throw HttpError.notFound("Item not found or inactive.");
  }

  return prisma.$transaction(async (tx) => {
    const folio = await tx.stockFolio.create({
      data: {
        itemId: input.itemId,
        stationId,
        folioNumber: input.folioNumber.trim().toUpperCase(),
        balance: new Prisma.Decimal(0),
      },
      include: { item: { include: { unitOfMeasure: true } } },
    });

    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: "CREATE",
        module: AuditModule.LEDGER,
        recordType: "StockFolio",
        recordId: folio.id,
        newValues: {
          itemId: input.itemId,
          folioNumber: folio.folioNumber,
          stationId,
        },
        result: AuditResult.SUCCESS,
      },
    });

    return folio;
  });
}

/**
 * Records an opening balance for a stock folio (once per folio).
 */
export async function recordOpeningBalance(
  userId: string,
  folioId: string,
  input: {
    quantity: number;
    remarks?: string;
  },
) {
  const folio = await prisma.stockFolio.findUnique({
    where: { id: folioId },
    select: { id: true, balance: true },
  });

  if (!folio) throw HttpError.notFound("Stock folio not found.");

  const qty = new Prisma.Decimal(input.quantity);

  return prisma.$transaction(async (tx) => {
    // Check if opening balance already exists
    const existing = await tx.stockLedgerEntry.findFirst({
      where: { folioId, entryType: "OPENING_BALANCE" },
      select: { id: true },
    });

    if (existing) {
      throw HttpError.conflict(
        "An opening balance has already been recorded for this folio.",
        {
          code: ErrorCode.CONFLICT,
        },
      );
    }

    const page = await tx.ledgerPage.findFirst({
      where: { folioId, status: "ACTIVE" },
      orderBy: { pageNumber: "desc" },
      select: { id: true },
    });
    if (!page) throw HttpError.unprocessable("No active ledger page found for this folio.");
    const lastRow = await tx.stockLedgerEntry.aggregate({
      where: { pageId: page.id },
      _max: { rowNumber: true },
    });
    const signer = await tx.user.findUnique({
      where: { id: userId },
      select: { fullName: true },
    });

    // Create ledger entry (trigger will automatically update folio balance securely)
    const entry = await tx.stockLedgerEntry.create({
      data: {
        folioId,
        pageId: page.id,
        rowNumber: (lastRow._max.rowNumber ?? 0) + 1,
        entryDate: new Date(),
        entryType: "OPENING_BALANCE",
        quantityIn: qty,
        quantityOut: new Prisma.Decimal(0),
        balanceAfter: folio.balance.add(qty),
        partyLabel: "Opening balance",
        remarks: input.remarks?.trim() ?? "Opening balance record",
        createdById: userId,
        signerNameSnapshot: signer?.fullName ?? "",
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: "ADJUST",
        module: AuditModule.LEDGER,
        recordType: "StockLedgerEntry",
        recordId: entry.id,
        newValues: {
          folioId,
          quantityIn: input.quantity,
        },
        result: AuditResult.SUCCESS,
      },
    });

    return entry;
  });
}

/**
 * Searches items for requesters (omitting stock quantities and sensitive internal data).
 */
export async function searchActiveItems(query?: string) {
  return prisma.item.findMany({
    where: {
      status: "ACTIVE",
      deletedAt: null,
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: "insensitive" } },
              { code: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      code: true,
      name: true,
      description: true,
      category: { select: { id: true, code: true, name: true } },
      unitOfMeasure: {
        select: { id: true, code: true, name: true, allowsDecimals: true },
      },
    },
    take: 50,
  });
}
