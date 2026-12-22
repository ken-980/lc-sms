/**
 * @file stores.ledger-books.api.ts
 * @description API wrappers for ledger years, books, 24-row paper pages, and article transfers.
 */
import { API_V1_PREFIX, unwrapData } from "@/lib/api";
import { requestWithReauth } from "@/lib/reauth/requestWithReauth";
import type {
  ArticleTransferPreview,
  LedgerBookDetail,
  LedgerBookSummary,
  LedgerBookStatus,
  LedgerBookType,
  LedgerPageView,
  LedgerYearStatus,
} from "../types/ledger-book.types";
import type { LedgerEntryDetails } from "../types/ledger-entry-details.types";

/**
 * Fetches the station's current ledger year and lock state.
 */
export async function fetchLedgerYearStatus(
  stationId?: string,
): Promise<LedgerYearStatus> {
  return unwrapData<LedgerYearStatus>({
    url: `${API_V1_PREFIX}/stores/ledger/year`,
    method: "GET",
    params: stationId ? { stationId } : undefined,
  });
}

/**
 * Lists ledger books for the station.
 */
export async function fetchLedgerBooks(params?: {
  ledgerType?: LedgerBookType;
  status?: LedgerBookStatus;
  stationId?: string;
}): Promise<LedgerBookSummary[]> {
  const res = await unwrapData<
    LedgerBookSummary[] | { items?: LedgerBookSummary[] }
  >({
    url: `${API_V1_PREFIX}/stores/ledger/books`,
    method: "GET",
    params,
  });
  return Array.isArray(res) ? res : (res.items ?? []);
}

/**
 * Creates a new ledger book for the given type (`ledger:manage-books`).
 */
export async function createLedgerBook(
  ledgerType: LedgerBookType,
): Promise<LedgerBookSummary> {
  return unwrapData<LedgerBookSummary>({
    url: `${API_V1_PREFIX}/stores/ledger/books`,
    method: "POST",
    data: { ledgerType },
  });
}

/**
 * Fetches book contents index with optional article search and status filter.
 */
export async function fetchLedgerBookDetail(
  bookId: string,
  params?: { q?: string; status?: "ACTIVE" | "CARRIED" },
): Promise<LedgerBookDetail> {
  return unwrapData<LedgerBookDetail>({
    url: `${API_V1_PREFIX}/stores/ledger/books/${encodeURIComponent(bookId)}`,
    method: "GET",
    params,
  });
}

/**
 * Fetches a 24-row paper-faithful ledger page.
 */
export async function fetchLedgerPageView(
  bookId: string,
  pageNumber: number,
): Promise<LedgerPageView> {
  return unwrapData<LedgerPageView>({
    url: `${API_V1_PREFIX}/stores/ledger/books/${encodeURIComponent(bookId)}/pages/${pageNumber}`,
    method: "GET",
  });
}

/**
 * Previews moving an article's active page to another ledger type.
 */
export async function previewArticleTransfer(
  folioId: string,
  toLedgerType: LedgerBookType,
): Promise<ArticleTransferPreview> {
  return unwrapData<ArticleTransferPreview>({
    url: `${API_V1_PREFIX}/stores/ledger/articles/${encodeURIComponent(folioId)}/preview`,
    method: "GET",
    params: { toLedgerType },
  });
}

/**
 * Executes an article transfer with re-authentication and signature enforcement.
 */
export async function transferArticleLedger(
  folioId: string,
  payload: { toLedgerType: LedgerBookType; reason: string },
): Promise<LedgerPageView> {
  return requestWithReauth<LedgerPageView>({
    url: `${API_V1_PREFIX}/stores/ledger/articles/${encodeURIComponent(folioId)}/transfer`,
    method: "POST",
    data: payload,
  });
}

export async function fetchLedgerEntryDetails(
  entryId: string,
): Promise<LedgerEntryDetails> {
  return unwrapData<LedgerEntryDetails>({
    url: `${API_V1_PREFIX}/stores/ledger/entries/${encodeURIComponent(entryId)}/details`,
    method: "GET",
  });
}
