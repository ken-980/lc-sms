/**
 * @file ledger-book.types.ts
 * @description Quantities-only types for paper-style ledger books, 24-row pages, article transfers, and year-end state.
 */

export type LedgerBookType = "IT" | "PRINTING" | "STATIONERY" | "GENERAL";
export type LedgerBookStatus = "OPEN" | "FULL" | "ARCHIVED";
export type LedgerPageStatus = "ACTIVE" | "CARRIED";
export type LedgerInkHint = "blue" | "red" | "neutral";

export type LedgerEntryType =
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

export interface LedgerYearStatus {
  stationId?: string;
  year: number;
  status: "OPEN" | "CLOSED" | "NONE";
  openedOn: string | null;
  closedOn: string | null;
  movementsLocked: boolean;
}

export interface LedgerBookSummary {
  id: string;
  title: string;
  bookNumber: number;
  ledgerType: LedgerBookType;
  status: LedgerBookStatus;
  pagesUsed: number;
  pagesTotal: number;
  openedAt?: string;
}

export interface LedgerBookPageIndexRow {
  pageId: string;
  folioId: string;
  pageNumber: number;
  articleCode: string;
  articleName: string;
  unitSymbol: string;
  balance: number;
  status: LedgerPageStatus;
}

export interface LedgerBookDetail {
  id: string;
  title: string;
  ledgerType: LedgerBookType;
  status: LedgerBookStatus;
  pagesUsed: number;
  pagesTotal: number;
  pages: LedgerBookPageIndexRow[];
  totalPagesIndex: number;
}

export interface LedgerRowSignature {
  name: string;
  initials: string;
  imageUrl?: string | null;
}

export interface LedgerPageRow {
  id: string;
  rowNumber: number;
  date: string;
  voucherLabel: string | null;
  partyLabel: string | null;
  purpose: string | null;
  quantity: number;
  balance: number;
  type: LedgerEntryType;
  inkColorHint: LedgerInkHint;
  linkedBookId?: string | null;
  linkedPageNumber?: number | null;
  linkedBookTitle?: string | null;
  signature?: LedgerRowSignature | null;
}

export interface LedgerPageView {
  bookId: string;
  bookTitle: string;
  ledgerType: LedgerBookType;
  pageId: string;
  folioId: string;
  pageNumber: number;
  pageStatus: LedgerPageStatus;
  articleCode: string;
  articleName: string;
  unitOfQuantity: string;
  rows: LedgerPageRow[];
  blankRowsCount: number;
  previousPage: { bookId: string; pageNumber: number } | null;
  nextPage: { bookId: string; pageNumber: number } | null;
}

export interface ArticleTransferPreview {
  folioId: string;
  articleName: string;
  fromLedgerType: LedgerBookType;
  fromBookTitle: string;
  fromPageNumber: number;
  toLedgerType: LedgerBookType;
  toBookTitle: string | null;
  targetPageNumber: number | null;
  balanceCarried: number;
  carriedDownLabel: string;
  broughtDownLabel: string;
  canTransfer: boolean;
  blockingReason?: string | null;
}
