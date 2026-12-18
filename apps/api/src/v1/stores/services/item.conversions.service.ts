/**
 * @file Service operations for item master updates, unit conversions,
 * categories, and units of measure.
 */
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { record } from "../../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";

/**
 * Lists active items for requisitioners without exposing stock quantities.
 *
 * @param {string} [q] Optional search filter on code or name.
 * @returns {Promise<Array<{ id: string; code: string; name: string; unitOfMeasureId: string; unitCode: string }>>}
 */
export async function searchItemsForRequisition(q?: string) {
  const trimmed = q?.trim();
  const rows = await prisma.item.findMany({
    where: {
      status: "ACTIVE",
      deletedAt: null,
      ...(trimmed
        ? {
            OR: [
              { code: { contains: trimmed, mode: "insensitive" } },
              { name: { contains: trimmed, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      code: true,
      name: true,
      unitOfMeasureId: true,
      category: { select: { id: true, name: true } },
      unitOfMeasure: {
        select: { code: true, name: true, allowsDecimals: true },
      },
    },
    orderBy: { name: "asc" },
    take: 50,
  });

  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    category: r.category,
    unitOfMeasureId: r.unitOfMeasureId,
    unitCode: r.unitOfMeasure.code,
    unitName: r.unitOfMeasure.name,
    allowsDecimals: r.unitOfMeasure.allowsDecimals,
  }));
}

/**
 * Updates an item's master attributes and records an audit entry.
 *
 * @param {string} actorId Authenticated user ID.
 * @param {string} stationId Resolved station ID.
 * @param {string} itemId Target item UUID.
 * @param {Record<string, unknown>} input Validated update payload.
 * @returns {Promise<unknown>} Updated item record.
 */
export async function updateItemMaster(
  actorId: string,
  stationId: string,
  itemId: string,
  input: {
    name?: string;
    categoryId?: string;
    reorderLevel?: number;
    minimumStock?: number;
    maximumStock?: number;
    status?: "ACTIVE" | "INACTIVE";
  },
) {
  const existing = await prisma.item.findUnique({ where: { id: itemId } });
  if (!existing) {
    throw HttpError.notFound("Item not found.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const item = await tx.item.update({
      where: { id: itemId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.categoryId !== undefined
          ? { categoryId: input.categoryId }
          : {}),
        ...(input.reorderLevel !== undefined
          ? { reorderLevel: new Prisma.Decimal(input.reorderLevel) }
          : {}),
        ...(input.minimumStock !== undefined
          ? { minimumStock: new Prisma.Decimal(input.minimumStock) }
          : {}),
        ...(input.maximumStock !== undefined
          ? { maximumStock: new Prisma.Decimal(input.maximumStock) }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });

    await record(
      {
        actorId,
        action: "ITEM_UPDATED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "Item",
        recordId: itemId,
        oldValues: { name: existing.name, status: existing.status },
        newValues: { ...input, stationId },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return item;
  });

  return updated;
}

/**
 * Fetches base unit and configured conversions for an item.
 *
 * @param {string} itemId Item UUID.
 * @returns {Promise<{ itemId: string; baseUnit: unknown; conversions: unknown[] }>}
 */
export async function getItemConversions(itemId: string) {
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    select: {
      id: true,
      code: true,
      name: true,
      unitOfMeasureId: true,
      unitOfMeasure: { select: { id: true, code: true, name: true } },
      itemConversions: {
        include: {
          unitOfMeasure: { select: { id: true, code: true, name: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!item) {
    throw HttpError.notFound("Item not found.");
  }

  return {
    itemId: item.id,
    itemCode: item.code,
    itemName: item.name,
    baseUnit: item.unitOfMeasure,
    conversions: item.itemConversions.map((c) => ({
      id: c.id,
      unitOfMeasureId: c.unitOfMeasureId,
      unitCode: c.unitOfMeasure.code,
      unitName: c.unitOfMeasure.name,
      factorToBase: Number(c.factorToBase),
      isActive: c.isActive,
    })),
  };
}

/**
 * Replaces/upserts conversion factors for an item. Base unit cannot be added as a
 * conversion. Past SRV lines retain their own snapshotted `conversionFactor`.
 *
 * @param {string} actorId Authenticated user ID.
 * @param {string} stationId Resolved station ID.
 * @param {string} itemId Target item UUID.
 * @param {Array<{ unitOfMeasureId: string; factorToBase: number; isActive?: boolean }>} conversions
 * @returns {Promise<ReturnType<typeof getItemConversions>>}
 */
export async function putItemConversions(
  actorId: string,
  stationId: string,
  itemId: string,
  conversions: Array<{
    unitOfMeasureId: string;
    factorToBase: number;
    isActive?: boolean;
  }>,
) {
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    select: { id: true, unitOfMeasureId: true },
  });
  if (!item) {
    throw HttpError.notFound("Item not found.");
  }

  for (const conv of conversions) {
    if (conv.unitOfMeasureId === item.unitOfMeasureId) {
      throw HttpError.badRequest(
        "The item's base unit cannot be configured as a unit conversion.",
        ErrorCode.VALIDATION_ERROR,
      );
    }
    if (!(conv.factorToBase > 0)) {
      throw HttpError.badRequest(
        "Conversion factorToBase must be greater than 0.",
        ErrorCode.VALIDATION_ERROR,
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const conv of conversions) {
      await tx.itemUnitConversion.upsert({
        where: {
          itemId_unitOfMeasureId: {
            itemId,
            unitOfMeasureId: conv.unitOfMeasureId,
          },
        },
        update: {
          factorToBase: new Prisma.Decimal(conv.factorToBase),
          isActive: conv.isActive ?? true,
        },
        create: {
          itemId,
          unitOfMeasureId: conv.unitOfMeasureId,
          factorToBase: new Prisma.Decimal(conv.factorToBase),
          isActive: conv.isActive ?? true,
        },
      });
    }

    await record(
      {
        actorId,
        action: "ITEM_CONVERSIONS_UPDATED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "Item",
        recordId: itemId,
        newValues: { stationId, conversions },
        result: AuditResult.SUCCESS,
      },
      tx,
    );
  });

  return getItemConversions(itemId);
}

/**
 * Lists item categories.
 *
 * @returns {Promise<unknown[]>}
 */
export function listCategories() {
  return prisma.itemCategory.findMany({ orderBy: { name: "asc" } });
}

/**
 * Creates an item category.
 *
 * @param {string} actorId Authenticated user ID.
 * @param {{ name: string; code?: string }} input Category payload.
 * @returns {Promise<unknown>}
 */
export async function createCategory(
  actorId: string,
  input: { name: string; code?: string },
) {
  const code =
    input.code?.trim().toUpperCase() ||
    input.name
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 32);

  const category = await prisma.itemCategory.create({
    data: {
      name: input.name,
      code,
    },
  });

  await record({
    actorId,
    action: "ITEM_CATEGORY_CREATED",
    module: AuditModule.STOCK_CONTROL,
    recordType: "ItemCategory",
    recordId: category.id,
    newValues: input,
    result: AuditResult.SUCCESS,
  });

  return category;
}

/**
 * Lists units of measure.
 *
 * @returns {Promise<unknown[]>}
 */
export function listUnitsOfMeasure() {
  return prisma.unitOfMeasure.findMany({ orderBy: { code: "asc" } });
}

/**
 * Creates a unit of measure.
 *
 * @param {string} actorId Authenticated user ID.
 * @param {{ code: string; name: string; allowsDecimals?: boolean }} input Unit payload.
 * @returns {Promise<unknown>}
 */
export async function createUnitOfMeasure(
  actorId: string,
  input: { code: string; name: string; allowsDecimals?: boolean },
) {
  const unit = await prisma.unitOfMeasure.create({
    data: {
      code: input.code,
      name: input.name,
      allowsDecimals: input.allowsDecimals ?? false,
    },
  });

  await record({
    actorId,
    action: "UNIT_OF_MEASURE_CREATED",
    module: AuditModule.STOCK_CONTROL,
    recordType: "UnitOfMeasure",
    recordId: unit.id,
    newValues: input,
    result: AuditResult.SUCCESS,
  });

  return unit;
}
