/**
 * @file ledger-year-end.types.ts
 * @description Types for ledger year-end preflight, closing, and new-year opening flows.
 */
import type { LedgerBookType } from "./ledger-book.types";

export interface YearCloseBlocker {
  id: string;
  kind: "PENDING_SRV_VERIFICATION" | "PENDING_SIV_COUNTERSIGNATURE";
  reference: string;
  summary: string;
  href: string;
}

export interface YearClosePreview {
  year: number;
  closingPagesCount: number;
  blockers: YearCloseBlocker[];
  canClose: boolean;
}

export interface YearOpeningPreviewLine {
  folioId: string;
  articleCode: string;
  articleName: string;
  ledgerType: LedgerBookType;
  bookTitle: string;
  pageNumber: number;
  openingBalance: number;
  unitSymbol: string;
}

export interface YearOpenPreview {
  year: number;
  openedOn: string;
  minDate: string;
  maxDate: string;
  openingLinesCount: number;
  lines: YearOpeningPreviewLine[];
}
