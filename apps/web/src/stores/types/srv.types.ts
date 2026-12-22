/**
 * @file srv.types.ts
 * @description Types for Stores Receipt Vouchers (SRV), wizard drafts, lines, documents, and signatures.
 */
import type { LedgerBookType } from "./ledger-book.types";
import type {
  IntakePhotoItem,
  IntakePhotoKind,
  LedgerActorSignature,
} from "./ledger-entry-details.types";

import { z } from "zod";

import type { StoredDocument } from "./stock.types";

export type SrvSource =
  | "CONTRACT_DELIVERY"
  | "RETURN"
  | "TRANSFER_IN"
  | "DONATION"
  | "OPENING_BALANCE"
  | "OTHER";

export type SrvStatus =
  | "DRAFT"
  | "PENDING_VERIFICATION"
  | "RETURNED"
  | "POSTED"
  | "CANCELLED"
  | string;

export interface SrvAccountingCodes {
  creditGroup?: string;
  creditHead?: string;
  creditItem?: string;
}

export interface SrvLineInput {
  itemId: string;
  receiptUnitId?: string;
  itemCode?: string;
  itemName?: string;
  baseUnitSymbol?: string;
  receiptUnitSymbol?: string;
  folioId?: string | null;
  folioNumber?: string | null;
  folioMissing?: boolean;
  unitId?: string;
  unitSymbol?: string;
  toBaseFactor?: number;
  conversionFactor?: number;
  receivedQty: number;
  acceptedQty: number;
  rejectedQty?: number;
  rejectionReason?: string | null;
  unitPrice?: number;
  batchNumber?: string | null;
  expiryDate?: string | null;
  accounting?: SrvAccountingCodes;
  creditGroup?: string | null;
  creditHead?: string | null;
  creditItem?: string | null;
  targetLedgerType?: LedgerBookType | null;
}

export interface SrvLine extends SrvLineInput {
  id?: string;
  convertedBaseQty?: number;
  lineTotal?: number;
  convertedQty?: number;
  hasActiveLedgerPage?: boolean;
  existingLedgerType?: LedgerBookType | null;
}

export interface SrvInvoiceDetails {
  invoiceNumber: string;
  invoiceDate: string;
  supplierTin: string;
  taxExclusiveTotal: number;
  vatAmount: number;
  invoiceTotal: number;
}

export interface SrvHeaderDetails {
  contractId?: string;
  contractNumber?: string;
  receiptDate: string;
  receivedFrom: string;
  onAccountOf: string;
  deliveryNoteNumber: string;
  returnVoucherNumber?: string;
}

export interface SrvSignatureInfo {
  role: "RECORDER" | "VERIFIER";
  name: string;
  rank?: string | null;
  signedAt?: string | null;
  signatureImageUrl?: string | null;
}

export interface SrvHistoryEvent {
  id: string;
  action: string;
  actorName?: string;
  actorRank?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface SrvWarning {
  code: string;
  message: string;
  severity?: "warning" | "error";
}

export interface SrvSummary {
  id: string;
  srvNumber: string;
  source: SrvSource;
  status: SrvStatus;
  receiptDate: string;
  supplierName?: string | null;
  invoiceNumber?: string | null;
  totalValue?: number;
  createdById?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface SrvDetail extends SrvSummary {
  contractId?: string | null;
  contractNumber?: string | null;
  receivedFrom: string;
  onAccountOf: string;
  deliveryNoteNumber?: string | null;
  returnVoucherNumber?: string | null;
  invoice?: SrvInvoiceDetails | null;
  lines: SrvLine[];
  documents: StoredDocument[];
  warnings?: SrvWarning[];
  estimatedCostTotal?: number;
  returnNote?: string | null;
  cancelReason?: string | null;
  history: SrvHistoryEvent[];
  signatures: SrvSignatureInfo[];
  supplierPhone?: string | null;
  supplierEmail?: string | null;
  supplierTin?: string | null;
  receiptVoucherNumber?: string | null;
  returnVoucherRef?: string | null;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  remarks?: string | null;
  latestReturnNote?: string | null;
  photos?: IntakePhotoItem[];
  recorderSignature?: LedgerActorSignature | null;
  verifierSignature?: LedgerActorSignature | null;
}

export interface SrvListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface SrvLineDetail extends SrvLineInput {
  id: string;
  itemCode: string;
  itemName: string;
  receiptUnitSymbol: string;
  baseUnitSymbol: string;
  conversionFactor: number;
  convertedQty: number;
  hasActiveLedgerPage: boolean;
  existingLedgerType?: LedgerBookType | null;
}

export interface SrvHeaderPayload {
  source: SrvSource;
  receivedFrom: string;
  supplierPhone?: string | null;
  supplierEmail?: string | null;
  supplierTin?: string | null;
  receiptVoucherNumber?: string | null;
  deliveryNoteNumber?: string | null;
  onAccountOf?: string | null;
  returnVoucherRef?: string | null;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  remarks?: string | null;
}

export interface LedgerPostPreviewLine {
  itemId: string;
  itemCode: string;
  itemName: string;
  unitSymbol: string;
  bookTitle: string;
  ledgerType: LedgerBookType;
  pageNumber: number;
  startRow: number;
  endRow: number;
  quantityDelta: number;
  resultingBalance: number;
  firstPageForArticle: boolean;
  newPageWillBeOpened: boolean;
  carryFromPageNumber?: number | null;
  carryToPageNumber?: number | null;
}

export interface LedgerPostPreview {
  voucherNumber: string;
  ledgerClosed: boolean;
  closedMessage?: string | null;
  lines: LedgerPostPreviewLine[];
}

export type { IntakePhotoItem, IntakePhotoKind };

export const ENTRY_SOURCES = [
  "CONTRACT_DELIVERY",
  "RETURN",
  "TRANSFER_IN",
  "DONATION",
  "OTHER",
  "OPENING_BALANCE",
] as const satisfies readonly SrvSource[];

const nullableTrimmedString = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((v) => {
    if (typeof v !== "string") return undefined;
    const trimmed = v.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  });

export const createSrvPayloadSchema = z.object({
  entrySource: z.enum(ENTRY_SOURCES),
  receiptDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "receiptDate must be YYYY-MM-DD"),
  receiptVoucherNumber: nullableTrimmedString,
  deliveryNoteNumber: nullableTrimmedString,
  onAccountOf: nullableTrimmedString,
  receivedFrom: nullableTrimmedString,
  supplierPhone: nullableTrimmedString,
  supplierEmail: nullableTrimmedString,
  supplierTin: nullableTrimmedString,
  returnVoucherRef: nullableTrimmedString,
  invoiceNumber: nullableTrimmedString,
  invoiceDate: nullableTrimmedString,
  remarks: nullableTrimmedString,
  lines: z.array(z.custom<SrvLineInput>()).optional(),
});

export type CreateSrvPayload = z.infer<typeof createSrvPayloadSchema>;

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function buildCreateSrvPayload(input: {
  entrySource?: SrvSource;
  source?: SrvSource;
  receiptDate?: string;
  receiptVoucherNumber?: string | null;
  deliveryNoteNumber?: string | null;
  onAccountOf?: string | null;
  receivedFrom?: string | null;
  supplierPhone?: string | null;
  supplierEmail?: string | null;
  supplierTin?: string | null;
  returnVoucherRef?: string | null;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  remarks?: string | null;
  lines?: SrvLineInput[];
}): CreateSrvPayload {
  const parsed = createSrvPayloadSchema.parse({
    entrySource: input.entrySource ?? input.source ?? "CONTRACT_DELIVERY",
    receiptDate: input.receiptDate?.trim() || getTodayIsoDate(),
    receiptVoucherNumber: input.receiptVoucherNumber,
    deliveryNoteNumber: input.deliveryNoteNumber,
    onAccountOf: input.onAccountOf,
    receivedFrom: input.receivedFrom,
    supplierPhone: input.supplierPhone,
    supplierEmail: input.supplierEmail,
    supplierTin: input.supplierTin,
    returnVoucherRef: input.returnVoucherRef,
    invoiceNumber: input.invoiceNumber,
    invoiceDate: input.invoiceDate,
    remarks: input.remarks,
    lines: input.lines,
  });

  // Omit undefined keys so POST /api/v1/stores/srvs never sends null/empty duplicates.
  return Object.fromEntries(
    Object.entries(parsed).filter(([, value]) => value !== undefined),
  ) as CreateSrvPayload;
}
