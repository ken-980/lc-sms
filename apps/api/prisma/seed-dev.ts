/**
 * @file Development-only seed: syncs reference data, creates mock GARO
 * departments, staff/stores users (including SENIOR_STORE_KEEPER), stationery
 * items, ledger folios with opening balances, and document sequences.
 *
 * Refuses to run when `NODE_ENV === "production"`. Idempotent.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { AuditModule } from "../src/shared/audit/audit.types";
import { hashPassword } from "../src/shared/security/password.hash";
import { bootstrapSuperAdmin, syncReferenceData } from "./seed";

if (process.env.NODE_ENV === "production") {
  throw new Error("seed-dev must never run in production.");
}

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error("Missing required environment variable: DATABASE_URL");
}

function loadDevSeedPassword(): string {
  const value = process.env.DEV_SEED_PASSWORD?.trim();
  if (!value || value.length < 8) {
    throw new Error(
      "Set DEV_SEED_PASSWORD (min 8 chars) in your local .env to run the dev seed.",
    );
  }
  return value;
}

const devSeedPassword = loadDevSeedPassword();

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

// ----------------------------------------------------------------------------
// Dev Reference & Mock Fixtures
// ----------------------------------------------------------------------------

const DEPARTMENTS = [
  { code: "DEV-ADM", name: "DEV Administration Division" },
  { code: "DEV-STORES", name: "DEV Stores Unit" },
] as const;

const USERS = [
  {
    username: "dev.adm.head",
    email: "dev.adm.head@lc.hea.com",
    staffId: "DEV-0001",
    fullName: "Dev Administration Head",
    rank: "Principal Administrative Officer",
    profileImageUrl: "https://i.pravatar.cc/300",
    dept: "DEV-ADM",
    role: "DEPARTMENT_HEAD",
  },
  {
    username: "dev.adm.staff1",
    email: "dev.adm.staff1@lc.hea.com",
    staffId: "DEV-0002",
    fullName: "Dev Administration Staff 1",
    rank: "Administrative Officer",
    profileImageUrl: "https://i.pravatar.cc/300",
    dept: "DEV-ADM",
    role: "DEPARTMENT_STAFF",
  },
  {
    username: "dev.adm.staff2",
    email: "dev.adm.staff2@lc.hea.com",
    staffId: "DEV-0003",
    fullName: "Dev Administration Staff 2",
    rank: "Assistant Administrative Officer",
    profileImageUrl: "https://i.pravatar.cc/300",
    dept: "DEV-ADM",
    role: "DEPARTMENT_STAFF",
  },
  {
    username: "dev.stores.keeper",
    email: "dev.stores.keeper@lc.hea.com",
    staffId: "DEV-0004",
    fullName: "Dev Storekeeper",
    rank: "Storekeeper",
    profileImageUrl: "https://i.pravatar.cc/300",
    dept: "DEV-STORES",
    role: "STORE_KEEPER",
  },
  {
    username: "dev.stores.stockcontrol",
    email: "dev.stores.stockcontrol@lc.hea.com",
    staffId: "DEV-0005",
    fullName: "Dev Stock Control Officer",
    rank: "Senior Supply Officer",
    profileImageUrl: "https://i.pravatar.cc/300",
    dept: "DEV-STORES",
    role: "STOCK_CONTROL_OFFICER",
  },
  {
    username: "dev.stores.accounts",
    email: "dev.stores.accounts@lc.hea.com",
    staffId: "DEV-0006",
    fullName: "Dev Accounts Officer",
    rank: "Senior Accountant",
    profileImageUrl: "https://i.pravatar.cc/300",
    dept: "DEV-STORES",
    role: "ACCOUNTS_OFFICER",
  },
  {
    username: "dev.stores.senior",
    email: "dev.stores.senior@lc.hea.com",
    staffId: "DEV-0007",
    fullName: "Dev Senior Storekeeper",
    rank: "Principal Storekeeper",
    profileImageUrl: "https://i.pravatar.cc/300",
    dept: "DEV-STORES",
    role: "SENIOR_STORE_KEEPER",
  },
] as const;

const DEV_ITEMS = [
  {
    code: "DEV-STN-0001",
    name: "A4 Paper (80gsm)",
    uomCode: "RM",
    folioNumber: "F/4",
    openingQty: "250.0000",
    unitCost: "65.0000",
    reorderLevel: "50.0000",
  },
  {
    code: "DEV-STN-0002",
    name: "White Envelope (DL)",
    uomCode: "PKT",
    folioNumber: "F/133",
    openingQty: "120.0000",
    unitCost: "18.5000",
    reorderLevel: "25.0000",
  },
  {
    code: "DEV-STN-0003",
    name: "Brown Envelope A4",
    uomCode: "PKT",
    folioNumber: "F/3",
    openingQty: "100.0000",
    unitCost: "28.0000",
    reorderLevel: "20.0000",
  },
  {
    code: "DEV-STN-0004",
    name: "Brown Envelope A3",
    uomCode: "PKT",
    folioNumber: "F/166",
    openingQty: "80.0000",
    unitCost: "42.0000",
    reorderLevel: "15.0000",
  },
  {
    code: "DEV-STN-0005",
    name: "Paper Clip (33mm)",
    uomCode: "PKT",
    folioNumber: "F/151",
    openingQty: "150.0000",
    unitCost: "8.0000",
    reorderLevel: "30.0000",
  },
  {
    code: "DEV-STN-0006",
    name: "File Cover (Flat)",
    uomCode: "PC",
    folioNumber: "F/200",
    openingQty: "500.0000",
    unitCost: "4.5000",
    reorderLevel: "100.0000",
  },
] as const;

/**
 * Seeds demonstration ledger data for the Stores Ledger UI.
 *
 * Creates five realistic articles, one folio each for the station, and a
 * chronologically consistent set of ledger entries whose running balance
 * always equals the previous balance plus receipts minus issues.
 *
 * @param prisma Prisma client instance.
 * @param stationId Station the folios belong to.
 * @returns Resolves when all folios and entries are written.
 */
export async function seedDemoLedger(
  prisma: PrismaClient,
  stationId: string,
): Promise<void> {
  const storekeeper = await prisma.user.findFirst({
    where: { userRoles: { some: { role: { code: "STOREKEEPER" } } } },
    select: { id: true },
  });

  if (!storekeeper) {
    throw new Error("Seed a STOREKEEPER user before seeding ledger demo data.");
  }

  const categories = await prisma.itemCategory.findMany({
    select: { id: true, name: true },
  });
  const units = await prisma.unitOfMeasure.findMany({
    select: { id: true, symbol: true },
  });
  const stationery = categories.find((c) => /station/i.test(c.name))?.id;
  const itCategory = categories.find((c) => /\bit\b|ict/i.test(c.name))?.id;
  const ream = units.find((u) => /ream/i.test(u.symbol))?.id;
  const piece = units.find((u) => /pc|piece|unit/i.test(u.symbol))?.id;

  if (!stationery || !itCategory || !ream || !piece) {
    throw new Error(
      "Seed ItemCategory and UnitOfMeasure reference data first.",
    );
  }

  type Article = {
    code: string;
    name: string;
    categoryId: string;
    unitOfMeasureId: string;
    reorderLevel: string;
    averageUnitCost: string;
    entries: Array<{
      date: string;
      entryType: "OPENING_BALANCE" | "RECEIPT" | "ISSUE" | "RETURN";
      in?: number;
      out?: number;
      remarks: string;
    }>;
  };

  const articles: Article[] = [
    {
      code: "STN-0001",
      name: "A4 Paper 80gsm",
      categoryId: stationery,
      unitOfMeasureId: ream,
      reorderLevel: "20.0000",
      averageUnitCost: "25.4000",
      entries: [
        {
          date: "2026-01-04",
          entryType: "OPENING_BALANCE",
          in: 0,
          remarks: "Balance brought forward",
        },
        {
          date: "2026-02-15",
          entryType: "RECEIPT",
          in: 120,
          remarks: "Received from Lands Commission, replenishment",
        },
        {
          date: "2026-02-20",
          entryType: "ISSUE",
          out: 10,
          remarks: "Issued to GAR Office, registry stationery",
        },
        {
          date: "2026-03-02",
          entryType: "ISSUE",
          out: 5,
          remarks: "Issued to GAR Office, records unit",
        },
        {
          date: "2026-03-18",
          entryType: "ISSUE",
          out: 5,
          remarks: "Issued to Survey Department, field schedules",
        },
        {
          date: "2026-04-07",
          entryType: "ISSUE",
          out: 5,
          remarks: "Issued to GAR Office, administration",
        },
        {
          date: "2026-05-11",
          entryType: "RETURN",
          in: 2,
          remarks: "Returned by records unit, unused reams",
        },
      ],
    },
    {
      code: "STN-0002",
      name: "Ballpoint Pen Blue",
      categoryId: stationery,
      unitOfMeasureId: piece,
      reorderLevel: "50.0000",
      averageUnitCost: "2.1500",
      entries: [
        {
          date: "2026-01-04",
          entryType: "OPENING_BALANCE",
          in: 0,
          remarks: "Balance brought forward",
        },
        {
          date: "2026-02-10",
          entryType: "RECEIPT",
          in: 300,
          remarks: "Received from Kingdom Books and Stationery",
        },
        {
          date: "2026-02-24",
          entryType: "ISSUE",
          out: 40,
          remarks: "Issued to GAR Office, registry",
        },
        {
          date: "2026-03-12",
          entryType: "ISSUE",
          out: 25,
          remarks: "Issued to Human Resource, staff onboarding",
        },
        {
          date: "2026-04-15",
          entryType: "ISSUE",
          out: 30,
          remarks: "Issued to Finance Unit, voucher preparation",
        },
      ],
    },
    {
      code: "STN-0003",
      name: "Box File Legal",
      categoryId: stationery,
      unitOfMeasureId: piece,
      reorderLevel: "15.0000",
      averageUnitCost: "18.7500",
      entries: [
        {
          date: "2026-01-04",
          entryType: "OPENING_BALANCE",
          in: 0,
          remarks: "Balance brought forward",
        },
        {
          date: "2026-02-18",
          entryType: "RECEIPT",
          in: 60,
          remarks: "Received from Benedicta Venture",
        },
        {
          date: "2026-03-05",
          entryType: "ISSUE",
          out: 12,
          remarks: "Issued to Land Title Registry, deed filing",
        },
        {
          date: "2026-04-22",
          entryType: "ISSUE",
          out: 8,
          remarks: "Issued to Survey Department, cadastral records",
        },
        {
          date: "2026-05-30",
          entryType: "ISSUE",
          out: 6,
          remarks: "Issued to GAR Office, general filing",
        },
      ],
    },
    {
      code: "IT-0001",
      name: "HP 85A Toner Cartridge",
      categoryId: itCategory,
      unitOfMeasureId: piece,
      reorderLevel: "6.0000",
      averageUnitCost: "480.0000",
      entries: [
        {
          date: "2026-01-04",
          entryType: "OPENING_BALANCE",
          in: 0,
          remarks: "Balance brought forward",
        },
        {
          date: "2026-02-05",
          entryType: "RECEIPT",
          in: 12,
          remarks: "Received from Techno Systems Ghana",
        },
        {
          date: "2026-02-27",
          entryType: "ISSUE",
          out: 2,
          remarks: "Issued to ICT Unit, registry printers",
        },
        {
          date: "2026-03-20",
          entryType: "ISSUE",
          out: 2,
          remarks: "Issued to Accounts, payroll printing",
        },
        {
          date: "2026-04-28",
          entryType: "ISSUE",
          out: 1,
          remarks: "Issued to GAR Office, correspondence",
        },
        {
          date: "2026-05-15",
          entryType: "RECEIPT",
          in: 6,
          remarks: "Received from Techno Systems Ghana, restock",
        },
      ],
    },
    {
      code: "IT-0002",
      name: "USB Flash Drive 32GB",
      categoryId: itCategory,
      unitOfMeasureId: piece,
      reorderLevel: "10.0000",
      averageUnitCost: "95.0000",
      entries: [
        {
          date: "2026-01-04",
          entryType: "OPENING_BALANCE",
          in: 0,
          remarks: "Balance brought forward",
        },
        {
          date: "2026-02-12",
          entryType: "RECEIPT",
          in: 25,
          remarks: "Received from Digital Hub Ltd",
        },
        {
          date: "2026-03-03",
          entryType: "ISSUE",
          out: 4,
          remarks: "Issued to ICT Unit, system backups",
        },
        {
          date: "2026-03-25",
          entryType: "ISSUE",
          out: 3,
          remarks: "Issued to Survey Department, field data transfer",
        },
        {
          date: "2026-04-30",
          entryType: "ISSUE",
          out: 2,
          remarks: "Issued to GAR Office, correspondence archive",
        },
      ],
    },
  ];

  for (const [index, article] of articles.entries()) {
    const item = await prisma.item.upsert({
      where: { code: article.code },
      update: {},
      create: {
        code: article.code,
        name: article.name,
        categoryId: article.categoryId,
        unitOfMeasureId: article.unitOfMeasureId,
        reorderLevel: article.reorderLevel,
        status: "ACTIVE",
        createdById: storekeeper.id,
      },
    });

    const folio = await prisma.stockFolio.upsert({
      where: { itemId_stationId: { itemId: item.id, stationId } },
      update: {},
      create: {
        itemId: item.id,
        stationId,
        folioNumber: String(index + 1),
        balance: "0.0000",
        averageUnitCost: article.averageUnitCost,
      },
    });

    const existing = await prisma.stockLedgerEntry.count({
      where: { folioId: folio.id },
    });
    if (existing > 0) continue;

    let balance = 0;

    for (const entry of article.entries) {
      balance += (entry.in ?? 0) - (entry.out ?? 0);

      await prisma.stockLedgerEntry.create({
        data: {
          folioId: folio.id,
          entryType: entry.entryType,
          quantityIn: (entry.in ?? 0).toFixed(4),
          quantityOut: (entry.out ?? 0).toFixed(4),
          balanceAfter: balance.toFixed(4),
          unitCost: article.averageUnitCost,
          totalValue: (
            (entry.in ?? 0) * Number(article.averageUnitCost)
          ).toFixed(2),
          remarks: entry.remarks,
          createdById: storekeeper.id,
          createdAt: new Date(`${entry.date}T09:00:00.000Z`),
        },
      });
    }

    await prisma.stockFolio.update({
      where: { id: folio.id },
      data: { balance: balance.toFixed(4) },
    });
  }
}

/**
 * Seeds development departments, users, stationery items, opening ledger
 * balances, and document sequences.
 *
 * @param {string} password Plaintext dev seed password (hashed once before DB writes).
 * @returns {Promise<void>}
 */
async function seedDevFixtures(password: string): Promise<void> {
  const superAdmin = await prisma.user.findFirst({
    where: {
      deletedAt: null,
      userRoles: { some: { status: "ACTIVE", role: { code: "SUPER_ADMIN" } } },
    },
    select: { id: true },
  });
  if (!superAdmin) {
    throw new Error("No SUPER_ADMIN found. Run `pnpm prisma db seed` first.");
  }

  const garoStation = await prisma.station.findUnique({
    where: { code: "GARO" },
    select: { id: true },
  });
  if (!garoStation) {
    throw new Error("Station GARO not found. Run `pnpm prisma db seed` first.");
  }

  const roles = await prisma.role.findMany({
    select: { id: true, code: true },
  });
  const roleId = (code: string) => {
    const r = roles.find((x) => x.code === code);
    if (!r) throw new Error(`Role ${code} not found.`);
    return r.id;
  };

  const passwordHash = await hashPassword(password);

  // 1. Departments scoped to GARO
  const deptIds: Record<string, string> = {};
  for (const d of DEPARTMENTS) {
    const dept = await prisma.department.upsert({
      where: { code: d.code },
      update: { name: d.name, stationId: garoStation.id },
      create: {
        code: d.code,
        name: d.name,
        stationId: garoStation.id,
        createdById: superAdmin.id,
      },
    });
    deptIds[d.code] = dept.id;
  }

  // 2. Users + role assignments + department head link
  let stockControlUserId = superAdmin.id;

  for (const u of USERS) {
    const user = await prisma.user.upsert({
      where: { staffId: u.staffId },
      update: {
        username: u.username,
        email: u.email,
        fullName: u.fullName,
        rank: u.rank,
        profileImageUrl: u.profileImageUrl,
        departmentId: deptIds[u.dept],
        stationId: garoStation.id,
        mustChangePassword: false, // Bypasses forced password change screen
        mfaEnabled: false, // Bypasses MFA requirement
      },
      create: {
        username: u.username,
        email: u.email,
        staffId: u.staffId,
        fullName: u.fullName,
        rank: u.rank,
        profileImageUrl: u.profileImageUrl,
        passwordHash,
        mustChangePassword: false, // Bypasses forced password change screen
        mfaEnabled: false, // Bypasses MFA requirement
        status: "ACTIVE",
        departmentId: deptIds[u.dept],
        stationId: garoStation.id,
        createdById: superAdmin.id,
      },
    });

    if (u.role === "STOCK_CONTROL_OFFICER") {
      stockControlUserId = user.id;
    }

    const hasRole = await prisma.userRole.findFirst({
      where: { userId: user.id, roleId: roleId(u.role), status: "ACTIVE" },
    });
    if (!hasRole) {
      await prisma.userRole.create({
        data: {
          userId: user.id,
          roleId: roleId(u.role),
          assignedById: superAdmin.id,
        },
      });
    }

    if (u.role === "DEPARTMENT_HEAD") {
      await prisma.department.update({
        where: { id: deptIds[u.dept] },
        data: { headId: user.id },
      });
    }
  }

  // 3. Item Category: STATIONERY
  const stationeryCategory = await prisma.itemCategory.upsert({
    where: { code: "STATIONERY" },
    update: {},
    create: {
      code: "STATIONERY",
      name: "Stationery & Office Consumables",
      description: "General office stationery and paper consumables",
    },
  });

  const uoms = await prisma.unitOfMeasure.findMany({
    select: { id: true, code: true },
  });
  const uomId = (code: string) => {
    const u = uoms.find((x) => x.code === code);
    if (!u) throw new Error(`Unit of measure ${code} not found.`);
    return u.id;
  };

  // 4. Items, StockFolios (balance 0), and OPENING_BALANCE ledger entries
  for (const itemSpec of DEV_ITEMS) {
    const item = await prisma.item.upsert({
      where: { code: itemSpec.code },
      update: {
        name: itemSpec.name,
        categoryId: stationeryCategory.id,
        unitOfMeasureId: uomId(itemSpec.uomCode),
        reorderLevel: new Prisma.Decimal(itemSpec.reorderLevel),
      },
      create: {
        code: itemSpec.code,
        name: itemSpec.name,
        categoryId: stationeryCategory.id,
        unitOfMeasureId: uomId(itemSpec.uomCode),
        reorderLevel: new Prisma.Decimal(itemSpec.reorderLevel),
        createdById: stockControlUserId,
      },
    });

    // Create folio with balance 0; DB trigger trg_stock_ledger_apply updates balance
    const folio = await prisma.stockFolio.upsert({
      where: {
        itemId_stationId: {
          itemId: item.id,
          stationId: garoStation.id,
        },
      },
      update: {
        averageUnitCost: new Prisma.Decimal(itemSpec.unitCost),
      },
      create: {
        itemId: item.id,
        stationId: garoStation.id,
        folioNumber: itemSpec.folioNumber,
        balance: new Prisma.Decimal(0),
        averageUnitCost: new Prisma.Decimal(itemSpec.unitCost),
      },
    });

    // Skip if opening balance entry already exists (partial unique index protection)
    const existingOpening = await prisma.stockLedgerEntry.findFirst({
      where: { folioId: folio.id, entryType: "OPENING_BALANCE" },
      select: { id: true },
    });

    if (!existingOpening) {
      const qty = new Prisma.Decimal(itemSpec.openingQty);
      const cost = new Prisma.Decimal(itemSpec.unitCost);
      const totalVal = qty.mul(cost).toDecimalPlaces(2);

      await prisma.stockLedgerEntry.create({
        data: {
          folioId: folio.id,
          entryType: "OPENING_BALANCE",
          quantityIn: qty,
          quantityOut: new Prisma.Decimal(0),
          balanceAfter: qty,
          unitCost: cost,
          totalValue: totalVal,
          remarks: "Initial development seed opening balance",
          createdById: stockControlUserId,
        },
      });
    }
  }

  // 5. Document Sequences for GARO / Current Year (update: {} preserves counters)
  const currentYear = new Date().getFullYear();

  await prisma.documentSequence.upsert({
    where: {
      documentType_stationId_year: {
        documentType: "SIV",
        stationId: garoStation.id,
        year: currentYear,
      },
    },
    update: {},
    create: {
      documentType: "SIV",
      stationId: garoStation.id,
      year: currentYear,
      lastNumber: 1951,
    },
  });

  await prisma.documentSequence.upsert({
    where: {
      documentType_stationId_year: {
        documentType: "REQUISITION",
        stationId: garoStation.id,
        year: currentYear,
      },
    },
    update: {},
    create: {
      documentType: "REQUISITION",
      stationId: garoStation.id,
      year: currentYear,
      lastNumber: 0,
    },
  });

  // 6. Summary Audit Log
  await prisma.auditLog.create({
    data: {
      actorId: superAdmin.id,
      action: "dev.seed",
      module: AuditModule.SYSTEM,
      recordType: "DevSeed",
      newValues: {
        station: "GARO",
        departments: DEPARTMENTS.map((d) => d.code),
        users: USERS.map((u) => u.username),
        items: DEV_ITEMS.map((i) => i.code),
      },
      result: "SUCCESS",
    },
  });

  console.log("\nDev accounts & stationery stock ready:");
  for (const u of USERS) console.log(`  ${u.username.padEnd(24)} ${u.role}`);
}

/**
 * Dev seed entry point.
 * @returns {Promise<void>}
 */
async function main(): Promise<void> {
  const superAdminRoleId = await syncReferenceData();
  await bootstrapSuperAdmin(superAdminRoleId);
  await seedDevFixtures(devSeedPassword);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
