/**
 * @file Service operations for LedgerYear status/close-preview/close/open
 * and cross-type article transfers using `writeLedgerEntries`.
 */
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { record } from "../../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import { accraCalendarDateUtc, accraYear } from "./ledger.date.util";
import {
  previewLedgerEntries,
  writeLedgerEntries,
  type LedgerTypeCode,
  type LedgerWriteInput,
} from "./ledger.writer.service";

const REAUTH_MAX_AGE_MS = 5 * 60 * 1000;

export interface LedgerActionActor {
  actorId: string;
  sessionId: string;
  lastReauthAt: Date | null;
  stationId: string;
  roles: string[];
  ipAddress?: string;
  userAgent?: string;
}

function assertRecentReauth(lastReauthAt: Date | null): void {
  if (!lastReauthAt) {
    throw HttpError.unauthorized(
      "Re-authentication required for this action.",
      "REAUTH_REQUIRED",
    );
  }
  if (Date.now() - lastReauthAt.getTime() > REAUTH_MAX_AGE_MS) {
    throw HttpError.unauthorized(
      "Re-authentication has expired. Please re-authenticate and retry.",
      "REAUTH_REQUIRED",
    );
  }
}

async function requireActiveSignature(actorId: string) {
  const sig = await prisma.userSignature.findFirst({
    where: { userId: actorId, isActive: true },
    select: { id: true, user: { select: { fullName: true } } },
  });
  if (!sig) {
    throw HttpError.unprocessable(
      "An active signature image is required for this action.",
      "SIGNATURE_REQUIRED",
    );
  }
  return {
    signatureImageId: sig.id,
    signerNameSnapshot: sig.user.fullName,
  };
}

/**
 * Returns the station's current LedgerYear and whether movements are locked.
 */
export async function getCurrentLedgerYear(stationId: string) {
  const currentYear = await prisma.ledgerYear.findFirst({
    where: { stationId, status: "OPEN" },
    orderBy: { year: "desc" },
  });

  const latest =
    currentYear ??
    (await prisma.ledgerYear.findFirst({
      where: { stationId },
      orderBy: { year: "desc" },
    }));

  return {
    stationId,
    year: latest?.year ?? accraYear(new Date()),
    status: latest?.status ?? "NONE",
    openedOn: latest?.openedOn?.toISOString().slice(0, 10) ?? null,
    closedOn: latest?.closedAt?.toISOString().slice(0, 10) ?? null,
    movementsLocked: !currentYear,
  };
}

function validateOpeningDate(year: number, openedOn: string): Date {
  const today = accraCalendarDateUtc(new Date());
  const janFirst = new Date(Date.UTC(year, 0, 1));
  const parsedOpenedOn = accraCalendarDateUtc(new Date(openedOn));

  if (
    Number.isNaN(parsedOpenedOn.getTime()) ||
    parsedOpenedOn < janFirst ||
    parsedOpenedOn > today
  ) {
    throw HttpError.badRequest(
      `openedOn must be between 01/01/${year} and today (Africa/Accra).`,
      ErrorCode.VALIDATION_ERROR,
    );
  }
  return parsedOpenedOn;
}

async function getNextLedgerYear(stationId: string): Promise<number> {
  const openYear = await prisma.ledgerYear.findFirst({
    where: { stationId, status: "OPEN" },
    select: { year: true },
  });
  if (openYear) {
    throw HttpError.conflict(`Ledger year ${openYear.year} is already OPEN.`, {
      code: ErrorCode.CONFLICT,
    });
  }

  const latestYear = await prisma.ledgerYear.findFirst({
    where: { stationId },
    orderBy: { year: "desc" },
    select: { year: true },
  });
  return latestYear ? latestYear.year + 1 : accraYear(new Date());
}

/**
 * Previews quantities and active pages that will receive opening-year rows.
 */
export async function getYearOpenPreview(
  stationId: string,
  openedOn: string,
) {
  const year = await getNextLedgerYear(stationId);
  const parsedOpenedOn = validateOpeningDate(year, openedOn);
  const today = accraCalendarDateUtc(new Date()).toISOString().slice(0, 10);
  const pages = await prisma.ledgerPage.findMany({
    where: { status: "ACTIVE", book: { stationId } },
    select: {
      folioId: true,
      pageNumber: true,
      book: { select: { ledgerType: true, name: true } },
      folio: {
        select: {
          balance: true,
          item: {
            select: {
              code: true,
              name: true,
              unitOfMeasure: { select: { code: true } },
            },
          },
        },
      },
    },
    orderBy: { folioId: "asc" },
  });
  const lines = pages.map((page) => ({
    folioId: page.folioId,
    articleCode: page.folio.item.code,
    articleName: page.folio.item.name,
    ledgerType: page.book.ledgerType,
    bookTitle: page.book.name,
    pageNumber: page.pageNumber,
    openingBalance: Number(page.folio.balance),
    unitSymbol: page.folio.item.unitOfMeasure.code,
  }));

  return {
    year,
    openedOn: parsedOpenedOn.toISOString().slice(0, 10),
    minDate: `${year}-01-01`,
    maxDate: today,
    openingLinesCount: lines.length,
    lines,
  };
}

/**
 * Returns blockers (pending SRVs/SIVs) and how many ACTIVE pages will receive
 * a YEAR_CLOSING row.
 */
export async function getYearClosePreview(stationId: string) {
  const [latestYear, pendingSrvs, pendingSivs, activePages] = await Promise.all([
    prisma.ledgerYear.findFirst({
      where: { stationId },
      orderBy: { year: "desc" },
      select: { year: true },
    }),
    prisma.srv.findMany({
      where: { stationId, status: "PENDING_VERIFICATION" },
      select: { id: true, srvNumber: true },
    }),
    prisma.siv.findMany({
      where: { stationId, status: "PENDING_COUNTERSIGNATURE" },
      select: { id: true, sivNumber: true },
    }),
    prisma.ledgerPage.findMany({
      where: { status: "ACTIVE", book: { stationId } },
      select: { id: true, folioId: true, pageNumber: true },
    }),
  ]);

  const blockers = [
    ...pendingSrvs.map((s) => ({
      id: s.id,
      kind: "PENDING_SRV_VERIFICATION" as const,
      reference: s.srvNumber ?? s.id,
      summary: "Stock receipt voucher is awaiting verification.",
      href: `/storekeeper/receipts/verification/${encodeURIComponent(s.id)}`,
    })),
    ...pendingSivs.map((s) => ({
      id: s.id,
      kind: "PENDING_SIV_COUNTERSIGNATURE" as const,
      reference: s.sivNumber ?? s.id,
      summary: "Stores issue voucher is awaiting countersignature.",
      href: `/storekeeper/sivs/${encodeURIComponent(s.id)}`,
    })),
  ];

  return {
    year: latestYear?.year ?? accraYear(new Date()),
    canClose: blockers.length === 0,
    blockers,
    closingPagesCount: activePages.length,
  };
}

/**
 * Closes the OPEN LedgerYear in one transaction: writes `YEAR_CLOSING` on every
 * ACTIVE page (including zero stock), dated 31 December of that year, then
 * marks the year CLOSED.
 */
export async function closeLedgerYear(actor: LedgerActionActor) {
  assertRecentReauth(actor.lastReauthAt);
  const signer = await requireActiveSignature(actor.actorId);

  const preview = await getYearClosePreview(actor.stationId);
  if (!preview.canClose) {
    throw HttpError.conflict(
      "Cannot close ledger year while SRVs or SIVs are pending verification/countersignature.",
      { code: ErrorCode.CONFLICT, details: { blockers: preview.blockers } },
    );
  }

  return prisma.$transaction(async (tx) => {
    const openYear = await tx.ledgerYear.findFirst({
      where: { stationId: actor.stationId, status: "OPEN" },
      orderBy: { year: "desc" },
    });
    if (!openYear) {
      throw HttpError.conflict("No OPEN ledger year found for this station.", {
        code: "LEDGER_CLOSED",
      });
    }

    const activePages = await tx.ledgerPage.findMany({
      where: { status: "ACTIVE", book: { stationId: actor.stationId } },
      include: {
        book: { select: { ledgerType: true } },
        folio: { select: { itemId: true } },
      },
      orderBy: { folioId: "asc" },
    });

    const closingDate = new Date(Date.UTC(openYear.year, 11, 31));
    const voucherLabel = `YC-${openYear.year}`;
    const purpose = `Closing Stock as @ 31/12/${openYear.year}`;

    const inputs: LedgerWriteInput[] = activePages.map((p) => ({
      stationId: actor.stationId,
      folioId: p.folioId,
      itemId: p.folio.itemId,
      entryType: "YEAR_CLOSING",
      quantityIn: 0,
      quantityOut: 0,
      voucherLabel,
      partyLabel: null,
      purpose,
      actorId: actor.actorId,
      signerNameSnapshot: signer.signerNameSnapshot,
      signatureImageId: signer.signatureImageId,
      targetLedgerType: p.book.ledgerType,
      entryDateOverride: closingDate,
    }));

    const writtenRows = await writeLedgerEntries(tx, inputs);

    const closedYear = await tx.ledgerYear.update({
      where: { id: openYear.id },
      data: {
        status: "CLOSED",
        closedAt: new Date(),
        closedById: actor.actorId,
      },
    });

    await record(
      {
        actorId: actor.actorId,
        action: "LEDGER_YEAR_CLOSED",
        module: AuditModule.LEDGER,
        recordType: "LedgerYear",
        recordId: openYear.id,
        newValues: {
          year: openYear.year,
          closingRowsWritten: writtenRows.length,
        },
        result: AuditResult.SUCCESS,
        sessionId: actor.sessionId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return {
      year: closedYear,
      closingRowsWritten: writtenRows.length,
    };
  });
}

/**
 * Opens a LedgerYear (`openedOn` must be between 1 January of `year` and today
 * in `Africa/Accra`) and writes `YEAR_OPENING` rows on every ACTIVE page.
 */
export async function openLedgerYear(
  actor: LedgerActionActor,
  input: { year: number; openedOn: string },
) {
  assertRecentReauth(actor.lastReauthAt);
  const signer = await requireActiveSignature(actor.actorId);
  const parsedOpenedOn = validateOpeningDate(input.year, input.openedOn);

  return prisma.$transaction(async (tx) => {
    const existingOpen = await tx.ledgerYear.findFirst({
      where: { stationId: actor.stationId, status: "OPEN" },
    });
    if (existingOpen) {
      throw HttpError.conflict(
        `Ledger year ${existingOpen.year} is already OPEN.`,
        { code: ErrorCode.CONFLICT },
      );
    }

    const ledgerYear = await tx.ledgerYear.upsert({
      where: {
        stationId_year: { stationId: actor.stationId, year: input.year },
      },
      update: {
        status: "OPEN",
        openedOn: parsedOpenedOn,
        openedById: actor.actorId,
        closedAt: null,
        closedById: null,
      },
      create: {
        stationId: actor.stationId,
        year: input.year,
        status: "OPEN",
        openedOn: parsedOpenedOn,
        openedById: actor.actorId,
      },
    });

    const activePages = await tx.ledgerPage.findMany({
      where: { status: "ACTIVE", book: { stationId: actor.stationId } },
      include: {
        book: { select: { ledgerType: true } },
        folio: { select: { itemId: true } },
      },
      orderBy: { folioId: "asc" },
    });

    const openingDate = new Date(Date.UTC(input.year, 0, 4));
    const voucherLabel = `YO-${input.year}`;
    const purpose = `Opening Stock as @ 4/01/${input.year}`;

    const inputs: LedgerWriteInput[] = activePages.map((p) => ({
      stationId: actor.stationId,
      folioId: p.folioId,
      itemId: p.folio.itemId,
      entryType: "YEAR_OPENING",
      quantityIn: 0,
      quantityOut: 0,
      voucherLabel,
      partyLabel: null,
      purpose,
      actorId: actor.actorId,
      signerNameSnapshot: signer.signerNameSnapshot,
      signatureImageId: signer.signatureImageId,
      targetLedgerType: p.book.ledgerType,
      entryDateOverride: openingDate,
    }));

    const writtenRows = await writeLedgerEntries(tx, inputs);

    await record(
      {
        actorId: actor.actorId,
        action: "LEDGER_YEAR_OPENED",
        module: AuditModule.LEDGER,
        recordType: "LedgerYear",
        recordId: ledgerYear.id,
        newValues: {
          year: input.year,
          openedOn: parsedOpenedOn.toISOString().slice(0, 10),
          openingRowsWritten: writtenRows.length,
        },
        result: AuditResult.SUCCESS,
        sessionId: actor.sessionId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return {
      year: ledgerYear,
      openingRowsWritten: writtenRows.length,
    };
  });
}

/**
 * Previews moving an article's active page to another ledger type's OPEN book.
 */
export async function previewArticleTransfer(
  stationId: string,
  folioId: string,
  toLedgerType: LedgerTypeCode,
) {
  const folio = await prisma.stockFolio.findFirst({
    where: { id: folioId, stationId },
    select: { id: true, itemId: true },
  });
  if (!folio)
    throw HttpError.notFound("Article folio not found at this station.");

  const targetBook = await prisma.ledgerBook.findFirst({
    where: { stationId, ledgerType: toLedgerType, status: "OPEN" },
    orderBy: { bookNumber: "desc" },
  });
  if (!targetBook) {
    throw HttpError.conflict(
      `Ask the Senior Storekeeper to create a ${toLedgerType} ledger book`,
      { code: "LEDGER_NO_OPEN_BOOK" },
    );
  }

  return prisma.$transaction(async (tx) => {
    const rows = await previewLedgerEntries(tx, [
      {
        stationId,
        folioId: folio.id,
        itemId: folio.itemId,
        entryType: "BALANCE_BROUGHT_DOWN",
        quantityIn: 0,
        quantityOut: 0,
        voucherLabel: null,
        partyLabel: null,
        purpose: `Transfer to ${targetBook.name}`,
        actorId: "",
        signerNameSnapshot: "",
        signatureImageId: null,
        targetLedgerType: toLedgerType,
      },
    ]);
    return { folioId: folio.id, toLedgerType, targetBook, preview: rows };
  });
}

/**
 * Moves an article's active page to the target ledger type's OPEN book in one
 * transaction: writes `Bal c/d to <Book> page N` on the current page, marks it
 * CARRIED, opens a new page in the target book, and writes `Bal b/d from <Book> page M`.
 */
export async function transferArticleLedgerType(
  actor: LedgerActionActor,
  folioId: string,
  input: { toLedgerType: LedgerTypeCode; reason: string },
) {
  assertRecentReauth(actor.lastReauthAt);
  const signer = await requireActiveSignature(actor.actorId);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT id FROM stock_folios WHERE id = ${folioId}::uuid FOR UPDATE`;

    const folio = await tx.stockFolio.findFirst({
      where: { id: folioId, stationId: actor.stationId },
      include: {
        item: {
          include: { unitOfMeasure: { select: { name: true, code: true } } },
        },
      },
    });
    if (!folio)
      throw HttpError.notFound("Article folio not found at this station.");

    const currentPage = await tx.ledgerPage.findFirst({
      where: { folioId: folio.id, status: "ACTIVE" },
      include: { book: true },
      orderBy: { pageNumber: "desc" },
    });
    if (!currentPage) {
      throw HttpError.conflict(
        "Article has no ACTIVE ledger page to transfer.",
      );
    }
    if (currentPage.book.ledgerType === input.toLedgerType) {
      throw HttpError.conflict(
        `Article is already in a ${input.toLedgerType} ledger book.`,
      );
    }

    const targetBook = await tx.ledgerBook.findFirst({
      where: {
        stationId: actor.stationId,
        ledgerType: input.toLedgerType,
        status: "OPEN",
      },
      orderBy: { bookNumber: "desc" },
    });
    if (!targetBook) {
      throw HttpError.conflict(
        `Ask the Senior Storekeeper to create a ${input.toLedgerType} ledger book`,
        { code: "LEDGER_NO_OPEN_BOOK" },
      );
    }

    const settingsRows = await tx.systemSetting.findMany({
      where: { key: { in: ["ledger_rows_per_page", "ledger_pages_per_book"] } },
    });
    const settingsMap = new Map(settingsRows.map((r) => [r.key, r.value]));
    const rowsPerPage = Number(settingsMap.get("ledger_rows_per_page") ?? 24);
    const pagesPerBook = Number(
      settingsMap.get("ledger_pages_per_book") ?? 200,
    );

    const maxPage = await tx.ledgerPage.aggregate({
      where: { bookId: targetBook.id },
      _max: { pageNumber: true },
    });
    const nextPageNumber = (maxPage._max.pageNumber ?? 0) + 1;
    if (nextPageNumber > pagesPerBook) {
      await tx.ledgerBook.update({
        where: { id: targetBook.id },
        data: { status: "FULL" },
      });
      throw HttpError.conflict("LEDGER_BOOK_FULL", {
        code: "LEDGER_BOOK_FULL",
      });
    }

    const latestEntry = await tx.stockLedgerEntry.findFirst({
      where: { folioId: folio.id },
      orderBy: [{ createdAt: "desc" }, { rowNumber: "desc" }, { id: "desc" }],
      select: { balanceAfter: true },
    });
    const currentBalance = latestEntry
      ? Number(latestEntry.balanceAfter)
      : Number(folio.balance ?? 0);

    const lastRow = await tx.stockLedgerEntry.findFirst({
      where: { pageId: currentPage.id },
      orderBy: { rowNumber: "desc" },
      select: { rowNumber: true },
    });
    const closeRowNumber = Math.min(rowsPerPage, (lastRow?.rowNumber ?? 0) + 1);
    const entryDate = accraCalendarDateUtc(new Date());

    await tx.stockLedgerEntry.create({
      data: {
        folioId: folio.id,
        pageId: currentPage.id,
        rowNumber: closeRowNumber,
        entryType: "BALANCE_CARRIED_DOWN",
        entryDate,
        quantityIn: new Prisma.Decimal(0),
        quantityOut: new Prisma.Decimal(0),
        balanceAfter: new Prisma.Decimal(currentBalance),
        voucherLabel: null,
        partyLabel: null,
        purpose: `Bal c/d to ${targetBook.name} page ${nextPageNumber} (${input.reason})`,
        signerNameSnapshot: signer.signerNameSnapshot,
        signatureImageId: signer.signatureImageId,
        createdById: actor.actorId,
      },
    });

    await tx.ledgerPage.update({
      where: { id: currentPage.id },
      data: { status: "CARRIED" },
    });

    const newPage = await tx.ledgerPage.create({
      data: {
        bookId: targetBook.id,
        folioId: folio.id,
        pageNumber: nextPageNumber,
        previousPageId: currentPage.id,
        articleNameSnapshot: folio.item.name,
        unitNameSnapshot:
          folio.item.unitOfMeasure?.name ??
          folio.item.unitOfMeasure?.code ??
          "",
        status: "ACTIVE",
      },
    });

    if (nextPageNumber >= pagesPerBook) {
      await tx.ledgerBook.update({
        where: { id: targetBook.id },
        data: { status: "FULL" },
      });
    }

    await tx.stockLedgerEntry.create({
      data: {
        folioId: folio.id,
        pageId: newPage.id,
        rowNumber: 1,
        entryType: "BALANCE_BROUGHT_DOWN",
        entryDate,
        quantityIn: new Prisma.Decimal(0),
        quantityOut: new Prisma.Decimal(0),
        balanceAfter: new Prisma.Decimal(currentBalance),
        voucherLabel: null,
        partyLabel: null,
        purpose: `Bal b/d from ${currentPage.book.name} page ${currentPage.pageNumber}`,
        signerNameSnapshot: signer.signerNameSnapshot,
        signatureImageId: signer.signatureImageId,
        createdById: actor.actorId,
      },
    });

    await record(
      {
        actorId: actor.actorId,
        action: "LEDGER_ARTICLE_TRANSFERRED",
        module: AuditModule.LEDGER,
        recordType: "StockFolio",
        recordId: folio.id,
        newValues: {
          fromBookId: currentPage.bookId,
          fromPageNumber: currentPage.pageNumber,
          toBookId: targetBook.id,
          toPageNumber: nextPageNumber,
          toLedgerType: input.toLedgerType,
          reason: input.reason,
        },
        result: AuditResult.SUCCESS,
        sessionId: actor.sessionId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      },
      tx,
    );

    return {
      folioId: folio.id,
      fromPageId: currentPage.id,
      toPageId: newPage.id,
      toBook: {
        id: targetBook.id,
        name: targetBook.name,
        ledgerType: targetBook.ledgerType,
      },
      toPageNumber: nextPageNumber,
      balanceCarried: currentBalance,
    };
  });
}
