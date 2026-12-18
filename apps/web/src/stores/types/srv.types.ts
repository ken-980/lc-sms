/**
 * @file srv.types.ts
 * @description Types for Stores Receipt Vouchers (SRV), wizard drafts, lines, documents, and signatures.
 */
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
  itemCode?: string;
  itemName?: string;
  baseUnitSymbol?: string;
  folioId?: string | null;
  folioNumber?: string | null;
  folioMissing?: boolean;
  unitId?: string;
  unitSymbol?: string;
  toBaseFactor: number;
  receivedQty: number;
  acceptedQty: number;
  rejectedQty?: number;
  rejectionReason?: string;
  unitPrice: number;
  batchNumber?: string;
  expiryDate?: string;
  accounting?: SrvAccountingCodes;
}

export interface SrvLine extends SrvLineInput {
  id?: string;
  convertedBaseQty: number;
  lineTotal: number;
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
}

export interface SrvListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
