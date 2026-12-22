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
  "siv:issue",
  "siv:countersign",
  "siv:read",
  "siv:print",
  "requisition:read-station",
  "requisition:process",
  "contract:create",
  "contract:update",
  "contract:read",
  "document:upload",
  "ledger:read",
  "ledger:manage-books",
  "ledger:manage-years",
  "ledger:transfer-article",
  "ledger:manage-folios",
  "ledger:record-opening-balance",
  "item:read",
  "item:create",
  "item:update",
  "signature:manage-own",
] as const;

const ROLE_GRANTS: Record<string, string[]> = {
  STORE_KEEPER: [
    "srv:create",
    "srv:read",
    "srv:print",
    "requisition:read-station",
    "requisition:process",
    "siv:issue",
    "siv:read",
    "siv:print",
    "ledger:read",
    "item:read",
    "signature:manage-own",
  ],
  SENIOR_STORE_KEEPER: [
    "srv:create",
    "srv:read",
    "srv:verify",
    "srv:print",
    "requisition:read-station",
    "requisition:process",
    "siv:issue",
    "siv:countersign",
    "siv:read",
    "siv:print",
    "ledger:read",
    "ledger:manage-books",
    "ledger:manage-years",
    "ledger:transfer-article",
    "item:read",
    "signature:manage-own",
    "document:upload",
  ],
  STOCK_CONTROL_OFFICER: [
    "srv:create",
    "srv:read",
    "srv:verify",
    "srv:print",
    "ledger:read",
    "item:read",
    "item:update",
    "signature:manage-own",
  ],
  ACCOUNTS_OFFICER: ["srv:read"],
  INTERNAL_AUDITOR: ["srv:read"],
  SUPER_ADMIN: ["srv:read", "ledger:read"],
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

  const deprecatedCodes = [
    "contract:create",
    "contract:update",
    "contract:read",
    "ledger:manage-folios",
    "ledger:record-opening-balance",
  ];
  for (const code of deprecatedCodes) {
    const separatorIndex = code.indexOf(":");
    const resource = code.slice(0, separatorIndex);
    const action = code.slice(separatorIndex + 1);
    const perm = await prisma.permission.findUnique({
      where: { resource_action: { resource, action } },
    });
    if (!perm) continue;
    await prisma.rolePermission.deleteMany({
      where: { permissionId: perm.id },
    });
  }

  const settings: Array<{ key: string; value: Prisma.InputJsonValue }> = [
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
}
