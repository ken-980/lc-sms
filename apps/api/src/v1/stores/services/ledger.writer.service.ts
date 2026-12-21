/**
 * @file Single authoritative writer for `StockLedgerEntry` rows, page allocation,
 * 24-row carry-forwards, and book rollover inside an active Prisma transaction.
 */
import { Prisma } from "../../../generated/prisma/client";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import { accraCalendarDateUtc } from "./ledger.date.util";

export type LedgerTypeCode = "IT" | "PRINTING" | "STATIONERY" | "GENERAL";

export type LedgerWriteEntryType =
  | "ISSUE"
  | "RECEIPT"
  | "DONATION"
  | "RETURN"
  | "TRANSFER_IN"
  | "OPENING_BALANCE"
  | "ADJUSTMENT"
  | "BALANCE_BROUGHT_DOWN"
  | "BALANCE_CARRIED_DOWN"
  | "YEAR_CLOSING"
  | "YEAR_OPENING";

export interface LedgerWriteInput {
  stationId: string;
  folioId: string;
  itemId: string;
  entryType: LedgerWriteEntryType;
  quantityIn: number;
  quantityOut: number;
  voucherLabel: string | null;
  partyLabel: string | null;
  purpose: string | null;
  actorId: string;
  signerNameSnapshot: string;
  signatureImageId: string | null;
  targetLedgerType?: LedgerTypeCode | null;
  entryDateOverride?: Date;
  srvId?: string | null;
  sivId?: string | null;
}

export interface LedgerPreviewRow {
  folioId: string;
  itemId: string;
  ledgerType: LedgerTypeCode;
  bookId: string;
  bookName: string;
  pageId: string | null;
  pageNumber: number;
  rowNumber: number;
  entryType: LedgerWriteEntryType;
  quantityIn: number;
  quantityOut: number;
  resultingBalance: number;
  voucherLabel: string | null;
  partyLabel: string | null;
  purpose: string | null;
  flags: Array<
    "first_page_for_article" | "new_page_will_be_opened" | "ledger_closed"
  >;
}

type LedgerPageWithBook = {
  id: string;
  bookId: string;
  pageNumber: number;
  book: Prisma.LedgerBookGetPayload<{}>;
};

const DEFAULT_ROWS_PER_PAGE = 24;
const CARRY_ROW_NUMBER = 24;

async function getLedgerSettings(tx: Prisma.TransactionClient) {
  const rows = await tx.systemSetting.findMany({
    where: {
      key: { in: ["ledger_rows_per_page", "ledger_pages_per_book"] },
    },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    rowsPerPage: Number(
      map.get("ledger_rows_per_page") ?? DEFAULT_ROWS_PER_PAGE,
    ),
    pagesPerBook: Number(map.get("ledger_pages_per_book") ?? 200),
  };
}

function formatBookPageRef(
  bookName: string,
  pageNumber: number,
  otherBookName?: string,
): string {
  if (otherBookName && otherBookName !== bookName) {
    return `${otherBookName} page ${pageNumber}`;
  }
  return `page ${pageNumber}`;
}

/**
 * Resolves the active OPEN book for a station and ledger type, or throws
 * `LEDGER_NO_OPEN_BOOK` (409/422 per your error handler).
 */
async function requireOpenBook(
  tx: Prisma.TransactionClient,
  stationId: string,
  ledgerType: LedgerTypeCode,
) {
  const book = await tx.ledgerBook.findFirst({
    where: { stationId, ledgerType, status: "OPEN" },
    orderBy: { bookNumber: "desc" },
  });
  if (!book) {
    throw HttpError.conflict(
      `Ask the Senior Storekeeper to create a ${ledgerType} ledger book`,
      { code: ErrorCode.LEDGER_NO_OPEN_BOOK },
    );
  }
  return book;
}

/**
 * Executes or previews writing one or more ledger movements inside `tx`.
 * Locks `stock_folios` in ascending `id` order before touching pages or rows.
 */
async function processLedgerInputs(
  tx: Prisma.TransactionClient,
  inputs: LedgerWriteInput[],
  mode: "write" | "preview",
) {
  if (inputs.length === 0)
    return { rows: [], previews: [] as LedgerPreviewRow[] };

  const stationId = inputs[0].stationId;
  const openYear = await tx.ledgerYear.findFirst({
    where: { stationId, status: "OPEN" },
  });

  if (!openYear) {
    if (mode === "preview") {
      return {
        rows: [],
        previews: inputs.map((i) => ({
          folioId: i.folioId,
          itemId: i.itemId,
          ledgerType: (i.targetLedgerType ?? "GENERAL") as LedgerTypeCode,
          bookId: "",
          bookName: "",
          pageId: null,
          pageNumber: 0,
          rowNumber: 0,
          entryType: i.entryType,
          quantityIn: i.quantityIn,
          quantityOut: i.quantityOut,
          resultingBalance: 0,
          voucherLabel: i.voucherLabel,
          partyLabel: i.partyLabel,
          purpose: i.purpose,
          flags: ["ledger_closed" as const],
        })),
      };
    }
    throw HttpError.conflict(
      "The ledger is closed until the new year is opened",
      { code: ErrorCode.LEDGER_CLOSED },
    );
  }

  const settings = await getLedgerSettings(tx);
  const uniqueFolioIds = Array.from(
    new Set(inputs.map((i) => i.folioId)),
  ).sort();

  for (const folioId of uniqueFolioIds) {
    await tx.$executeRaw`SELECT id FROM stock_folios WHERE id = ${folioId}::uuid FOR UPDATE`;
  }

  const writtenRows: unknown[] = [];
  const previews: LedgerPreviewRow[] = [];
  const todayDate = accraCalendarDateUtc(new Date());

  for (const input of inputs) {
    const entryDate = input.entryDateOverride ?? todayDate;

    const folio = await tx.stockFolio.findUniqueOrThrow({
      where: { id: input.folioId },
      include: {
        item: {
          include: { unitOfMeasure: { select: { name: true, code: true } } },
        },
      },
    });

    // Current balance from latest ledger entry or folio snapshot (never write balance)
    const latestEntry = await tx.stockLedgerEntry.findFirst({
      where: { folioId: folio.id },
      orderBy: [{ createdAt: "desc" }, { rowNumber: "desc" }, { id: "desc" }],
      select: { balanceAfter: true },
    });
    let currentBalance = latestEntry
      ? Number(latestEntry.balanceAfter)
      : Number(folio.balance ?? 0);

    // Active page for this folio
    let activePage: LedgerPageWithBook | null = await tx.ledgerPage.findFirst({
      where: { folioId: folio.id, status: "ACTIVE" },
      include: { book: true },
      orderBy: { pageNumber: "desc" },
    });

    const flags: LedgerPreviewRow["flags"] = [];

    if (!activePage) {
      const ledgerType = input.targetLedgerType;
      if (!ledgerType) {
        throw HttpError.unprocessable(
          "A target ledger type is required for an article without a ledger page.",
          ErrorCode.LEDGER_TYPE_REQUIRED,
        );
      }

      const book = await requireOpenBook(tx, stationId, ledgerType);
      const maxPage = await tx.ledgerPage.aggregate({
        where: { bookId: book.id },
        _max: { pageNumber: true },
      });
      const nextPageNumber = (maxPage._max.pageNumber ?? 0) + 1;

      if (nextPageNumber > settings.pagesPerBook) {
        if (mode === "write") {
          await tx.ledgerBook.update({
            where: { id: book.id },
            data: { status: "FULL" },
          });
        }
        throw HttpError.conflict("LEDGER_BOOK_FULL", {
          code: ErrorCode.LEDGER_BOOK_FULL,
        });
      }

      flags.push("first_page_for_article");

      if (mode === "write") {
        activePage = await tx.ledgerPage.create({
          data: {
            bookId: book.id,
            folioId: folio.id,
            pageNumber: nextPageNumber,
            articleNameSnapshot: folio.item.name,
            unitNameSnapshot:
              folio.item.unitOfMeasure?.name ??
              folio.item.unitOfMeasure?.code ??
              "",
            status: "ACTIVE",
          },
          include: { book: true },
        });

        if (nextPageNumber >= settings.pagesPerBook) {
          await tx.ledgerBook.update({
            where: { id: book.id },
            data: { status: "FULL" },
          });
        }
      } else {
        activePage = {
          id: `preview-page-${folio.id}`,
          bookId: book.id,
          pageNumber: nextPageNumber,
          book,
        } as LedgerPageWithBook;
      }
    }

    if (mode === "write") {
      await tx.$executeRaw`SELECT id FROM ledger_pages WHERE id = ${activePage.id}::uuid FOR UPDATE`;
    }

    const lastRow = await tx.stockLedgerEntry.findFirst({
      where: { pageId: activePage.id },
      orderBy: { rowNumber: "desc" },
      select: { rowNumber: true },
    });
    let nextRow = (lastRow?.rowNumber ?? 0) + 1;

    // Carry-forward if next row would be row 24 (reserved strictly for Bal c/d)
    if (nextRow >= CARRY_ROW_NUMBER) {
      const targetType = activePage.book.ledgerType as LedgerTypeCode;
      const nextBook = await requireOpenBook(tx, stationId, targetType);
      const maxPage = await tx.ledgerPage.aggregate({
        where: { bookId: nextBook.id },
        _max: { pageNumber: true },
      });
      const contPageNumber = (maxPage._max.pageNumber ?? 0) + 1;

      if (contPageNumber > settings.pagesPerBook) {
        if (mode === "write") {
          await tx.ledgerBook.update({
            where: { id: nextBook.id },
            data: { status: "FULL" },
          });
        }
        throw HttpError.conflict("LEDGER_BOOK_FULL", {
          code: ErrorCode.LEDGER_BOOK_FULL,
        });
      }

      flags.push("new_page_will_be_opened");

      const cdRef = formatBookPageRef(
        activePage.book.name,
        contPageNumber,
        nextBook.id !== activePage.book.id ? nextBook.name : undefined,
      );
      const bdRef = formatBookPageRef(
        nextBook.name,
        activePage.pageNumber,
        nextBook.id !== activePage.book.id ? activePage.book.name : undefined,
      );

      if (mode === "write") {
        await tx.stockLedgerEntry.create({
          data: {
            folioId: folio.id,
            pageId: activePage.id,
            rowNumber: CARRY_ROW_NUMBER,
            entryType: "BALANCE_CARRIED_DOWN",
            entryDate,
            quantityIn: new Prisma.Decimal(0),
            quantityOut: new Prisma.Decimal(0),
            balanceAfter: new Prisma.Decimal(currentBalance),
            voucherLabel: null,
            partyLabel: null,
            purpose: `Bal c/d to ${cdRef}`,
            signerNameSnapshot: input.signerNameSnapshot,
            signatureImageId: input.signatureImageId,
            createdById: input.actorId,
          },
        });

        await tx.ledgerPage.update({
          where: { id: activePage.id },
          data: { status: "CARRIED" },
        });

        const contPage = await tx.ledgerPage.create({
          data: {
            bookId: nextBook.id,
            folioId: folio.id,
            pageNumber: contPageNumber,
            previousPageId: activePage.id,
            articleNameSnapshot: folio.item.name,
            unitNameSnapshot:
              folio.item.unitOfMeasure?.name ??
              folio.item.unitOfMeasure?.code ??
              "",
            status: "ACTIVE",
          },
          include: { book: true },
        });

        if (contPageNumber >= settings.pagesPerBook) {
          await tx.ledgerBook.update({
            where: { id: nextBook.id },
            data: { status: "FULL" },
          });
        }

        await tx.stockLedgerEntry.create({
          data: {
            folioId: folio.id,
            pageId: contPage.id,
            rowNumber: 1,
            entryType: "BALANCE_BROUGHT_DOWN",
            entryDate,
            quantityIn: new Prisma.Decimal(0),
            quantityOut: new Prisma.Decimal(0),
            balanceAfter: new Prisma.Decimal(currentBalance),
            voucherLabel: null,
            partyLabel: null,
            purpose: `Bal b/d from ${bdRef}`,
            signerNameSnapshot: input.signerNameSnapshot,
            signatureImageId: input.signatureImageId,
            createdById: input.actorId,
          },
        });

        activePage = contPage;
        nextRow = 2;
      } else {
        activePage = {
          id: `preview-cont-${folio.id}`,
          bookId: nextBook.id,
          pageNumber: contPageNumber,
          book: nextBook,
        } as LedgerPageWithBook;
        nextRow = 2;
      }
    }

    const nextBalance = currentBalance + input.quantityIn - input.quantityOut;
    const trimmedPurpose = input.purpose ? input.purpose.slice(0, 200) : null;

    if (mode === "write") {
      const created = await tx.stockLedgerEntry.create({
        data: {
          folioId: folio.id,
          pageId: activePage.id,
          rowNumber: nextRow,
          entryType: input.entryType,
          entryDate,
          quantityIn: new Prisma.Decimal(input.quantityIn),
          quantityOut: new Prisma.Decimal(input.quantityOut),
          balanceAfter: new Prisma.Decimal(nextBalance),
          voucherLabel: input.voucherLabel,
          partyLabel: input.partyLabel,
          purpose: trimmedPurpose,
          signerNameSnapshot: input.signerNameSnapshot,
          signatureImageId: input.signatureImageId,
          srvId: input.srvId ?? null,
          sivId: input.sivId ?? null,
          createdById: input.actorId,
        },
      });
      writtenRows.push(created);
    }

    previews.push({
      folioId: folio.id,
      itemId: folio.itemId,
      ledgerType: activePage.book.ledgerType as LedgerTypeCode,
      bookId: activePage.book.id,
      bookName: activePage.book.name,
      pageId: mode === "write" ? activePage.id : null,
      pageNumber: activePage.pageNumber,
      rowNumber: nextRow,
      entryType: input.entryType,
      quantityIn: input.quantityIn,
      quantityOut: input.quantityOut,
      resultingBalance: nextBalance,
      voucherLabel: input.voucherLabel,
      partyLabel: input.partyLabel,
      purpose: trimmedPurpose,
      flags,
    });
  }

  return { rows: writtenRows, previews };
}

/**
 * Writes ledger entries inside an existing transaction.
 */
export async function writeLedgerEntries(
  tx: Prisma.TransactionClient,
  inputs: LedgerWriteInput[],
) {
  const { rows } = await processLedgerInputs(tx, inputs, "write");
  return rows;
}

/**
 * Previews ledger rows and page allocations without persisting anything.
 */
export async function previewLedgerEntries(
  tx: Prisma.TransactionClient,
  inputs: LedgerWriteInput[],
) {
  const { previews } = await processLedgerInputs(tx, inputs, "preview");
  return previews;
}
