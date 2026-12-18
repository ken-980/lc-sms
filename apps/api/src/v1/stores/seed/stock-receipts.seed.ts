/**
 * @file Idempotent seed for Stock Receipts (SRV) permissions, role grants,
 * system settings, and dev contract/conversion fixtures.
 */
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";

const PERMISSIONS = [
  "srv:create",
  "srv:read",
  "srv:verify",
  "srv:print",
  "contract:create",
  "contract:update",
  "contract:read",
  "document:upload",
  "ledger:manage-folios",
  "item:create",
  "item:update",
] as const;

const ROLE_GRANTS: Record<string, string[]> = {
  STORE_KEEPER: [
    "srv:create",
    "srv:read",
    "srv:print",
    "contract:read",
    "document:upload",
  ],
  SENIOR_STORE_KEEPER: [
    "srv:create",
    "srv:read",
    "srv:verify",
    "srv:print",
    "contract:create",
    "contract:update",
    "contract:read",
    "document:upload",
  ],
  STOCK_CONTROL_OFFICER: [
    "srv:create",
    "srv:read",
    "contract:read",
    "item:update",
    "ledger:manage-folios",
  ],
  ACCOUNTS_OFFICER: ["srv:read", "contract:read"],
  INTERNAL_AUDITOR: ["srv:read", "contract:read"],
  SUPER_ADMIN: ["srv:read", "contract:read", "ledger:read"],
};

/**
 * Seeds SRV/contract permissions, settings, and dev fixtures idempotently.
 *
 * @param {{ stationId: string; actorUserId: string; a4ItemId?: string; boxUnitId?: string }} ctx
 * @returns {Promise<void>}
 */
export async function seedStockReceiptsSlice1(ctx: {
  stationId: string;
  actorUserId: string;
  a4ItemId?: string;
  boxUnitId?: string;
}) {
  for (const code of PERMISSIONS) {
    const separatorIndex = code.indexOf(":");
    const resource = code.slice(0, separatorIndex);
    const action = code.slice(separatorIndex + 1);

    await prisma.permission.upsert({
      where: { resource_action: { resource, action } },
      update: {},
      create: { resource, action, description: code },
    });
  }

  for (const [roleCode, codes] of Object.entries(ROLE_GRANTS)) {
    const role = await prisma.role.findUnique({ where: { code: roleCode } });
    if (!role) continue;
    for (const code of codes) {
      const separatorIndex = code.indexOf(":");
      const resource = code.slice(0, separatorIndex);
      const action = code.slice(separatorIndex + 1);
      const perm = await prisma.permission.findUnique({
        where: { resource_action: { resource, action } },
      });
      if (!perm) continue;
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: { roleId: role.id, permissionId: perm.id },
        },
        update: {},
        create: { roleId: role.id, permissionId: perm.id },
      });
    }
  }

  const settings: Array<{ key: string; value: Prisma.InputJsonValue }> = [
    { key: "stock_cost_basis", value: "TAX_INCLUSIVE" },
    { key: "srv_invoice_photo_required", value: true },
    { key: "contract_photo_required", value: true },
  ];

  for (const s of settings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: {},
      create: { key: s.key, value: s.value },
    });
  }

  if (ctx.a4ItemId && ctx.boxUnitId) {
    await prisma.itemUnitConversion.upsert({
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

  await prisma.storeContract.upsert({
    where: {
      stationId_referenceNumber: {
        stationId: ctx.stationId,
        referenceNumber: "SCR/ACS713/V.38/37",
      },
    },
    update: {},
    create: {
      stationId: ctx.stationId,
      referenceNumber: "SCR/ACS713/V.38/37",
      contractDate: new Date("2026-12-01"),
      title: "A4 White Papers",
      supplierName: "Altimate Addolax Limited",
      amountIncludesTax: true,
      status: "ACTIVE",
      createdById: ctx.actorUserId,
      items: {
        create: [
          {
            lineNumber: 1,
            description: "A4 White Papers",
            quantity: new Prisma.Decimal(200),
            ...(ctx.a4ItemId ? { itemId: ctx.a4ItemId } : {}),
            ...(ctx.boxUnitId ? { unitOfMeasureId: ctx.boxUnitId } : {}),
          },
        ],
      },
    },
  });
}
