/**
 * @file ledger.loaders.ts
 * @description React Router loaders for Stores Ledger folios, folio details, entries, and balances.
 */
import type { LoaderFunctionArgs } from "react-router";
import {
  fetchLedgerBalances,
  fetchLedgerFolioDetail,
  fetchLedgerFolioEntries,
  fetchLedgerFolios,
} from "../api/stores.ledger.api";
import type {
  BalanceSummaryResponse,
  FolioHeader,
  FolioListResponse,
  LedgerEntriesResponse,
} from "../types/ledger.types";

/**
 * Loads the paginated folio list using URL search parameters.
 */
export async function folioListLoader({
  request,
}: LoaderFunctionArgs): Promise<FolioListResponse> {
  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? undefined;
  const categoryId = url.searchParams.get("categoryId") ?? undefined;
  const status = url.searchParams.get("status") ?? undefined;
  const sort = url.searchParams.get("sort") ?? "folio";
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number(url.searchParams.get("pageSize") ?? 25) || 25),
  );

  return fetchLedgerFolios({
    q,
    categoryId,
    status,
    sort,
    page,
    pageSize,
  });
}

/**
 * Loads a single ledger folio header by `:folioId`.
 */
export async function folioDetailLoader({
  params,
}: LoaderFunctionArgs): Promise<FolioHeader> {
  const folioId = params.folioId ?? params.id ?? "";
  return fetchLedgerFolioDetail(folioId);
}

/**
 * Loads ledger entries for a folio using URL search parameters (defaulting `from` to Jan 1 of the current year).
 */
export async function ledgerEntriesLoader({
  params,
  request,
}: LoaderFunctionArgs): Promise<LedgerEntriesResponse> {
  const folioId = params.folioId ?? params.id ?? "";
  const url = new URL(request.url);
  const currentYear = new Date().getFullYear();
  const defaultFrom = `${currentYear}-01-01`;

  const from = url.searchParams.get("from") ?? defaultFrom;
  const to = url.searchParams.get("to") ?? undefined;
  const type = url.searchParams.get("type") ?? undefined;
  const q = url.searchParams.get("q") ?? undefined;
  const cursor = url.searchParams.get("cursor") ?? undefined;
  const limit = Math.min(
    200,
    Math.max(1, Number(url.searchParams.get("limit") ?? 50) || 50),
  );

  return fetchLedgerFolioEntries(folioId, {
    from,
    to,
    type,
    q,
    cursor,
    limit,
  });
}

/**
 * Loads balance summary rows and stock totals using URL search parameters.
 */
export async function balancesLoader({
  request,
}: LoaderFunctionArgs): Promise<BalanceSummaryResponse> {
  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? undefined;
  const categoryId = url.searchParams.get("categoryId") ?? undefined;
  const status = url.searchParams.get("status") ?? undefined;
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number(url.searchParams.get("pageSize") ?? 25) || 25),
  );

  return fetchLedgerBalances({
    q,
    categoryId,
    status,
    page,
    pageSize,
  });
}
