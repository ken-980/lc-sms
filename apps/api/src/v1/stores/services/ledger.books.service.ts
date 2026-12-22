/**
 * @file Query and creation service for LedgerBooks, LedgerPages, article lookups,
 * and paper-faithful StockLedgerEntry details.
 */
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { record } from "../../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import type {
  BookContentsQuery,
  CreateLedgerBookBody,
  ListLedgerBooksQuery,
  SearchLedgerArticlesQuery,
} from "../schemas/ledger.books.schema";

const DEFAULT_ROWS_PER_PAGE = 24;
const DEFAULT_PAGES_PER_BOOK = 200;

export interface LedgerReaderContext {
  userId: string;
  stationId: string | null;
  roles: string[];
}

function canReadAllStations(roles: string[]): boolean {
  return (
    roles.includes("SUPER_ADMIN") ||
    roles.includes("SYSTEM_ADMIN") ||
    roles.includes("ACCOUNTS_OFFICER") ||
    roles.includes("INTERNAL_AUDITOR")
  );
}

function assertLedgerReadAccess(ctx: LedgerReaderContext): void {
  const isDepartmentOnly =
    ctx.roles.length > 0 && ctx.roles.every((r) => r.startsWith("DEPARTMENT_"));
  if (isDepartmentOnly) {
    throw HttpError.forbidden(
      "Department roles are not permitted to access Stores Ledger views.",
      ErrorCode.FORBIDDEN,
    );
  }
  if (!canReadAllStations(ctx.roles) && !ctx.stationId) {
    throw HttpError.forbidden(
      "No station assigned to the authenticated user.",
      ErrorCode.FORBIDDEN,
    );
  }
}

function inkHintForEntryType(entryType: string): "blue" | "red" | "neutral" {
  if (entryType === "ISSUE") return "blue";
  if (entryType === "ADJUSTMENT") return "red";
  return "neutral";
}

function signatureImageUrl(signatureImageId: string | null): string | null {
  if (!signatureImageId) return null;
  return `/api/v1/stores/signatures/${signatureImageId}/file`;
}

function documentFileUrl(documentId: string): string {
  return `/api/v1/stores/documents/${documentId}/file`;
}

function pageUrl(bookId: string, pageNumber: number): string {
  return `/api/v1/stores/ledger/books/${bookId}/pages/${pageNumber}`;
}

async function getBookLayoutSettings() {
  const rows = await prisma.systemSetting.findMany({
    where: {
      key: { in: ["ledger_rows_per_page", "ledger_pages_per_book"] },
    },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    rowsPerPage: Number(
      map.get("ledger_rows_per_page") ?? DEFAULT_ROWS_PER_PAGE,
    ),
    pagesPerBook: Number(
      map.get("ledger_pages_per_book") ?? DEFAULT_PAGES_PER_BOOK,
    ),
  };
}

/**
 * Creates a new OPEN LedgerBook for the station and ledger type.
 * Rejects with 409 if an OPEN book of that type already exists at the station.
 */
export async function createLedgerBook(
  actorId: string,
  stationId: string,
  input: CreateLedgerBookBody,
) {
  const layout = await getBookLayoutSettings();

  return prisma.$transaction(async (tx) => {
    const existingOpen = await tx.ledgerBook.findFirst({
      where: {
        stationId,
        ledgerType: input.ledgerType,
        status: "OPEN",
      },
      select: { id: true, name: true },
    });

    if (existingOpen) {
      throw HttpError.conflict(
        `An OPEN ${input.ledgerType} ledger book (${existingOpen.name}) already exists at this station.`,
        { code: ErrorCode.CONFLICT },
      );
    }

    const agg = await tx.ledgerBook.aggregate({
      where: { stationId, ledgerType: input.ledgerType },
      _max: { bookNumber: true },
    });
    const nextNumber = (agg._max.bookNumber ?? 0) + 1;
    const label =
      input.ledgerType.charAt(0) + input.ledgerType.slice(1).toLowerCase();
    const name = `${label} Book ${nextNumber}`;

    const book = await tx.ledgerBook.create({
      data: {
        stationId,
        ledgerType: input.ledgerType,
        bookNumber: nextNumber,
        name,
        status: "OPEN",
        totalPages: layout.pagesPerBook,
        rowsPerPage: layout.rowsPerPage,
        createdById: actorId,
      },
    });

    await record(
      {
        actorId,
        action: "LEDGER_BOOK_CREATED",
        module: AuditModule.LEDGER,
        recordType: "LedgerBook",
        recordId: book.id,
        newValues: {
          stationId,
          ledgerType: input.ledgerType,
          name,
          pagesPerBook: layout.pagesPerBook,
          rowsPerPage: layout.rowsPerPage,
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return {
      ...book,
      pagesUsed: 0,
      pagesTotal: book.totalPages,
    };
  });
}

/**
 * Lists ledger books with pages-used vs total counts.
 */
export async function listLedgerBooks(
  ctx: LedgerReaderContext,
  query: ListLedgerBooksQuery,
) {
  assertLedgerReadAccess(ctx);
  const layout = await getBookLayoutSettings();

  const where: Prisma.LedgerBookWhereInput = {
    ...(ctx.stationId
      ? { stationId: ctx.stationId }
      : canReadAllStations(ctx.roles)
        ? {}
        : { stationId: ctx.stationId! }),
    ...(query.ledgerType ? { ledgerType: query.ledgerType } : {}),
    ...(query.status ? { status: query.status } : {}),
  };

  const [books, total] = await Promise.all([
    prisma.ledgerBook.findMany({
      where,
      orderBy: [{ ledgerType: "asc" }, { bookNumber: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        _count: { select: { pages: true } },
      },
    }),
    prisma.ledgerBook.count({ where }),
  ]);

  const rows = books.map((b) => ({
    id: b.id,
    stationId: b.stationId,
    ledgerType: b.ledgerType,
    bookNumber: b.bookNumber,
    title: b.name,
    name: b.name,
    status: b.status,
    pagesUsed: b._count.pages,
    pagesTotal: layout.pagesPerBook,
    createdAt: b.createdAt.toISOString(),
  }));

  return {
    data: rows,
    meta: { page: query.page, pageSize: query.pageSize, total },
  };
}

/**
 * Returns the contents list (index of pages) for a ledger book with optional search.
 */
export async function getLedgerBookContents(
  ctx: LedgerReaderContext,
  bookId: string,
  query: BookContentsQuery,
) {
  assertLedgerReadAccess(ctx);

  const book = await prisma.ledgerBook.findFirst({
    where: {
      id: bookId,
      ...(canReadAllStations(ctx.roles) ? {} : { stationId: ctx.stationId! }),
    },
    include: {
      pages: {
        where: {
          ...(query.status ? { status: query.status } : {}),
          ...(query.q
            ? {
                OR: [
                  {
                    articleNameSnapshot: {
                      contains: query.q,
                      mode: "insensitive",
                    },
                  },
                  {
                    unitNameSnapshot: {
                      contains: query.q,
                      mode: "insensitive",
                    },
                  },
                  {
                    folio: {
                      folioNumber: { contains: query.q, mode: "insensitive" },
                    },
                  },
                ],
              }
            : {}),
        },
        orderBy: { pageNumber: "asc" },
        include: {
          folio: { select: { id: true, folioNumber: true } },
          previousPage: {
            select: { id: true, bookId: true, pageNumber: true },
          },
          nextPage: {
            select: { id: true, bookId: true, pageNumber: true },
          },
          entries: {
            orderBy: { rowNumber: "desc" },
            take: 1,
            select: { balanceAfter: true },
          },
        },
      },
    },
  });

  if (!book) {
    throw HttpError.notFound("Ledger book not found.");
  }

  return {
    book: {
      id: book.id,
      stationId: book.stationId,
      ledgerType: book.ledgerType,
      bookNumber: book.bookNumber,
      name: book.name,
      status: book.status,
    },
    contents: book.pages.map((p) => {
      const prev = p.previousPage
        ? {
            bookId: p.previousPage.bookId,
            pageNumber: p.previousPage.pageNumber,
            url: pageUrl(p.previousPage.bookId, p.previousPage.pageNumber),
          }
        : null;
      const nextPage = p.nextPage;
      const next = nextPage
        ? {
            bookId: nextPage.bookId,
            pageNumber: nextPage.pageNumber,
            url: pageUrl(nextPage.bookId, nextPage.pageNumber),
          }
        : null;

      return {
        pageId: p.id,
        pageNumber: p.pageNumber,
        folioId: p.folioId,
        folioNumber: p.folio?.folioNumber ?? null,
        article: p.articleNameSnapshot,
        unit: p.unitNameSnapshot,
        balance: p.entries[0] ? Number(p.entries[0].balanceAfter) : 0,
        status: p.status,
        previousPage: prev,
        nextPage: next,
      };
    }),
  };
}

/**
 * Returns the paper-faithful view of one page (rows 1..24, blank row count,
 * signature image URLs, and previous/next page links).
 */
export async function getLedgerBookPageView(
  ctx: LedgerReaderContext,
  bookId: string,
  pageNumber: number,
) {
  assertLedgerReadAccess(ctx);
  const layout = await getBookLayoutSettings();

  const page = await prisma.ledgerPage.findFirst({
    where: {
      bookId,
      pageNumber,
      book: canReadAllStations(ctx.roles)
        ? undefined
        : { stationId: ctx.stationId! },
    },
    include: {
      book: {
        select: {
          id: true,
          stationId: true,
          ledgerType: true,
          name: true,
          status: true,
        },
      },
      previousPage: { select: { id: true, bookId: true, pageNumber: true } },
      nextPage: {
        select: { id: true, bookId: true, pageNumber: true },
      },
      entries: {
        orderBy: { rowNumber: "asc" },
        select: {
          id: true,
          rowNumber: true,
          entryDate: true,
          entryType: true,
          voucherLabel: true,
          partyLabel: true,
          purpose: true,
          quantityIn: true,
          quantityOut: true,
          balanceAfter: true,
          signerNameSnapshot: true,
          signatureImageId: true,
        },
      },
    },
  });

  if (!page) {
    throw HttpError.notFound("Ledger page not found.");
  }

  const rows = page.entries.map((e) => {
    const qtyIn = Number(e.quantityIn);
    const qtyOut = Number(e.quantityOut);
    const quantity = qtyIn > 0 ? qtyIn : qtyOut > 0 ? -qtyOut : 0;

    return {
      entryId: e.id,
      rowNumber: e.rowNumber,
      date: e.entryDate.toISOString().slice(0, 10),
      voucherLabel: e.voucherLabel,
      partyLabel: e.partyLabel,
      purpose: e.purpose,
      quantity,
      quantityIn: qtyIn,
      quantityOut: qtyOut,
      balance: Number(e.balanceAfter),
      type: e.entryType,
      inkColorHint: inkHintForEntryType(e.entryType),
      signature: {
        name: e.signerNameSnapshot,
        imageUrl: signatureImageUrl(e.signatureImageId),
      },
    };
  });

  const usedRowsCount = rows.length;
  const blankRowsCount = Math.max(0, layout.rowsPerPage - usedRowsCount);
  const nextPage = page.nextPage;

  return {
    header: {
      bookId: page.book.id,
      bookName: page.book.name,
      ledgerType: page.book.ledgerType,
      pageNumber: page.pageNumber,
      article: page.articleNameSnapshot,
      unit: page.unitNameSnapshot,
      status: page.status,
    },
    rows,
    blankRowsCount,
    previousPage: page.previousPage
      ? {
          bookId: page.previousPage.bookId,
          pageNumber: page.previousPage.pageNumber,
          url: pageUrl(page.previousPage.bookId, page.previousPage.pageNumber),
        }
      : null,
    nextPage: nextPage
      ? {
          bookId: nextPage.bookId,
          pageNumber: nextPage.pageNumber,
          url: pageUrl(nextPage.bookId, nextPage.pageNumber),
        }
      : null,
  };
}

/**
 * Finds each article's current (latest) page and all its pages across ledger books.
 */
export async function searchLedgerArticles(
  ctx: LedgerReaderContext,
  query: SearchLedgerArticlesQuery,
) {
  assertLedgerReadAccess(ctx);
  const term = query.search?.trim();

  const folios = await prisma.stockFolio.findMany({
    where: {
      ...(canReadAllStations(ctx.roles) ? {} : { stationId: ctx.stationId! }),
      ...(term
        ? {
            OR: [
              { item: { code: { contains: term, mode: "insensitive" } } },
              { item: { name: { contains: term, mode: "insensitive" } } },
              { folioNumber: { contains: term, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      item: {
        select: {
          id: true,
          code: true,
          name: true,
          unitOfMeasure: { select: { code: true, name: true } },
        },
      },
      pages: {
        orderBy: [{ createdAt: "asc" }, { pageNumber: "asc" }],
        include: {
          book: {
            select: { id: true, name: true, ledgerType: true, status: true },
          },
        },
      },
    },
    orderBy: { item: { name: "asc" } },
    take: 50,
  });

  return folios.map((f) => {
    const pages = f.pages.map((p) => ({
      pageId: p.id,
      bookId: p.book.id,
      bookName: p.book.name,
      ledgerType: p.book.ledgerType,
      pageNumber: p.pageNumber,
      status: p.status,
      url: pageUrl(p.book.id, p.pageNumber),
    }));
    const currentPage =
      pages.find((p) => p.status === "ACTIVE") ??
      pages[pages.length - 1] ??
      null;

    return {
      folioId: f.id,
      folioNumber: f.folioNumber,
      itemId: f.item.id,
      itemCode: f.item.code,
      itemName: f.item.name,
      unit: f.item.unitOfMeasure?.name ?? f.item.unitOfMeasure?.code ?? null,
      balance: Number(f.balance),
      currentPage,
      pages,
    };
  });
}

/**
 * Returns rich, quantities-only details for a single `StockLedgerEntry`
 * (ISSUE -> SIV + Requisition + signatures; intake -> SRV + events + grouped photos;
 * marker -> who/when + prev/next page links + ledger year).
 */
export async function getLedgerEntryDetails(
  ctx: LedgerReaderContext,
  entryId: string,
) {
  assertLedgerReadAccess(ctx);

  const entry = await prisma.stockLedgerEntry.findUnique({
    where: { id: entryId },
    include: {
      folio: {
        select: {
          id: true,
          stationId: true,
          folioNumber: true,
          item: { select: { id: true, code: true, name: true } },
        },
      },
      page: {
        include: {
          book: { select: { id: true, name: true, ledgerType: true } },
          previousPage: {
            select: { id: true, bookId: true, pageNumber: true },
          },
          nextPage: {
            select: { id: true, bookId: true, pageNumber: true },
          },
        },
      },
      createdBy: { select: { id: true, fullName: true } },
      siv: {
        include: {
          items: {
            include: {
              item: { select: { id: true, code: true, name: true } },
            },
          },
          issuedBy: { select: { id: true, fullName: true } },
          countersignedBy: { select: { id: true, fullName: true } },
          signatures: {
            orderBy: { signedAt: "asc" },
          },
          collectedBy: { select: { id: true, fullName: true } },
          requisition: {
            include: {
              department: { select: { id: true, name: true, shortName: true } },
              requestedBy: { select: { id: true, fullName: true } },
              items: {
                include: {
                  item: { select: { id: true, code: true, name: true } },
                },
              },
              events: { orderBy: { createdAt: "asc" } },
              signatures: { orderBy: { signedAt: "asc" } },
            },
          },
        },
      },
      srv: {
        include: {
          items: {
            orderBy: { lineNumber: "asc" },
            include: {
              item: { select: { id: true, code: true, name: true } },
              folio: { select: { id: true, folioNumber: true } },
              receiptUnit: { select: { id: true, code: true, name: true } },
            },
          },
          events: {
            orderBy: { createdAt: "asc" },
            include: { actor: { select: { id: true, fullName: true } } },
          },
          signatures: { orderBy: { signedAt: "asc" } },
          documents: {
            where: { removedAt: null },
            orderBy: [{ kind: "asc" }, { pageNumber: "asc" }],
          },
          recordedBy: { select: { id: true, fullName: true } },
          verifiedBy: { select: { id: true, fullName: true } },
        },
      },
    },
  });

  if (!entry) {
    throw HttpError.notFound("Ledger entry not found.");
  }

  if (
    !canReadAllStations(ctx.roles) &&
    entry.folio.stationId !== ctx.stationId
  ) {
    throw HttpError.forbidden("Access denied for this ledger entry.");
  }

  const entryYear = entry.entryDate.getUTCFullYear();
  const ledgerYear = await prisma.ledgerYear.findFirst({
    where: { stationId: entry.folio.stationId, year: entryYear },
    select: {
      id: true,
      year: true,
      status: true,
      openedOn: true,
      closedAt: true,
    },
  });
  const ledgerYearResponse = ledgerYear
    ? {
        id: ledgerYear.id,
        year: ledgerYear.year,
        status: ledgerYear.status,
        openedOn: ledgerYear.openedOn,
        closedOn: ledgerYear.closedAt,
      }
    : null;

  const baseEntry = {
    id: entry.id,
    rowNumber: entry.rowNumber,
    entryDate: entry.entryDate.toISOString().slice(0, 10),
    entryType: entry.entryType,
    voucherLabel: entry.voucherLabel,
    partyLabel: entry.partyLabel,
    purpose: entry.purpose,
    quantityIn: Number(entry.quantityIn),
    quantityOut: Number(entry.quantityOut),
    balanceAfter: Number(entry.balanceAfter),
    signer: {
      name: entry.signerNameSnapshot,
      imageUrl: signatureImageUrl(entry.signatureImageId),
    },
    createdBy: entry.createdBy,
    createdAt: entry.createdAt.toISOString(),
    ledgerYear: ledgerYearResponse,
  };

  if (entry.entryType === "ISSUE" && entry.siv) {
    const siv = entry.siv;
    return {
      kind: "ISSUE",
      entry: baseEntry,
      siv: {
        id: siv.id,
        sivNumber: siv.sivNumber,
        status: siv.status,
        issuedAt: siv.issuedAt?.toISOString() ?? null,
        countersignedAt: siv.countersignedAt?.toISOString() ?? null,
        issuedBy: siv.issuedBy,
        countersignedBy: siv.countersignedBy,
        lines: siv.items.map((i) => ({
          id: i.id,
          item: i.item,
          quantityRequested: Number(i.quantityRequested),
          quantityIssued: Number(i.quantityIssued),
          lineOutcome: i.lineOutcome,
          shortfallReason: i.shortfallReason,
          notes: i.notes ?? null,
        })),
        signatures: siv.signatures.map((s) => ({
          id: s.id,
          capacity: s.capacity,
          signerName: s.signerNameSnapshot,
          signedAt: s.signedAt.toISOString(),
          voidedAt: s.voidedAt?.toISOString() ?? null,
          imageUrl: signatureImageUrl(s.signatureImageId),
        })),
        collectionConfirmation:
          siv.collectedAt || siv.problemReportedAt
            ? {
                collectedBy: siv.collectedBy,
                collectedAt: siv.collectedAt?.toISOString() ?? null,
                collectedOnBehalf: siv.collectedOnBehalf,
                collectionNote: siv.collectionNote,
                problemReportedAt:
                  siv.problemReportedAt?.toISOString() ?? null,
                problemNote: siv.problemNote,
              }
            : null,
      },
      requisition: siv.requisition
        ? {
            id: siv.requisition.id,
            requisitionNumber: siv.requisition.requisitionNumber,
            department: siv.requisition.department,
            requestedBy: siv.requisition.requestedBy,
            purpose: siv.requisition.purpose,
            requiredDate: siv.requisition.requiredDate?.toISOString() ?? null,
            lines: siv.requisition.items,
            history: siv.requisition.events,
            signatures: siv.requisition.signatures.map((s) => ({
              id: s.id,
              capacity: s.capacity,
              signerName: s.signerNameSnapshot,
              signedAt: s.signedAt.toISOString(),
              voidedAt: s.voidedAt?.toISOString() ?? null,
              imageUrl: signatureImageUrl(s.signatureImageId),
            })),
          }
        : null,
    };
  }

  if (entry.srv) {
    const srv = entry.srv;
    const photosByKind: Record<
      string,
      Array<{
        id: string;
        pageNumber: number;
        description: string | null;
        url: string;
      }>
    > = {};

    for (const doc of srv.documents) {
      photosByKind[doc.kind] ??= [];
      photosByKind[doc.kind].push({
        id: doc.id,
        pageNumber: doc.pageNumber,
        description: doc.description,
        url: documentFileUrl(doc.id),
      });
    }

    return {
      kind: "INTAKE",
      entry: baseEntry,
      srv: {
        id: srv.id,
        srvNumber: srv.srvNumber,
        entrySource: srv.entrySource,
        status: srv.status,
        receiptDate: srv.receiptDate.toISOString().slice(0, 10),
        receivedFrom: srv.receivedFrom,
        supplierPhone: srv.supplierPhone ?? null,
        supplierEmail: srv.supplierEmail ?? null,
        supplierTin: srv.supplierTin,
        receiptVoucherNumber: srv.receiptVoucherNumber ?? null,
        deliveryNoteNumber: srv.deliveryNoteNumber,
        onAccountOf: srv.onAccountOf,
        returnVoucherRef: srv.returnVoucherRef,
        invoiceNumber: srv.invoiceNumber,
        invoiceDate: srv.invoiceDate?.toISOString().slice(0, 10) ?? null,
        remarks: srv.remarks,
        recordedBy: srv.recordedBy,
        verifiedBy: srv.verifiedBy,
        verifiedAt: srv.verifiedAt?.toISOString() ?? null,
        postedAt: srv.postedAt?.toISOString() ?? null,
        lines: srv.items.map((l) => ({
          lineNumber: l.lineNumber,
          item: l.item,
          folio: l.folio,
          receiptUnit: l.receiptUnit,
          targetLedgerType: l.targetLedgerType ?? null,
          quantityReceived: Number(l.quantityReceived),
          quantityAccepted: Number(l.quantityAccepted),
          quantityRejected: Number(l.quantityRejected),
          rejectionReason: l.rejectionReason,
          baseQuantityAccepted: Number(l.baseQuantityAccepted),
          batchNumber: l.batchNumber,
          expiryDate: l.expiryDate?.toISOString().slice(0, 10) ?? null,
          creditToGroup: l.creditToGroup,
          creditToHead: l.creditToHead,
          creditToItem: l.creditToItem,
          notes: l.notes,
        })),
        events: srv.events,
        signatures: srv.signatures.map((s) => ({
          id: s.id,
          capacity: s.capacity,
          signerName: s.signerNameSnapshot,
          signedAt: s.signedAt.toISOString(),
          voidedAt: s.voidedAt?.toISOString() ?? null,
          imageUrl: signatureImageUrl(s.signatureImageId),
        })),
        photosByKind,
      },
    };
  }

  const prev = entry.page?.previousPage
    ? {
        bookId: entry.page.previousPage.bookId,
        pageNumber: entry.page.previousPage.pageNumber,
        url: pageUrl(
          entry.page.previousPage.bookId,
          entry.page.previousPage.pageNumber,
        ),
      }
    : null;
  const nextPage = entry.page?.nextPage;
  const next = nextPage
    ? {
        bookId: nextPage.bookId,
        pageNumber: nextPage.pageNumber,
        url: pageUrl(nextPage.bookId, nextPage.pageNumber),
      }
    : null;

  return {
    kind: "MARKER",
    entry: baseEntry,
    actor: entry.createdBy,
    when: entry.createdAt.toISOString(),
    previousPage: prev,
    nextPage: next,
    ledgerYear,
  };
}
