/**
 * @file Focused tests for ledger book and year-end read services.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../../lib/prisma";
import { listLedgerBooks } from "../services/ledger.books.service";
import {
  getCurrentLedgerYear,
  getYearClosePreview,
  getYearOpenPreview,
} from "../services/ledger.year-transfer.service";

vi.mock("../../../lib/prisma", () => ({
  prisma: {
    systemSetting: { findMany: vi.fn() },
    ledgerBook: { findMany: vi.fn(), count: vi.fn() },
    ledgerYear: { findFirst: vi.fn() },
    srv: { findMany: vi.fn() },
    siv: { findMany: vi.fn() },
    ledgerPage: { findMany: vi.fn() },
  },
}));

describe("Stores ledger book and year reads", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("applies a selected station and status to the ledger book query", async () => {
    vi.mocked(prisma.systemSetting.findMany).mockResolvedValue([] as never);
    vi.mocked(prisma.ledgerBook.findMany).mockResolvedValue([
      {
        id: "book-1",
        stationId: "station-1",
        ledgerType: "IT",
        bookNumber: 1,
        name: "IT Book 1",
        status: "OPEN",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        _count: { pages: 0 },
      },
    ] as never);
    vi.mocked(prisma.ledgerBook.count).mockResolvedValue(1);

    const result = await listLedgerBooks(
      {
        userId: "reader-1",
        stationId: "station-1",
        roles: ["ACCOUNTS_OFFICER"],
      },
      { page: 1, pageSize: 25, status: "OPEN" },
    );

    expect(prisma.ledgerBook.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { stationId: "station-1", status: "OPEN" },
      }),
    );
    expect(result.data[0]).toMatchObject({
      id: "book-1",
      title: "IT Book 1",
      status: "OPEN",
    });
  });

  it("returns an empty paginated list when a station has no books", async () => {
    vi.mocked(prisma.systemSetting.findMany).mockResolvedValue([] as never);
    vi.mocked(prisma.ledgerBook.findMany).mockResolvedValue([]);
    vi.mocked(prisma.ledgerBook.count).mockResolvedValue(0);

    const result = await listLedgerBooks(
      { userId: "keeper-1", stationId: "station-empty", roles: ["STORE_KEEPER"] },
      { page: 1, pageSize: 25 },
    );

    expect(result).toEqual({
      data: [],
      meta: { page: 1, pageSize: 25, total: 0 },
    });
  });

  it("denies department-only roles from listing ledger books", async () => {
    await expect(
      listLedgerBooks(
        {
          userId: "department-user",
          stationId: "station-1",
          roles: ["DEPARTMENT_HEAD"],
        },
        { page: 1, pageSize: 25 },
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("returns NONE when a station has no ledger year", async () => {
    vi.mocked(prisma.ledgerYear.findFirst).mockResolvedValue(null);

    const result = await getCurrentLedgerYear("station-empty");

    expect(result).toMatchObject({
      stationId: "station-empty",
      status: "NONE",
      openedOn: null,
      closedOn: null,
      movementsLocked: true,
    });
  });

  it("returns a quantities-only opening preview for active pages", async () => {
    const latestYear = new Date().getUTCFullYear() - 1;
    vi.mocked(prisma.ledgerYear.findFirst)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ year: latestYear } as never);
    vi.mocked(prisma.ledgerPage.findMany).mockResolvedValue([
      {
        folioId: "folio-1",
        pageNumber: 2,
        book: { ledgerType: "IT", name: "IT Book 1" },
        folio: {
          balance: 12,
          item: {
            code: "ITEM-1",
            name: "Paper",
            unitOfMeasure: { code: "REAM" },
          },
        },
      },
    ] as never);

    const result = await getYearOpenPreview(
      "station-1",
      new Date().toISOString().slice(0, 10),
    );

    expect(result.year).toBe(latestYear + 1);
    expect(result.lines).toEqual([
      {
        folioId: "folio-1",
        articleCode: "ITEM-1",
        articleName: "Paper",
        ledgerType: "IT",
        bookTitle: "IT Book 1",
        pageNumber: 2,
        openingBalance: 12,
        unitSymbol: "REAM",
      },
    ]);
    expect(result.lines[0]).not.toHaveProperty("cost");
  });

  it("maps pending receipts and issues to actionable year-close blockers", async () => {
    vi.mocked(prisma.ledgerYear.findFirst).mockResolvedValue({
      year: 2026,
    } as never);
    vi.mocked(prisma.srv.findMany).mockResolvedValue([
      { id: "srv-1", srvNumber: "SRV-1" },
    ] as never);
    vi.mocked(prisma.siv.findMany).mockResolvedValue([
      { id: "siv-1", sivNumber: "SIV-1" },
    ] as never);
    vi.mocked(prisma.ledgerPage.findMany).mockResolvedValue([
      { id: "page-1" },
    ] as never);

    const result = await getYearClosePreview("station-1");

    expect(result).toMatchObject({
      year: 2026,
      canClose: false,
      closingPagesCount: 1,
      blockers: [
        {
          kind: "PENDING_SRV_VERIFICATION",
          reference: "SRV-1",
          href: "/storekeeper/receipts/verification/srv-1",
        },
        {
          kind: "PENDING_SIV_COUNTERSIGNATURE",
          reference: "SIV-1",
          href: "/storekeeper/sivs/siv-1",
        },
      ],
    });
  });
});
