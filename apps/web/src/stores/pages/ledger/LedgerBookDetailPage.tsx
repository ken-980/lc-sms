/**
 * @file LedgerBookDetailPage.tsx
 * @description Book contents index with search, status filter, jump-to-page, and previous/next navigation.
 */
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/stores/components/dashboard/StatusPill";
import { formatTrimmedQuantity } from "@/stores/components/ledger/ledger.format";
import { fetchLedgerBookDetail } from "../../api/stores.ledger-books.api";
import type {
  LedgerBookDetail,
  LedgerPageStatus,
} from "../../types/ledger-book.types";

function normalizeBookDetail(
  raw: LedgerBookDetail | null,
): LedgerBookDetail | null {
  if (!raw) return null;
  const candidate =
    (raw as LedgerBookDetail & { book?: LedgerBookDetail }).book ?? raw;
  return {
    ...candidate,
    pages: Array.isArray(candidate.pages) ? candidate.pages : [],
  };
}

/**
 * Renders `/storekeeper/stock/books/:bookId`.
 */
export function LedgerBookDetailPage() {
  const { bookId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [book, setBook] = useState<LedgerBookDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [jumpPage, setJumpPage] = useState("");
  const statusFilter = (searchParams.get("status") ?? "") as
    | LedgerPageStatus
    | "";

  const load = useCallback(async () => {
    if (!bookId) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await fetchLedgerBookDetail(bookId, {
        q: searchParams.get("q") ?? undefined,
        status: statusFilter || undefined,
      });
      setBook(normalizeBookDetail(detail));
    } catch (err: unknown) {
      setBook(null);
      setError(
        err instanceof Error ? err.message : "Failed to load ledger book.",
      );
    } finally {
      setLoading(false);
    }
  }, [bookId, searchParams, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams(searchParams);
    if (q.trim()) next.set("q", q.trim());
    else next.delete("q");
    setSearchParams(next);
  };

  const handleStatusChange = (val: string) => {
    const next = new URLSearchParams(searchParams);
    if (val) next.set("status", val);
    else next.delete("status");
    setSearchParams(next);
  };

  const handleJumpToPage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookId) return;
    const num = Math.floor(Number(jumpPage));
    if (!Number.isFinite(num) || num < 1) return;
    navigate(
      `/storekeeper/stock/books/${encodeURIComponent(bookId)}/pages/${num}`,
    );
  };

  const pages = Array.isArray(book?.pages) ? book.pages : [];
  const firstPage = pages[0]?.pageNumber ?? null;
  const lastPage = pages.length > 0 ? pages[pages.length - 1].pageNumber : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <Link
            to="/storekeeper/stock"
            className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            Back to Ledgers
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-xl font-bold tracking-tight text-foreground">
              {book?.title ?? "Ledger Book"}
            </h1>
            {book ? (
              <StatusPill
                label={book.status}
                tone={book.status === "OPEN" ? "success" : "warning"}
              />
            ) : null}
          </div>
          {book ? (
            <p className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">
              {book.ledgerType} &bull; {book.pagesUsed} of {book.pagesTotal}{" "}
              pages allocated
            </p>
          ) : null}
        </div>

        {/* Jump to page + First/Last shortcuts */}
        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={handleJumpToPage}
            className="flex items-center gap-1.5"
          >
            <Input
              type="number"
              min="1"
              max={book?.pagesTotal ?? 200}
              placeholder="Page #"
              aria-label="Jump to page number"
              value={jumpPage}
              onChange={(e) => setJumpPage(e.target.value)}
              className="h-9 w-24 rounded-md font-mono text-xs"
            />
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="h-9 rounded-md text-xs"
            >
              Jump
            </Button>
          </form>

          {bookId && firstPage !== null ? (
            <Link
              to={`/storekeeper/stock/books/${encodeURIComponent(bookId)}/pages/${firstPage}`}
              className="inline-flex h-9 items-center rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted"
            >
              <ChevronLeft aria-hidden="true" className="mr-1 h-3.5 w-3.5" />
              Page {firstPage}
            </Link>
          ) : null}

          {bookId && lastPage !== null && lastPage !== firstPage ? (
            <Link
              to={`/storekeeper/stock/books/${encodeURIComponent(bookId)}/pages/${lastPage}`}
              className="inline-flex h-9 items-center rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted"
            >
              Page {lastPage}
              <ChevronRight aria-hidden="true" className="ml-1 h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>
      </div>

      {/* Search & Status Filter */}
      <form
        onSubmit={handleSearch}
        className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-card p-4"
      >
        <div className="relative flex-1 max-w-sm">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
          />
          <Input
            placeholder="Search article code or name..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-9 rounded-md pl-9 text-xs"
          />
        </div>

        <select
          aria-label="Filter by page status"
          value={statusFilter}
          onChange={(e) => handleStatusChange(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
        >
          <option value="">All page statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="CARRIED">Carried</option>
        </select>

        <Button
          type="submit"
          size="sm"
          className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
        >
          Filter
        </Button>
      </form>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      {/* Contents Index Table */}
      <div className="overflow-x-auto rounded-md border border-border bg-card shadow-xs">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/60 font-semibold text-foreground">
              <th scope="col" className="px-3 py-2.5">
                Page
              </th>
              <th scope="col" className="px-3 py-2.5">
                Article
              </th>
              <th scope="col" className="px-3 py-2.5">
                Unit
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                Balance
              </th>
              <th scope="col" className="px-3 py-2.5">
                Status
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                Open
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  Loading book contents...
                </td>
              </tr>
            ) : !book || pages.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  No ledger pages found in this book.
                </td>
              </tr>
            ) : (
              pages.map((row) => (
                <tr key={row.pageId} className="hover:bg-muted/40">
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold text-foreground">
                    Page {row.pageNumber}
                  </td>
                  <td className="px-3 py-2.5 text-foreground">
                    <span className="font-mono font-semibold">
                      {row.articleCode}
                    </span>{" "}
                    <span>{row.articleName}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-muted-foreground">
                    {row.unitSymbol}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-foreground">
                    {row.balance === 0
                      ? "—"
                      : formatTrimmedQuantity(row.balance, { allowZero: true })}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <StatusPill
                      label={row.status}
                      tone={row.status === "ACTIVE" ? "success" : "warning"}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    <Link
                      to={`/storekeeper/stock/books/${encodeURIComponent(book.id)}/pages/${row.pageNumber}`}
                      className="inline-flex h-8 items-center rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted"
                    >
                      Open page
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
