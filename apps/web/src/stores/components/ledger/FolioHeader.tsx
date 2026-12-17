/**
 * @file FolioHeader.tsx
 * @description Sticky summary header for a Stores Ledger folio with balance metrics, Print, and Export actions.
 */
import { Download, Printer } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";

import type { FolioHeader as FolioHeaderModel } from "../../types/ledger.types";
import { formatGhs, formatTrimmedQuantity } from "./ledger.format";

export interface FolioHeaderProps {
  folio: FolioHeaderModel;
  onExportEntries: () => void;
}

/**
 * Sticky folio header displaying article details, station, stock balance, valuation, and print/export actions.
 */
export function FolioHeader({ folio, onExportEntries }: FolioHeaderProps) {
  const formattedBalance = formatTrimmedQuantity(folio.balance, {
    allowZero: true,
  });

  return (
    <header className="sticky top-0 z-20 rounded-md border border-border bg-card/95 p-4 shadow-xs backdrop-blur-xs">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
              Folio {folio.folioNumber}
            </span>
            <span className="rounded-md border border-border bg-background px-2 py-0.5 text-xs text-muted-foreground">
              {folio.station.name}
              {folio.station.code ? ` (${folio.station.code})` : ""}
            </span>
            <span className="text-xs text-muted-foreground">
              Unit: <strong className="font-mono">{folio.unitSymbol}</strong>
            </span>
          </div>

          <h1 className="text-lg font-bold tracking-tight text-foreground">
            {folio.item.name}
          </h1>
          <p className="font-mono text-xs text-muted-foreground">
            Item Code: {folio.item.code} &bull; Category:{" "}
            {folio.item.categoryName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onExportEntries}
            className="rounded-md text-xs"
          >
            <Download aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            Export entries
          </Button>

          <Link
            to={`/storekeeper/ledger/${encodeURIComponent(folio.folioId)}/print`}
            className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Printer aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            Print folio
          </Link>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-3">
        <div className="rounded-md border border-border bg-background p-2.5">
          <dt className="text-[11px] font-medium text-muted-foreground">
            Current Balance
          </dt>
          <dd className="mt-0.5 font-mono text-sm font-bold tabular-nums text-foreground">
            {formattedBalance || "0"} {folio.unitSymbol}
          </dd>
        </div>

        <div className="rounded-md border border-border bg-background p-2.5">
          <dt className="text-[11px] font-medium text-muted-foreground">
            Average Unit Cost
          </dt>
          <dd className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-foreground">
            {formatGhs(folio.averageUnitCost) || "GHS 0.00"}
          </dd>
        </div>

        <div className="rounded-md border border-border bg-background p-2.5">
          <dt className="text-[11px] font-medium text-muted-foreground">
            Stock Value
          </dt>
          <dd className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-foreground">
            {formatGhs(folio.stockValue) || "GHS 0.00"}
          </dd>
        </div>
      </dl>
    </header>
  );
}
