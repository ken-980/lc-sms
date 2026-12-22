/**
 * @file LedgerPageViewPage.tsx
 * @description Paper-faithful 24-row Allocated Store Ledger page with ink tokens, carry links, mobile cards, print layout, and article transfer dialog.
 */
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Printer,
} from "lucide-react";
import {
  Link,
  useNavigate,
  useParams,
  useRouteLoaderData,
  useSearchParams,
} from "react-router";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatTrimmedQuantity } from "@/stores/components/ledger/ledger.format";
import {
  fetchLedgerPageView,
  previewArticleTransfer,
  transferArticleLedger,
} from "../../api/stores.ledger-books.api";
import type { StoresSessionLoaderData } from "../../types/auth.types.stores";
import type {
  ArticleTransferPreview,
  LedgerBookType,
  LedgerEntryType,
  LedgerPageRow,
  LedgerPageView,
} from "../../types/ledger-book.types";

const ENTRY_TYPE_LABELS: Record<LedgerEntryType, string> = {
  ISSUE: "Issue",
  RECEIPT: "Intake",
  DONATION: "Donation",
  RETURN: "Return",
  TRANSFER_IN: "Transfer in",
  OPENING_BALANCE: "Opening",
  ADJUSTMENT: "Adjustment",
  BALANCE_CARRIED_DOWN: "Carried down",
  BALANCE_BROUGHT_DOWN: "Brought down",
  YEAR_CLOSING: "Closing",
  YEAR_OPENING: "Opening",
};

function formatShortDateDdMmYy(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yy = String(d.getUTCFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

function inkClass(type: LedgerEntryType): string {
  // Paper rule: blue for Issue rows, red for everything else
  return type === "ISSUE"
    ? "text-[var(--ledger-ink-issue,#1d4ed8)]"
    : "text-[var(--ledger-ink-other,#b91c1c)]";
}

function isRuleRow(type: LedgerEntryType): boolean {
  return type === "YEAR_CLOSING" || type === "YEAR_OPENING";
}

function isCarryMarker(type: LedgerEntryType): boolean {
  return type === "BALANCE_CARRIED_DOWN" || type === "BALANCE_BROUGHT_DOWN";
}

export function LedgerPageViewPage() {
  const { bookId, pageNumber } = useParams();
  const [searchParams] = useSearchParams();
  const highlightRowId = searchParams.get("highlight");
  const navigate = useNavigate();

  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const isSenior = (rootData?.user?.roles ?? []).includes(
    "SENIOR_STORE_KEEPER",
  );

  const pageNum = Math.max(1, Number(pageNumber) || 1);

  const [pageData, setPageData] = useState<LedgerPageView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Move to another ledger dialog
  const [transferOpen, setTransferOpen] = useState(false);
  const [targetType, setTargetType] = useState<LedgerBookType>("GENERAL");
  const [transferReason, setTransferReason] = useState("");
  const [transferPreview, setTransferPreview] =
    useState<ArticleTransferPreview | null>(null);
  const [transferBusy, setTransferBusy] = useState(false);

  const load = useCallback(async () => {
    if (!bookId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLedgerPageView(bookId, pageNum);
      setPageData(data);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to load ledger page.",
      );
    } finally {
      setLoading(false);
    }
  }, [bookId, pageNum]);

  useEffect(() => {
    void load();
  }, [load]);

  const openTransferDialog = async () => {
    if (!pageData) return;
    const defaultTarget: LedgerBookType =
      pageData.ledgerType === "GENERAL" ? "STATIONERY" : "GENERAL";
    setTargetType(defaultTarget);
    setTransferReason("");
    setTransferOpen(true);
    try {
      const preview = await previewArticleTransfer(
        pageData.folioId,
        defaultTarget,
      );
      setTransferPreview(preview);
    } catch {
      setTransferPreview(null);
    }
  };

  const handleTargetTypeChange = async (nextType: LedgerBookType) => {
    setTargetType(nextType);
    if (!pageData) return;
    try {
      const preview = await previewArticleTransfer(pageData.folioId, nextType);
      setTransferPreview(preview);
    } catch {
      setTransferPreview(null);
    }
  };

  const handleConfirmTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pageData || !transferReason.trim()) return;
    setTransferBusy(true);
    setError(null);
    try {
      const moved = await transferArticleLedger(pageData.folioId, {
        toLedgerType: targetType,
        reason: transferReason.trim(),
      });
      setTransferOpen(false);
      navigate(
        `/storekeeper/stock/books/${encodeURIComponent(moved.bookId)}/pages/${moved.pageNumber}`,
        { replace: true },
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not transfer article.",
      );
    } finally {
      setTransferBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl rounded-md border border-border bg-card p-6 text-xs text-muted-foreground">
        Loading ledger page...
      </div>
    );
  }

  if (!pageData) {
    return (
      <div className="mx-auto max-w-6xl rounded-md border border-border bg-card p-6 text-xs text-destructive">
        {error ?? "Ledger page not found."}
      </div>
    );
  }

  // Always render 24 paper rows
  const rows24: (LedgerPageRow | null)[] = Array.from(
    { length: 24 },
    (_, i) => {
      const rowNum = i + 1;
      return pageData.rows.find((r) => r.rowNumber === rowNum) ?? null;
    },
  );

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      {/* Toolbar (hidden in print) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card p-3 print:hidden">
        <div className="flex items-center gap-2">
          <Link
            to={`/storekeeper/stock/books/${encodeURIComponent(pageData.bookId)}`}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted"
          >
            Contents
          </Link>
          {pageData.previousPage ? (
            <Link
              to={`/storekeeper/stock/books/${encodeURIComponent(pageData.previousPage.bookId)}/pages/${pageData.previousPage.pageNumber}`}
              className="inline-flex h-8 items-center rounded-md border border-border bg-background px-2.5 text-xs hover:bg-muted"
            >
              <ChevronLeft className="mr-1 h-3.5 w-3.5" />
              Prev
            </Link>
          ) : null}
          {pageData.nextPage ? (
            <Link
              to={`/storekeeper/stock/books/${encodeURIComponent(pageData.nextPage.bookId)}/pages/${pageData.nextPage.pageNumber}`}
              className="inline-flex h-8 items-center rounded-md border border-border bg-background px-2.5 text-xs hover:bg-muted"
            >
              Next
              <ChevronRight className="ml-1 h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {isSenior && pageData.pageStatus === "ACTIVE" ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void openTransferDialog()}
              className="h-8 rounded-md text-xs"
            >
              <ArrowLeftRight
                aria-hidden="true"
                className="mr-1.5 h-3.5 w-3.5"
              />
              Move to another ledger
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            onClick={() => window.print()}
            className="h-8 rounded-md bg-primary text-xs text-primary-foreground"
          >
            <Printer aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            Print Form 1
          </Button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      {/* Paper Sheet (Store Form 1, A4 portrait) */}
      <article className="rounded-md border border-border bg-card p-6 shadow-xs print:rounded-none print:border-none print:bg-white print:p-0 print:shadow-none">
        <header className="mb-4 flex items-start justify-between border-b-2 border-border pb-3 print:border-black">
          <div className="space-y-1 text-xs">
            <h1 className="text-sm font-bold tracking-wider uppercase text-foreground print:text-black">
              ALLOCATED STORE LEDGER
            </h1>
            <p>
              <span className="text-muted-foreground print:text-black">
                Article:{" "}
              </span>
              <strong className="font-mono text-foreground print:text-black">
                {pageData.articleCode}
              </strong>{" "}
              <span>{pageData.articleName}</span>
            </p>
            <p>
              <span className="text-muted-foreground print:text-black">
                Unit of quantity:{" "}
              </span>
              <strong className="text-foreground print:text-black">
                {pageData.unitOfQuantity}
              </strong>
            </p>
          </div>

          <div className="text-right font-mono text-xs">
            <p className="font-bold text-foreground print:text-black">
              Page {pageData.pageNumber}
            </p>
            <p className="text-muted-foreground print:text-black">
              {pageData.bookTitle}
            </p>
          </div>
        </header>

        {/* Mobile cards */}
        <div className="space-y-2 md:hidden print:hidden">
          {rows24.map((row) => {
            if (!row) return null;
            const highlighted = highlightRowId === row.id;
            return (
              <Link
                key={row.id}
                to={`/stores/ledger/entries/${encodeURIComponent(row.id)}`}
                className={`block rounded-md border border-border p-3 text-xs ${inkClass(row.type)} ${
                  highlighted ? "ring-2 ring-primary" : ""
                }`}
              >
                <div className="flex items-center justify-between font-mono font-semibold">
                  <span>{formatShortDateDdMmYy(row.date)}</span>
                  <span>{ENTRY_TYPE_LABELS[row.type]}</span>
                </div>
                <p className="mt-1 truncate">
                  {row.partyLabel || row.purpose || "—"}
                </p>
                <div className="mt-1.5 flex justify-between font-mono tabular-nums">
                  <span>
                    Qty:{" "}
                    {row.quantity === 0
                      ? "—"
                      : formatTrimmedQuantity(row.quantity)}
                  </span>
                  <span>
                    Bal:{" "}
                    {row.balance === 0
                      ? "—"
                      : formatTrimmedQuantity(row.balance)}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Desktop & Print 24-row table */}
        <div className="hidden overflow-x-auto md:block print:block">
          <table className="w-full border-collapse border border-border text-[11px] print:border-black">
            <thead>
              <tr className="border-b border-border bg-muted/60 font-semibold text-foreground print:bg-transparent print:border-black">
                <th className="border-r border-border px-2 py-1.5 text-left print:border-black">
                  Date
                </th>
                <th className="border-r border-border px-2 py-1.5 text-left print:border-black">
                  R.V. / I.V.
                </th>
                <th className="border-r border-border px-2 py-1.5 text-left print:border-black">
                  From whom received / To whom issued
                </th>
                <th className="border-r border-border px-2 py-1.5 text-left print:border-black">
                  Purpose of Issue
                </th>
                <th className="border-r border-border px-2 py-1.5 text-right print:border-black">
                  Quantity
                </th>
                <th className="border-r border-border px-2 py-1.5 text-right print:border-black">
                  Balance
                </th>
                <th className="border-r border-border px-2 py-1.5 text-left print:border-black">
                  Type
                </th>
                <th className="px-2 py-1.5 text-left">Signature</th>
              </tr>
            </thead>
            <tbody>
              {rows24.map((row, idx) => {
                const rowNum = idx + 1;
                if (!row) {
                  return (
                    <tr
                      key={`blank-${rowNum}`}
                      className="h-7 border-b border-dotted border-border print:border-black/40"
                    >
                      <td className="border-r border-dotted border-border px-2 print:border-black/40" />
                      <td className="border-r border-dotted border-border px-2 print:border-black/40" />
                      <td className="border-r border-dotted border-border px-2 print:border-black/40" />
                      <td className="border-r border-dotted border-border px-2 print:border-black/40" />
                      <td className="border-r border-dotted border-border px-2 print:border-black/40" />
                      <td className="border-r border-dotted border-border px-2 print:border-black/40" />
                      <td className="border-r border-dotted border-border px-2 print:border-black/40" />
                      <td className="px-2" />
                    </tr>
                  );
                }

                const marker = isCarryMarker(row.type);
                const rule = isRuleRow(row.type);
                const highlighted = highlightRowId === row.id;

                return (
                  <tr
                    key={row.id}
                    onClick={() =>
                      navigate(
                        `/stores/ledger/entries/${encodeURIComponent(row.id)}`,
                      )
                    }
                    className={`cursor-pointer border-b border-dotted border-border transition-colors hover:bg-muted/40 print:border-black/40 ${inkClass(
                      row.type,
                    )} ${rule ? "border-t-2 border-b-2 border-solid border-current font-semibold" : ""} ${
                      highlighted ? "bg-primary/10" : ""
                    }`}
                  >
                    <td className="whitespace-nowrap border-r border-dotted border-border px-2 py-1 font-mono print:border-black/40">
                      {formatShortDateDdMmYy(row.date)}
                    </td>
                    <td className="whitespace-nowrap border-r border-dotted border-border px-2 py-1 font-mono print:border-black/40">
                      {marker ? "" : row.voucherLabel || "—"}
                    </td>
                    <td className="border-r border-dotted border-border px-2 py-1 print:border-black/40">
                      {marker ? (
                        row.linkedBookId && row.linkedPageNumber ? (
                          <Link
                            to={`/storekeeper/stock/books/${encodeURIComponent(row.linkedBookId)}/pages/${row.linkedPageNumber}`}
                            onClick={(e) => e.stopPropagation()}
                            className="underline"
                          >
                            {row.partyLabel}
                          </Link>
                        ) : (
                          row.partyLabel
                        )
                      ) : (
                        row.partyLabel || "—"
                      )}
                    </td>
                    <td className="border-r border-dotted border-border px-2 py-1 print:border-black/40">
                      {marker ? "" : row.purpose || "—"}
                    </td>
                    <td className="whitespace-nowrap border-r border-dotted border-border px-2 py-1 text-right font-mono tabular-nums print:border-black/40">
                      {marker || row.quantity === 0
                        ? "—"
                        : formatTrimmedQuantity(row.quantity)}
                    </td>
                    <td className="whitespace-nowrap border-r border-dotted border-border px-2 py-1 text-right font-mono font-semibold tabular-nums print:border-black/40">
                      {row.balance === 0
                        ? "—"
                        : formatTrimmedQuantity(row.balance, {
                            allowZero: true,
                          })}
                    </td>
                    <td className="whitespace-nowrap border-r border-dotted border-border px-2 py-1 print:border-black/40">
                      {ENTRY_TYPE_LABELS[row.type]}
                    </td>
                    <td
                      className="whitespace-nowrap px-2 py-1"
                      title={row.signature?.name ?? undefined}
                    >
                      {row.signature?.imageUrl ? (
                        <AuthenticatedImage
                          src={row.signature.imageUrl}
                          alt={row.signature.name}
                          className="h-5 w-14 object-contain"
                        />
                      ) : row.signature?.initials ? (
                        <span className="font-mono text-[10px] font-bold">
                          {row.signature.initials}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </article>

      {/* Move to another ledger dialog */}
      {transferOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={(e) => void handleConfirmTransfer(e)}
            className="w-full max-w-md space-y-4 rounded-md border border-border bg-card p-5 shadow-sm"
          >
            <h2 className="text-sm font-semibold text-foreground">
              Move Article to Another Ledger
            </h2>

            <div className="space-y-1 text-xs">
              <label className="font-medium">Target Ledger Type</label>
              <select
                value={targetType}
                onChange={(e) =>
                  void handleTargetTypeChange(e.target.value as LedgerBookType)
                }
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
              >
                {(
                  [
                    "IT",
                    "PRINTING",
                    "STATIONERY",
                    "GENERAL",
                  ] as LedgerBookType[]
                )
                  .filter((t) => t !== pageData.ledgerType)
                  .map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
              </select>
            </div>

            {transferPreview ? (
              <div className="space-y-1 rounded-md border border-border bg-background p-3 font-mono text-[11px]">
                <p>{transferPreview.carriedDownLabel}</p>
                <p>{transferPreview.broughtDownLabel}</p>
              </div>
            ) : null}

            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
            >
              This transfers the article&apos;s active ledger page and cannot be
              reversed.
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-medium">Reason</label>
              <Input
                required
                placeholder="Reason for moving article..."
                value={transferReason}
                onChange={(e) => setTransferReason(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setTransferOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={transferBusy}
                className="bg-primary text-primary-foreground"
                size="sm"
              >
                {transferBusy ? "Transferring..." : "Sign and transfer"}
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
