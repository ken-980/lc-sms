/**
 * @file Vitest unit tests for read-only Stores Ledger queries.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../../lib/prisma";
import {
  getStationFolioById,
  listFolioEntries,
  listStationFolios,
  resolveLedgerReadStationId,
} from "../services/ledger.read.service";
import {
  listFolioEntriesQuerySchema,
  listFoliosQuerySchema,
} from "../schemas/ledger.query.schema";

vi.mock("../../../lib/prisma", () => ({
  prisma: {
    stockFolio: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    stockLedgerEntry: {
      findMany: vi.fn(),
    },
    station: {
      findUnique: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
  },
}));

describe("Stores ledger read service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("paginates folio listing and respects status filters", async () => {
    vi.mocked(prisma.stockFolio.findMany).mockResolvedValue([
      {
        id: "folio-1",
        folioNumber: "F/1",
        balance: 0,
        item: {
          code: "ITM-001",
          name: "A4 Paper",
          reorderLevel: 5,
          category: { name: "Stationery" },
          unitOfMeasure: { code: "REAM" },
        },
        entries: [{ createdAt: new Date("2026-12-01T10:00:00.000Z") }],
      },
      {
        id: "folio-2",
        folioNumber: "F/2",
        balance: 20,
        item: {
          code: "ITM-002",
          name: "Ballpoint Pen",
          reorderLevel: 5,
          category: { name: "Stationery" },
          unitOfMeasure: { code: "BOX" },
        },
        entries: [{ createdAt: new Date("2026-12-02T10:00:00.000Z") }],
      },
    ].filter((folio) => Number(folio.balance) <= 0) as never);

    const query = listFoliosQuerySchema.parse({
      status: "zero",
      page: "1",
      pageSize: "10",
    });
    const res = await listStationFolios("station-a", query);

    expect(res.data).toHaveLength(1);
    expect(res.data[0].folioId).toBe("folio-1");
    expect(res.data[0].status).toBe("zero");
    expect(res.meta.total).toBe(1);
  });

  it("returns 404 when a folio belongs to another station", async () => {
    vi.mocked(prisma.stockFolio.findFirst).mockResolvedValue(null);

    await expect(
      getStationFolioById("station-a", "folio-other-station", ["STORE_KEEPER"]),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("allows global ledger readers to select an existing station", async () => {
    vi.mocked(prisma.station.findUnique).mockResolvedValue({
      id: "station-1",
    } as never);

    await expect(
      resolveLedgerReadStationId(
        {
          user: { id: "reader-1", roles: ["ACCOUNTS_OFFICER"] },
        } as never,
        "station-1",
      ),
    ).resolves.toBe("station-1");
  });

  it("rejects a missing station for global readers and cross-station overrides", async () => {
    vi.mocked(prisma.station.findUnique).mockResolvedValue(null);
    await expect(
      resolveLedgerReadStationId(
        {
          user: { id: "reader-1", roles: ["ACCOUNTS_OFFICER"] },
        } as never,
        "missing-station",
      ),
    ).rejects.toMatchObject({ status: 404 });

    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      stationId: "station-1",
    } as never);
    await expect(
      resolveLedgerReadStationId(
        {
          user: { id: "storekeeper-1", roles: ["STORE_KEEPER"] },
        } as never,
        "station-2",
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("returns entries sharing createdAt in a stable order across repeated requests", async () => {
    const sharedDate = new Date("2026-12-10T08:00:00.000Z");
    vi.mocked(prisma.stockFolio.findFirst).mockResolvedValue({
      id: "folio-1",
    } as never);
    vi.mocked(prisma.stockLedgerEntry.findMany).mockResolvedValue([
      {
        id: "entry-a",
        folioId: "folio-1",
        entryType: "RECEIPT",
        quantityIn: 10,
        quantityOut: 0,
        balanceAfter: 10,
        sivId: null,
        srvId: "srv-1",
        createdById: "user-1",
        createdAt: sharedDate,
        createdBy: { fullName: "Diana Sarpong" },
        srv: { srvNumber: "SRV-2026-001", receivedFrom: "HQ Stores" },
        siv: null,
      },
      {
        id: "entry-b",
        folioId: "folio-1",
        entryType: "ISSUE",
        quantityIn: 0,
        quantityOut: 4,
        balanceAfter: 6,
        sivId: "siv-1",
        srvId: null,
        createdById: "user-1",
        createdAt: sharedDate,
        createdBy: { fullName: "Diana Sarpong" },
        srv: null,
        siv: {
          sivNumber: "SIV-2026-001",
          remarks: null,
          requisition: {
            purpose: "Office supply",
            requestedBy: { fullName: "Kwame Mensah" },
            department: { name: "Operations" },
          },
        },
      },
    ] as never);

    const parsed = listFolioEntriesQuerySchema.parse({});
    const first = await listFolioEntries("station-a", "folio-1", parsed);
    const second = await listFolioEntries("station-a", "folio-1", parsed);

    expect(first.data.map((r) => r.id)).toEqual(["entry-a", "entry-b"]);
    expect(second.data.map((r) => r.id)).toEqual(["entry-a", "entry-b"]);
  });

  it("sets sequenceVerified to false for a tampered balanceAfter while still returning 200 data", async () => {
    vi.mocked(prisma.stockFolio.findFirst).mockResolvedValue({
      id: "folio-1",
    } as never);
    vi.mocked(prisma.stockLedgerEntry.findMany).mockResolvedValue([
      {
        id: "entry-1",
        folioId: "folio-1",
        entryType: "RECEIPT",
        quantityIn: 10,
        quantityOut: 0,
        balanceAfter: 10,
        sivId: null,
        srvId: "srv-1",
        createdById: "user-1",
        createdAt: new Date("2026-12-01T09:00:00.000Z"),
        createdBy: { fullName: "Diana Sarpong" },
        srv: { srvNumber: "SRV-1", receivedFrom: "Supplier A" },
        siv: null,
      },
      {
        id: "entry-2",
        folioId: "folio-1",
        entryType: "ISSUE",
        quantityIn: 0,
        quantityOut: 3,
        balanceAfter: 99, // Tampered (expected 7)
        sivId: "siv-1",
        srvId: null,
        createdById: "user-1",
        createdAt: new Date("2026-12-02T09:00:00.000Z"),
        createdBy: { fullName: "Diana Sarpong" },
        srv: null,
        siv: {
          sivNumber: "SIV-1",
          remarks: null,
          requisition: {
            purpose: "Restock",
            requestedBy: null,
            department: { name: "Transport" },
          },
        },
      },
    ] as never);

    const res = await listFolioEntries(
      "station-a",
      "folio-1",
      listFolioEntriesQuerySchema.parse({}),
    );
    expect(res.data).toHaveLength(2);
    expect(res.meta.sequenceVerified).toBe(false);
  });

  it("falls back issue particulars to department name when requester is null", async () => {
    vi.mocked(prisma.stockFolio.findFirst).mockResolvedValue({
      id: "folio-1",
    } as never);
    vi.mocked(prisma.stockLedgerEntry.findMany).mockResolvedValue([
      {
        id: "entry-issue-1",
        folioId: "folio-1",
        entryType: "ISSUE",
        quantityIn: 0,
        quantityOut: 2,
        balanceAfter: 8,
        sivId: "siv-9",
        srvId: null,
        createdById: "user-1",
        createdAt: new Date("2026-12-05T11:00:00.000Z"),
        createdBy: { fullName: "Diana Sarpong" },
        srv: null,
        siv: {
          sivNumber: "SIV-9",
          remarks: "Urgent dispatch",
          requisition: {
            purpose: "Field patrol",
            requestedBy: null,
            department: { name: "Field Operations" },
          },
        },
      },
    ] as never);

    const res = await listFolioEntries(
      "station-a",
      "folio-1",
      listFolioEntriesQuerySchema.parse({}),
    );
    expect(res.data[0].particulars).toBe("Field Operations");
    expect(res.data[0].signatureInitials).toBe("D.S");
  });
});
