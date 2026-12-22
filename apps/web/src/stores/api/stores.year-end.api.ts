/**
 * @file stores.year-end.api.ts
 * @description API wrappers for GET /ledger/years/close-preview, POST /ledger/years/close, and POST /ledger/years/open.
 */
import { API_V1_PREFIX, unwrapData } from "@/lib/api";
import { requestWithReauth } from "@/lib/reauth/requestWithReauth";
import type { LedgerYearStatus } from "../types/ledger-book.types";
import type {
  YearClosePreview,
  YearOpenPreview,
} from "../types/ledger-year-end.types";

export async function fetchYearClosePreview(): Promise<YearClosePreview> {
  return unwrapData<YearClosePreview>({
    url: `${API_V1_PREFIX}/stores/ledger/years/close-preview`,
    method: "GET",
  });
}

export async function closeLedgerYear(payload: {
  year: number;
  reason?: string;
}): Promise<LedgerYearStatus> {
  return requestWithReauth<LedgerYearStatus>({
    url: `${API_V1_PREFIX}/stores/ledger/years/close`,
    method: "POST",
    data: payload,
  });
}

export async function fetchYearOpenPreview(
  openedOn: string,
): Promise<YearOpenPreview> {
  return unwrapData<YearOpenPreview>({
    url: `${API_V1_PREFIX}/stores/ledger/years/open-preview`,
    method: "GET",
    params: { openedOn },
  });
}

export async function openLedgerYear(payload: {
  year: number;
  openedOn: string;
}): Promise<LedgerYearStatus> {
  return requestWithReauth<LedgerYearStatus>({
    url: `${API_V1_PREFIX}/stores/ledger/years/open`,
    method: "POST",
    data: payload,
  });
}
