/**
 * @file BalanceSummaryPage.tsx
 * @description Balance summary strip and table for station stock items with CSV export.
 */
import { useState } from "react";
import { ArrowLeft, Download, Search } from "lucide-react";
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
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import type {
  BalanceRow,
  BalanceSummaryResponse,
} from "../../types/ledger.types";

function renderBalanceStatus(row: BalanceRow) {
  if (row.balance === 0 || row.status === "zero") {
    return <StatusPill label="Zero" tone="destructive" />;
  }
  if (
    row.status === "reorder" ||
    (typeof row.reorderLevel === "number" && row.balance < row.reorderLevel)
  ) {
    return <StatusPill label="Reorder" tone="warning" />;
  }
  return <StatusPill label="OK" tone="success" />;
}

/**
 * Renders `/storekeeper/stock/balances` with summary counters and stock balance table.
 */
export function BalanceSummaryPage() {
  const data = useLoaderData() as BalanceSummaryResponse;
  const navigation = useNavigation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [qInput, setQInput] = useState(searchParams.get("q") ?? "");
  const [categoryIdInput, setCategoryIdInput] = useState(
    searchParams.get("categoryId") ?? "",
  );
  const status = searchParams.get("status") ?? "";

  const isBusy = navigation.state === "loading";

  const updateParams = (next: Record<string, string | undefined>) => {
    const updated = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(next)) {
      if (!v) updated.delete(k);
      else updated.set(k, v);
    }
    setSearchParams(updated);
  };

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams({
      q: qInput.trim() || undefined,
      categoryId: categoryIdInput.trim() || undefined,
      page: "1",
    });
  };

  const handleExportCsv = () => {
    downloadCsv(
      "stores-balance-summary.csv",
      [
        "Item Code",
        "Item Name",
        "Category",
        "Unit",
        "Balance",
        "Reorder Level",
        "Status",
        "Avg Cost",
        "Stock Value",
      ],
      data.items.map((row) => [
        row.itemCode,
        row.itemName,
        row.categoryName,
        row.unitSymbol,
        formatTrimmedQuantity(row.balance, { allowZero: true }),
        row.reorderLevel !== null
          ? formatTrimmedQuantity(row.reorderLevel, { allowZero: true })
          : "",
        row.status,
        formatGhs(row.averageUnitCost),
        formatGhs(row.stockValue),
      ]),
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Balance Summary
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Station stock quantities, reorder alerts, and total valuation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/storekeeper/stock"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            Back to Ledger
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
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-md border border-border bg-card p-4 shadow-xs">
          <p className="text-xs text-muted-foreground">Total Items</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground">
            {data.meta.total}
          </p>
        </div>

        <div className="rounded-md border border-border bg-card p-4 shadow-xs">
          <p className="text-xs text-muted-foreground">Below Reorder</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {data.meta.belowReorder}
          </p>
        </div>

        <div className="rounded-md border border-border bg-card p-4 shadow-xs">
          <p className="text-xs text-muted-foreground">At Zero</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-destructive">
            {data.meta.atZero}
          </p>
        </div>

        <div className="rounded-md border border-border bg-card p-4 shadow-xs">
          <p className="text-xs text-muted-foreground">Total Stock Value</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground">
            {formatGhs(data.meta.totalStockValue) || "GHS 0.00"}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={handleFilterSubmit}
        className="grid grid-cols-1 gap-3 rounded-md border border-border bg-card p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
          />
          <Input
            aria-label="Search balance summary items"
            placeholder="Search item code or name..."
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            className="h-9 rounded-md pl-9 text-xs"
          />
        </div>

        <Input
          aria-label="Category ID"
          placeholder="Category ID (UUID)"
          value={categoryIdInput}
          onChange={(e) => setCategoryIdInput(e.target.value)}
          className="h-9 rounded-md font-mono text-xs"
        />

        <select
          aria-label="Filter by balance status"
          value={status}
          onChange={(e) =>
            updateParams({ status: e.target.value || undefined, page: "1" })
          }
          className="h-9 rounded-md border border-input bg-background px-3 text-xs"
        >
          <option value="">All statuses</option>
          <option value="ok">OK</option>
          <option value="reorder">Reorder</option>
          <option value="zero">Zero</option>
        </select>

        <Button
          type="submit"
          size="sm"
          className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
        >
          Apply
        </Button>
      </form>

      {isBusy ? (
        <LedgerTableSkeleton rows={6} columns={9} />
      ) : (
        <div className="overflow-x-auto rounded-md border border-border bg-card shadow-xs">
          <table className="w-full border-collapse text-left text-xs">
            <caption className="sr-only">
              Station stock balance summary table.
            </caption>
            <thead>
              <tr className="border-b border-border bg-muted/60 text-foreground">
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
                  Reorder Level
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Status
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold"
                >
                  Avg Cost
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold"
                >
                  Stock Value
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.items.map((row, idx) => (
                <tr
                  key={`${row.itemCode}-${idx}`}
                  className="hover:bg-muted/40"
                >
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                    {row.itemCode}
                  </td>
                  <td className="px-3 py-2.5 font-medium text-foreground">
                    {row.itemName}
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
                    {row.reorderLevel !== null
                      ? formatTrimmedQuantity(row.reorderLevel, {
                          allowZero: true,
                        })
                      : "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    {renderBalanceStatus(row)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                    {formatGhs(row.averageUnitCost) || "GHS 0.00"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                    {formatGhs(row.stockValue) || "GHS 0.00"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
