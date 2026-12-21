/**
 * @file Idempotent seed helper for Ledger Books, Ledger Years, SIV numbering,
 * department short names, unit conversions, and OPENING_BALANCE SRV dev data.
 */
import { Prisma, type PrismaClient } from "../../../generated/prisma/client";
import { accraYear } from "../services/ledger.date.util";
import { createSrvDraft, replaceSrvLines } from "../services/srv.service";
import {
  postSrv,
  submitSrv,
  type SrvActorContext,
} from "../services/srv.workflow.service";

const LEDGER_TYPES = ["IT", "PRINTING", "STATIONERY", "GENERAL"] as const;

const NEW_LEDGER_PERMISSIONS = [
  "ledger:manage-books",
  "ledger:manage-years",
  "ledger:transfer-article",
] as const;

const DEPRECATED_GRANTS = [
  "contract:create",
  "contract:update",
  "contract:read",
  "ledger:manage-folios",
  "ledger:record-opening-balance",
] as const;

const LEDGER_SETTINGS: Array<{ key: string; value: Prisma.InputJsonValue }> = [
  { key: "ledger_rows_per_page", value: 24 },
  { key: "ledger_pages_per_book", value: 200 },
  { key: "srv_item_photo_required", value: false },
];

const DEPT_SHORT_NAMES: Record<string, string> = {
  Estate: "Estate",
  "Estate Department": "Estate",
  "Directorate Secretariat": "Dir. Sec.",
  "Dir. Sec.": "Dir. Sec.",
};

export interface SeedLedgerBooksContext {
  stationId: string;
  seniorStoreKeeperId: string;
  seniorStoreKeeperSessionId: string;
  stockControlUserId: string;
  stockControlSessionId: string;
  a4ItemId?: string;
  boxUnitId?: string;
  reamUnitId?: string;
  openingBalanceItems?: Array<{
    itemId: string;
    unitId: string;
    quantity: number;
    targetLedgerType: "IT" | "PRINTING" | "STATIONERY" | "GENERAL";
  }>;
}

function splitPermissionCode(code: string): { resource: string; action: string } {
  const separatorIndex = code.indexOf(":");
  return {
    resource: code.slice(0, separatorIndex),
    action: code.slice(separatorIndex + 1),
  };
}

/**
 * Seeds permissions, grants, settings, open books, ledger year, SIV counter,
 * department short names, conversions, and posted OPENING_BALANCE SRVs.
 *
 * @param {PrismaClient} prismaClient Shared Prisma client instance.
 * @param {SeedLedgerBooksContext} ctx Station, actor, and item seed context.
 * @returns {Promise<void>}
 */
export async function seedLedgerBooksAndDevData(
  prismaClient: PrismaClient,
  ctx: SeedLedgerBooksContext,
): Promise<void> {
  // 1. Permissions & role grant cleanup
  for (const code of NEW_LEDGER_PERMISSIONS) {
    const { resource, action } = splitPermissionCode(code);
    await prismaClient.permission.upsert({
      where: { resource_action: { resource, action } },
      update: {},
      create: { resource, action, description: code },
    });
  }

  const seniorRole = await prismaClient.role.findUnique({
    where: { code: "SENIOR_STORE_KEEPER" },
    select: { id: true },
  });

  if (seniorRole) {
    for (const code of NEW_LEDGER_PERMISSIONS) {
      const { resource, action } = splitPermissionCode(code);
      const perm = await prismaClient.permission.findUnique({
        where: { resource_action: { resource, action } },
        select: { id: true },
      });
      if (!perm) continue;

      await prismaClient.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: seniorRole.id,
            permissionId: perm.id,
          },
        },
        update: {},
        create: {
          roleId: seniorRole.id,
          permissionId: perm.id,
        },
      });
    }
  }

  // Keep deprecated permission rows, but stop granting them to any role.
  for (const code of DEPRECATED_GRANTS) {
    const { resource, action } = splitPermissionCode(code);
    const perm = await prismaClient.permission.findUnique({
      where: { resource_action: { resource, action } },
      select: { id: true },
    });
    if (!perm) continue;

    await prismaClient.rolePermission.deleteMany({
      where: { permissionId: perm.id },
    });
  }

  // 2. Settings (update: {} preserves existing overrides)
  for (const setting of LEDGER_SETTINGS) {
    await prismaClient.systemSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: { key: setting.key, value: setting.value },
    });
  }

  // 3. Department short names
  const departments = await prismaClient.department.findMany({
    select: { id: true, name: true, shortName: true },
  });
  for (const dept of departments) {
    const targetShortName = DEPT_SHORT_NAMES[dept.name];
    if (targetShortName && dept.shortName !== targetShortName) {
      await prismaClient.department.update({
        where: { id: dept.id },
        data: { shortName: targetShortName },
      });
    }
  }

  // 4. One OPEN LedgerBook per ledger type
  for (const ledgerType of LEDGER_TYPES) {
    const existingOpen = await prismaClient.ledgerBook.findFirst({
      where: { stationId: ctx.stationId, ledgerType, status: "OPEN" },
      select: { id: true },
    });

    if (!existingOpen) {
      const agg = await prismaClient.ledgerBook.aggregate({
        where: { stationId: ctx.stationId, ledgerType },
        _max: { bookNumber: true },
      });
      const nextBookNumber = (agg._max.bookNumber ?? 0) + 1;
      const typeLabel =
        ledgerType.charAt(0) + ledgerType.slice(1).toLowerCase();

      await prismaClient.ledgerBook.create({
        data: {
          stationId: ctx.stationId,
          ledgerType,
          bookNumber: nextBookNumber,
          name: `${typeLabel} Book ${nextBookNumber}`,
          status: "OPEN",
          createdById: ctx.seniorStoreKeeperId,
        },
      });
    }
  }

  // 5. Open LedgerYear on 4 January of the current Africa/Accra year
  const currentYear = accraYear(new Date());
  const openedOn = new Date(Date.UTC(currentYear, 0, 4));
  await prismaClient.ledgerYear.upsert({
    where: {
      stationId_year: {
        stationId: ctx.stationId,
        year: currentYear,
      },
    },
    update: {},
    create: {
      stationId: ctx.stationId,
      year: currentYear,
      status: "OPEN",
      openedOn,
      openedById: ctx.seniorStoreKeeperId,
    },
  });

  // 6. Initialize SIV numbering counter at 201 (next SIV -> 202/<yy>)
  await prismaClient.documentSequence.upsert({
    where: {
      documentType_stationId_year: {
        documentType: "SIV",
        stationId: ctx.stationId,
        year: currentYear,
      },
    },
    update: {},
    create: {
      documentType: "SIV",
      stationId: ctx.stationId,
      year: currentYear,
      lastNumber: 201,
    },
  });

  // 7. A4 Paper conversion BOX = 5
  if (ctx.a4ItemId && ctx.boxUnitId) {
    await prismaClient.itemUnitConversion.upsert({
      where: {
        itemId_unitOfMeasureId: {
          itemId: ctx.a4ItemId,
          unitOfMeasureId: ctx.boxUnitId,
        },
      },
      update: { factorToBase: new Prisma.Decimal(5), isActive: true },
      create: {
        itemId: ctx.a4ItemId,
        unitOfMeasureId: ctx.boxUnitId,
        factorToBase: new Prisma.Decimal(5),
        isActive: true,
      },
    });
  }

  // 8. Sample OPENING_BALANCE SRVs through the real draft -> submit -> post workflow
  const openingLines = ctx.openingBalanceItems ?? [];
  const pendingLines: typeof openingLines = [];

  for (const line of openingLines) {
    const existingOpening = await prismaClient.stockLedgerEntry.findFirst({
      where: {
        entryType: "OPENING_BALANCE",
        folio: { stationId: ctx.stationId, itemId: line.itemId },
      },
      select: { id: true },
    });
    if (!existingOpening) {
      pendingLines.push(line);
    }
  }

  if (pendingLines.length > 0) {
    const stockControlActor: SrvActorContext = {
      actorId: ctx.stockControlUserId,
      sessionId: ctx.stockControlSessionId,
      lastReauthAt: new Date(),
      stationId: ctx.stationId,
      roles: ["STOCK_CONTROL_OFFICER"],
    };

    const seniorActor: SrvActorContext = {
      actorId: ctx.seniorStoreKeeperId,
      sessionId: ctx.seniorStoreKeeperSessionId,
      lastReauthAt: new Date(),
      stationId: ctx.stationId,
      roles: ["SENIOR_STORE_KEEPER"],
    };

    for (const line of pendingLines) {
      const folio = await prismaClient.stockFolio.findFirst({
        where: { itemId: line.itemId, stationId: ctx.stationId },
        include: { item: { include: { unitOfMeasure: true } } },
      });
      if (!folio) {
        throw new Error(`Stock folio not found for opening item ${line.itemId}.`);
      }

      const activePage = await prismaClient.ledgerPage.findFirst({
        where: { folioId: folio.id, status: "ACTIVE" },
        select: { id: true },
      });
      if (activePage) continue;

      const book = await prismaClient.ledgerBook.findFirst({
        where: {
          stationId: ctx.stationId,
          ledgerType: line.targetLedgerType,
          status: "OPEN",
        },
        select: { id: true },
      });
      if (!book) {
        throw new Error(
          `No open ${line.targetLedgerType} ledger book for opening item ${line.itemId}.`,
        );
      }

      const maxPage = await prismaClient.ledgerPage.aggregate({
        where: { bookId: book.id },
        _max: { pageNumber: true },
      });
      await prismaClient.ledgerPage.create({
        data: {
          bookId: book.id,
          folioId: folio.id,
          pageNumber: (maxPage._max.pageNumber ?? 0) + 1,
          articleNameSnapshot: folio.item.name,
          unitNameSnapshot:
            folio.item.unitOfMeasure.name ??
            folio.item.unitOfMeasure.code,
          status: "ACTIVE",
        },
      });
    }

    const existingSrv = await prismaClient.srv.findFirst({
      where: {
        stationId: ctx.stationId,
        recordedById: stockControlActor.actorId,
        entrySource: "OPENING_BALANCE",
        status: { in: ["DRAFT", "PENDING_VERIFICATION"] },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true },
    });

    const srvId =
      existingSrv?.id ??
      (
        (await createSrvDraft(
          {
            actorId: stockControlActor.actorId,
            stationId: stockControlActor.stationId,
            roles: stockControlActor.roles,
          },
          {
            entrySource: "OPENING_BALANCE",
            receiptDate: openedOn.toISOString(),
            remarks: "Seeded opening balance via OPENING_BALANCE SRV",
          },
        )) as { id: string }
      ).id;

    if (!existingSrv || existingSrv.status === "DRAFT") {
      await replaceSrvLines(
        {
          actorId: stockControlActor.actorId,
          stationId: stockControlActor.stationId,
        },
        srvId,
        {
          lines: pendingLines.map((l) => ({
            itemId: l.itemId,
            receiptUnitId: l.unitId,
            quantityReceived: l.quantity,
            quantityAccepted: l.quantity,
            unitPrice: 0,
            targetLedgerType: l.targetLedgerType,
          })),
        },
      );

      await submitSrv(stockControlActor, srvId);
    }

    await postSrv(seniorActor, srvId);
  }
}
