/**
 * @file LedgerIndexPage.tsx
 * @description Stores Ledger index page listing folios with search, filtering, sorting, CSV export, and totals.
 */
import { useState } from "react";
import { Download, FolderOpen, Printer, Search } from "lucide-react";
import {
  Link,
  useLoaderData,
  useNavigation,
  useSearchParams,
} from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/admin/shared/StatusPill";
import { LedgerTableSkeleton } from "@/stores/components/ledger/LedgerTableSkeleton";
import {
  downloadCsv,
  formatGhs,
  formatLedgerDate,
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import type { FolioListResponse, FolioRow } from "../../types/ledger.types";

function renderFolioStatus(row: FolioRow) {
  if (row.balance === 0 || row.status === "zero") {
    return <StatusPill label="Zero Balance" tone="destructive" />;
  }
  if (
    row.status === "below_reorder" ||
    (typeof row.reorderLevel === "number" && row.balance < row.reorderLevel)
  ) {
    return <StatusPill label="Below Reorder" tone="warning" />;
  }
  return <StatusPill label="In Stock" tone="success" />;
}

/**
 * Renders the main `/storekeeper/stock` Stores Ledger folio index.
 */
export function LedgerIndexPage() {
  const data = useLoaderData() as FolioListResponse;
  const navigation = useNavigation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [qInput, setQInput] = useState(searchParams.get("q") ?? "");
  const [categoryIdInput, setCategoryIdInput] = useState(
    searchParams.get("categoryId") ?? "",
  );

  const status = searchParams.get("status") ?? "";
  const sort = searchParams.get("sort") ?? "folio";
  const page = Math.max(1, Number(searchParams.get("page") ?? 1) || 1);

  const isBusy = navigation.state === "loading";

  const updateParam = (next: Record<string, string | undefined>) => {
    const updated = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(next)) {
      if (!value) {
        updated.delete(key);
      } else {
        updated.set(key, value);
      }
    }
    setSearchParams(updated);
  };

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParam({
      q: qInput.trim() || undefined,
      categoryId: categoryIdInput.trim() || undefined,
      page: "1",
    });
  };

  const handleExportCsv = () => {
    downloadCsv(
      "stores-ledger-folios.csv",
      [
        "Folio No.",
        "Item Code",
        "Item Name",
        "Category",
        "Unit",
        "Balance",
        "Avg Unit Cost",
        "Stock Value",
        "Last Movement",
      ],
      data.items.map((row) => [
        row.folioNumber,
        row.itemCode,
        row.itemName,
        row.categoryName,
        row.unitSymbol,
        formatTrimmedQuantity(row.balance, { allowZero: true }),
        formatGhs(row.averageUnitCost),
        formatGhs(row.stockValue),
        row.lastMovementAt ? formatLedgerDate(row.lastMovementAt) : "",
      ]),
    );
  };

  const pageBalanceTotal = data.items.reduce((sum, r) => sum + r.balance, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Stores Ledger
            </h1>
            <span className="rounded-md border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
              Station Ledger
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Allocated Store Ledger folios, stock balances, and valuations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/storekeeper/stock/balances"
            className="inline-flex h-9 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted"
          >
            Balance Summary
          </Link>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            className="h-9 rounded-md text-xs"
          >
            <Download aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-9 rounded-md text-xs"
          >
            <Printer aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            Print index
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={handleFilterSubmit}
        className="grid grid-cols-1 gap-3 rounded-md border border-border bg-card p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-6"
      >
        <div className="relative lg:col-span-2">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
          />
          <Input
            aria-label="Search folios by number, item code, or name"
            placeholder="Search folio, code, or item..."
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            className="h-9 rounded-md pl-9 text-xs"
          />
        </div>

        <div>
          <Input
            aria-label="Filter by category ID"
            placeholder="Category ID (UUID)"
            value={categoryIdInput}
            onChange={(e) => setCategoryIdInput(e.target.value)}
            className="h-9 rounded-md font-mono text-xs"
          />
        </div>

        <div>
          <select
            aria-label="Filter by stock status"
            value={status}
            onChange={(e) =>
              updateParam({ status: e.target.value || undefined, page: "1" })
            }
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="">All statuses</option>
            <option value="in_stock">In stock</option>
            <option value="zero">Zero balance</option>
            <option value="below_reorder">Below reorder</option>
          </select>
        </div>

        <div>
          <select
            aria-label="Sort folios"
            value={sort}
            onChange={(e) =>
              updateParam({ sort: e.target.value || "folio", page: "1" })
            }
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="folio">Sort: Folio No.</option>
            <option value="name">Sort: Item Name</option>
            <option value="balance">Sort: Balance</option>
            <option value="lastMovement">Sort: Last Movement</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="submit"
            size="sm"
            className="h-9 w-full rounded-md bg-primary text-xs text-primary-foreground"
          >
            Apply
          </Button>
        </div>
      </form>

      {isBusy ? (
        <LedgerTableSkeleton rows={6} columns={10} />
      ) : data.items.length === 0 ? (
        <div className="rounded-md border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
          No ledger folios match the selected filters.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-border bg-card shadow-xs">
          <table className="w-full border-collapse text-left text-xs">
            <caption className="sr-only">
              Stores ledger folios table with stock balances, average costs, and
              values.
            </caption>
            <thead>
              <tr className="border-b border-border bg-muted/60 text-foreground">
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Folio No.
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Item Code
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Item Name
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Category
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Unit
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold"
                >
                  Balance
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold"
                >
                  Avg Unit Cost
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold"
                >
                  Stock Value
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Last Movement
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold"
                >
                  Open
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border">
              {data.items.map((row) => {
                const isZero = row.balance === 0 || row.status === "zero";
                const isBelowReorder =
                  row.status === "below_reorder" ||
                  (typeof row.reorderLevel === "number" &&
                    row.balance < row.reorderLevel);

                return (
                  <tr
                    key={row.folioId}
                    className={
                      isZero
                        ? "bg-red-500/10 hover:bg-red-500/15"
                        : isBelowReorder
                          ? "bg-amber-500/10 hover:bg-amber-500/15"
                          : "hover:bg-muted/40"
                    }
                  >
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold">
                      {row.folioNumber}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                      {row.itemCode}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-foreground">
                        {row.itemName}
                      </div>
                      <div className="mt-0.5">{renderFolioStatus(row)}</div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {row.categoryName}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                      {row.unitSymbol}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {formatTrimmedQuantity(row.balance, { allowZero: true })}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatGhs(row.averageUnitCost) || "GHS 0.00"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {formatGhs(row.stockValue) || "GHS 0.00"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                      {row.lastMovementAt
                        ? formatLedgerDate(row.lastMovementAt)
                        : "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <Link
                        to={`/storekeeper/stock/${encodeURIComponent(row.folioId)}`}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                      >
                        <FolderOpen
                          aria-hidden="true"
                          className="h-3.5 w-3.5"
                        />
                        Open
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>

            <tfoot>
              <tr className="border-t-2 border-border bg-muted/40 font-semibold">
                <td colSpan={5} className="px-3 py-2.5">
                  Page / Ledger Totals ({data.meta.total} folios)
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                  {formatTrimmedQuantity(pageBalanceTotal, { allowZero: true })}
                </td>
                <td className="px-3 py-2.5" />
                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                  {formatGhs(data.meta.totalStockValue) || "GHS 0.00"}
                </td>
                <td colSpan={2} className="px-3 py-2.5" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* Pagination Controls */}
      <div
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card px-4 py-3 text-xs"
      >
        <p className="text-muted-foreground">
          Page <strong className="font-mono">{data.meta.page}</strong> of{" "}
          <strong className="font-mono">{data.meta.totalPages}</strong> &bull;
          Total items: <strong className="font-mono">{data.meta.total}</strong>
        </p>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1 || isBusy}
            onClick={() => updateParam({ page: String(page - 1) })}
            className="rounded-md text-xs"
          >
            Previous
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= data.meta.totalPages || isBusy}
            onClick={() => updateParam({ page: String(page + 1) })}
            className="rounded-md text-xs"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
