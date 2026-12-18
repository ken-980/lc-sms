/**
 * @file FolioDetailPage.tsx
 * @description Folio detail view with sticky header, optional control thresholds, filters, LedgerSheet, and EntryDrawer.
 */
import { useEffect, useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import {
  Link,
  useLoaderData,
  useNavigation,
  useParams,
  useSearchParams,
} from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EntryDrawer } from "@/stores/components/ledger/EntryDrawer";
import { FolioHeader } from "@/stores/components/ledger/FolioHeader";
import { LedgerSheet } from "@/stores/components/ledger/LedgerSheet";
import { LedgerTableSkeleton } from "@/stores/components/ledger/LedgerTableSkeleton";
import { SequenceBanner } from "@/stores/components/ledger/SequenceBanner";
import { ValueToggle } from "@/stores/components/ledger/ValueToggle";
import {
  downloadCsv,
  formatGhs,
  formatLedgerDate,
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import { fetchLedgerFolioEntries } from "../../api/stores.ledger.api";
import type {
  FolioHeader as FolioHeaderModel,
  LedgerEntriesResponse,
  LedgerEntry,
} from "../../types/ledger.types";

/**
 * Renders `/storekeeper/stock/:folioId` with full ledger history, filters, and entry inspection drawer.
 */
export function FolioDetailPage() {
  const folio = useLoaderData() as FolioHeaderModel;
  const navigation = useNavigation();
  const params = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const folioId = params.folioId ?? folio.folioId;
  const currentYear = new Date().getFullYear();
  const defaultFrom = `${currentYear}-01-01`;

  const fromParam = searchParams.get("from") ?? defaultFrom;
  const toParam = searchParams.get("to") ?? "";
  const typeParam = searchParams.get("type") ?? "";
  const qParam = searchParams.get("q") ?? "";
  const cursorParam = searchParams.get("cursor") ?? "";

  const [fromInput, setFromInput] = useState(fromParam);
  const [toInput, setToInput] = useState(toParam);
  const [qInput, setQInput] = useState(qParam);
  const [showValues, setShowValues] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<LedgerEntry | null>(null);

  function toIsoStartOfDay(dateStr: string): string {
    if (!dateStr) return "";
    if (dateStr.includes("T")) return dateStr;
    return `${dateStr}T00:00:00.000Z`;
  }

  function toIsoEndOfDay(dateStr: string): string {
    if (!dateStr) return "";
    if (dateStr.includes("T")) return dateStr;
    return `${dateStr}T23:59:59.999Z`;
  }

  const [entriesState, setEntriesState] = useState<LedgerEntriesResponse>({
    entries: [],
    meta: {
      nextCursor: null,
      hasMore: false,
      openingBalance: null,
      totalReceipts: 0,
      totalIssues: 0,
      closingBalance: null,
      sequenceVerified: true,
    },
  });
  const [loadingEntries, setLoadingEntries] = useState(true);
  const [entriesError, setEntriesError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingEntries(true);
    setEntriesError(null);

    fetchLedgerFolioEntries(folioId, {
      from: fromParam ? toIsoStartOfDay(fromParam) : undefined,
      to: toParam ? toIsoEndOfDay(toParam) : undefined,
      type: typeParam || undefined,
      q: qParam || undefined,
      cursor: cursorParam || undefined,
      limit: 50,
    })
      .then((res) => {
        if (active) {
          setEntriesState(res);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setEntriesError(
            err instanceof Error
              ? err.message
              : "Failed to load ledger entries.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoadingEntries(false);
        }
      });

    return () => {
      active = false;
    };
  }, [folioId, fromParam, toParam, typeParam, qParam, cursorParam]);

  const updateParams = (next: Record<string, string | undefined>) => {
    const updated = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(next)) {
      if (!v) updated.delete(k);
      else updated.set(k, v);
    }
    setSearchParams(updated);
  };

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams({
      from: fromInput || undefined,
      to: toInput || undefined,
      q: qInput.trim() || undefined,
      cursor: undefined,
    });
  };

  const handleExportEntries = () => {
    downloadCsv(
      `folio-${folio.folioNumber || folioId}-entries.csv`,
      [
        "Date",
        "R.V. / I.V.",
        "From whom received / To whom issued",
        "Purpose of Issue (S.R. 57)",
        "Quantity",
        "Balance",
        "Unit Cost",
        "Value",
        "Signature",
      ],
      entriesState.entries.map((entry) => [
        formatLedgerDate(entry.date),
        entry.reference,
        entry.particulars,
        entry.purpose,
        formatTrimmedQuantity(entry.quantity),
        formatTrimmedQuantity(entry.balanceAfter, { allowZero: true }),
        entry.unitCost !== null ? formatGhs(entry.unitCost) : "",
        entry.totalValue !== null ? formatGhs(entry.totalValue) : "",
        entry.signatureInitials ?? "",
      ]),
    );
  };

  const hasControlThresholds =
    (folio.maximumStock !== undefined && folio.maximumStock !== null) ||
    (folio.minimumStock !== undefined && folio.minimumStock !== null) ||
    (folio.reorderLevel !== undefined && folio.reorderLevel !== null);

  const isBusy = navigation.state === "loading" || loadingEntries;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs text-muted-foreground"
      >
        <Link to="/storekeeper/stock" className="hover:text-foreground">
          Stores Ledger
        </Link>
        <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
        <span className="font-mono font-medium text-foreground">
          Folio {folio.folioNumber}
        </span>
      </nav>

      {/* Sticky Folio Header */}
      <FolioHeader folio={folio} onExportEntries={handleExportEntries} />

      {/* Optional Stock Control Thresholds Panel */}
      {hasControlThresholds ? (
        <section
          aria-label="Stock control thresholds"
          className="rounded-md border border-border bg-card p-4 shadow-xs"
        >
          <h2 className="text-xs font-semibold text-muted-foreground">
            Not on the printed form
          </h2>
          <dl className="mt-2 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            {folio.maximumStock !== undefined && folio.maximumStock !== null ? (
              <div>
                <dt className="text-muted-foreground">Maximum Stock</dt>
                <dd className="font-mono font-semibold tabular-nums text-foreground">
                  {formatTrimmedQuantity(folio.maximumStock, {
                    allowZero: true,
                  })}{" "}
                  {folio.unitSymbol}
                </dd>
              </div>
            ) : null}
            {folio.minimumStock !== undefined && folio.minimumStock !== null ? (
              <div>
                <dt className="text-muted-foreground">Minimum Stock</dt>
                <dd className="font-mono font-semibold tabular-nums text-foreground">
                  {formatTrimmedQuantity(folio.minimumStock, {
                    allowZero: true,
                  })}{" "}
                  {folio.unitSymbol}
                </dd>
              </div>
            ) : null}
            {folio.reorderLevel !== undefined && folio.reorderLevel !== null ? (
              <div>
                <dt className="text-muted-foreground">Reorder Level</dt>
                <dd className="font-mono font-semibold tabular-nums text-foreground">
                  {formatTrimmedQuantity(folio.reorderLevel, {
                    allowZero: true,
                  })}{" "}
                  {folio.unitSymbol}
                </dd>
              </div>
            ) : null}
          </dl>
        </section>
      ) : null}

      <SequenceBanner
        sequenceVerified={entriesState.meta.sequenceVerified}
        unverifiedCount={entriesState.meta.unverifiedCount}
      />

      {/* Toolbar */}
      <form
        onSubmit={handleApplyFilters}
        className="flex flex-wrap items-end justify-between gap-3 rounded-md border border-border bg-card p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label
              htmlFor="ledger-from"
              className="block text-[11px] text-muted-foreground"
            >
              From
            </label>
            <Input
              id="ledger-from"
              type="date"
              value={fromInput}
              onChange={(e) => setFromInput(e.target.value)}
              className="h-9 rounded-md text-xs"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="ledger-to"
              className="block text-[11px] text-muted-foreground"
            >
              To
            </label>
            <Input
              id="ledger-to"
              type="date"
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              className="h-9 rounded-md text-xs"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="ledger-type"
              className="block text-[11px] text-muted-foreground"
            >
              Entry Type
            </label>
            <select
              id="ledger-type"
              value={typeParam}
              onChange={(e) =>
                updateParams({
                  type: e.target.value || undefined,
                  cursor: undefined,
                })
              }
              className="h-9 rounded-md border border-input bg-background px-3 text-xs"
            >
              <option value="">All types</option>
              <option value="RECEIPT">RECEIPT</option>
              <option value="ISSUE">ISSUE</option>
              <option value="RETURN">RETURN</option>
              <option value="ADJUSTMENT">ADJUSTMENT</option>
              <option value="OPENING_BALANCE">OPENING_BALANCE</option>
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="ledger-q"
              className="block text-[11px] text-muted-foreground"
            >
              Search
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground"
              />
              <Input
                id="ledger-q"
                placeholder="Reference or particulars..."
                value={qInput}
                onChange={(e) => setQInput(e.target.value)}
                className="h-9 rounded-md pl-8 text-xs"
              />
            </div>
          </div>

          <Button
            type="submit"
            size="sm"
            className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
          >
            Filter
          </Button>
        </div>

        <ValueToggle showValues={showValues} onToggle={setShowValues} />
      </form>

      {entriesError ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {entriesError}
        </div>
      ) : null}

      {isBusy ? (
        <LedgerTableSkeleton rows={7} columns={showValues ? 9 : 7} />
      ) : (
        <LedgerSheet
          entries={entriesState.entries}
          meta={entriesState.meta}
          showValues={showValues}
          unitSymbol={folio.unitSymbol}
          toDate={toParam || undefined}
          selectedEntryId={selectedEntry?.id ?? null}
          onSelectEntry={setSelectedEntry}
        />
      )}

      {/* Cursor Pagination */}
      <div
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card px-4 py-3 text-xs"
      >
        <div className="text-muted-foreground">
          Showing{" "}
          <strong className="font-mono">{entriesState.entries.length}</strong>{" "}
          entry(ies) &bull; Receipts:{" "}
          <strong className="font-mono tabular-nums">
            {formatTrimmedQuantity(entriesState.meta.totalReceipts, {
              allowZero: true,
            })}
          </strong>{" "}
          &bull; Issues:{" "}
          <strong className="font-mono tabular-nums">
            {formatTrimmedQuantity(entriesState.meta.totalIssues, {
              allowZero: true,
            })}
          </strong>
        </div>

        <div className="flex items-center gap-2">
          {cursorParam ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => updateParams({ cursor: undefined })}
              className="rounded-md text-xs"
            >
              Reset to latest
            </Button>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!entriesState.meta.nextCursor || isBusy}
            onClick={() => {
              if (entriesState.meta.nextCursor) {
                updateParams({ cursor: entriesState.meta.nextCursor });
              }
            }}
            className="rounded-md text-xs"
          >
            Next page
          </Button>
        </div>
      </div>

      <EntryDrawer
        entry={selectedEntry}
        unitSymbol={folio.unitSymbol}
        onClose={() => setSelectedEntry(null)}
      />
    </div>
  );
}
