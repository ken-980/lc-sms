import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { HttpError } from "../../../shared/errors/http.errors";
import type { PutItemConversionsBody } from "../schemas/srv.schema";

export interface ItemConversionDto {
  id: string;
  itemId: string;
  fromUnitId: string;
  fromUnitSymbol: string;
  fromUnitName: string;
  toBaseFactor: number;
  fromUnit: {
    id: string;
    symbol: string;
    code: string;
    name: string;
  };
}

function toConversionDto(row: {
  id: string;
  itemId: string;
  unitOfMeasureId: string;
  factorToBase: Prisma.Decimal | number;
  unitOfMeasure: { id: string; code: string; name: string };
}): ItemConversionDto {
  const symbol = row.unitOfMeasure.code;
  return {
    id: row.id,
    itemId: row.itemId,
    fromUnitId: row.unitOfMeasureId,
    fromUnitSymbol: symbol,
    fromUnitName: row.unitOfMeasure.name,
    toBaseFactor: Number(row.factorToBase),
    fromUnit: {
      id: row.unitOfMeasure.id,
      symbol,
      code: row.unitOfMeasure.code,
      name: row.unitOfMeasure.name,
    },
  };
}

export async function listItemConversions(
  itemId: string,
): Promise<ItemConversionDto[]> {
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    select: { id: true },
  });
  if (!item) {
    throw HttpError.notFound(`Item ${itemId} not found.`);
  }

  const rows = await prisma.itemUnitConversion.findMany({
    where: { itemId, isActive: true },
    orderBy: { createdAt: "asc" },
    include: {
      unitOfMeasure: { select: { id: true, code: true, name: true } },
    },
  });

  return rows.map(toConversionDto);
}

export async function replaceItemConversions(
  itemId: string,
  body: PutItemConversionsBody,
): Promise<ItemConversionDto[]> {
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    select: { id: true, unitOfMeasureId: true },
  });
  if (!item) {
    throw HttpError.notFound(`Item ${itemId} not found.`);
  }

  const seenUnits = new Set<string>();
  for (const entry of body.conversions) {
    if (entry.fromUnitId === item.unitOfMeasureId) {
      throw HttpError.badRequest(
        "fromUnitId cannot equal the item's base unit.",
      );
    }
    if (seenUnits.has(entry.fromUnitId)) {
      throw HttpError.badRequest(
        `Duplicate conversion unit ${entry.fromUnitId} in request.`,
      );
    }
    seenUnits.add(entry.fromUnitId);
  }

  if (seenUnits.size > 0) {
    const unitIds = Array.from(seenUnits);
    const units = await prisma.unitOfMeasure.findMany({
      where: { id: { in: unitIds } },
      select: { id: true },
    });
    if (units.length !== unitIds.length) {
      throw HttpError.badRequest("One or more conversion units do not exist.");
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.itemUnitConversion.deleteMany({ where: { itemId } });

    if (body.conversions.length > 0) {
      await tx.itemUnitConversion.createMany({
        data: body.conversions.map((c) => ({
          itemId,
          unitOfMeasureId: c.fromUnitId,
          factorToBase: new Prisma.Decimal(c.toBaseFactor),
          isActive: true,
        })),
      });
    }
  });

  return listItemConversions(itemId);
}
