/**
 * @file LedgerSheet.tsx
 * @description Store Form 1 ledger sheet rendering entries, period rows, reversed rows, and optional value columns.
 */
// import type { LedgerEntry, LedgerPageMeta } from "../../types/ledger.types";
import type { LedgerEntry, LedgerPageMeta } from "../../types/ledger.types";

import {
  formatGhs,
  formatLedgerDate,
  formatTrimmedQuantity,
} from "./ledger.format";

export interface LedgerSheetProps {
  entries: LedgerEntry[];
  meta: LedgerPageMeta;
  showValues: boolean;
  unitSymbol: string;
  toDate?: string;
  selectedEntryId?: string | null;
  onSelectEntry: (entry: LedgerEntry) => void;
}

/**
 * Renders the Stores Ledger sheet with exact Store Form 1 column order and optional cost/value columns.
 */
export function LedgerSheet({
  entries,
  meta,
  showValues,
  unitSymbol,
  toDate,
  selectedEntryId,
  onSelectEntry,
}: LedgerSheetProps) {
  const showBroughtForward =
    Boolean(meta.nextCursor || meta.hasMore) &&
    meta.openingBalance !== null &&
    meta.openingBalance !== undefined;

  const closingLabelDate = formatLedgerDate(toDate ?? new Date());

  return (
    <div className="overflow-x-auto rounded-md border border-border bg-card shadow-xs">
      <table className="w-full border-collapse text-left text-xs">
        <caption className="sr-only">
          Stores Ledger sheet showing date, voucher reference, particulars,
          purpose, quantity, balance, and signature.
        </caption>
        <thead>
          <tr className="border-b border-border bg-muted/60 text-foreground">
            <th scope="col" className="px-3 py-2.5 font-semibold">
              Date
            </th>
            <th scope="col" className="px-3 py-2.5 font-semibold">
              R.V. / I.V.
            </th>
            <th scope="col" className="px-3 py-2.5 font-semibold">
              From whom received / To whom issued
            </th>
            <th scope="col" className="px-3 py-2.5 font-semibold">
              Purpose of Issue (S.R. 57)
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-semibold">
              Quantity
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-semibold">
              Balance
            </th>
            {showValues ? (
              <>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold"
                >
                  Unit Cost
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold"
                >
                  Value
                </th>
              </>
            ) : null}
            <th scope="col" className="px-3 py-2.5 font-semibold">
              Signature
            </th>
          </tr>
        </thead>

        <tbody className="divide-y divide-border">
          {showBroughtForward ? (
            <tr className="border-y-2 border-foreground/40 bg-muted/30 font-semibold">
              <td className="px-3 py-2">—</td>
              <td className="px-3 py-2 font-mono">—</td>
              <td className="px-3 py-2">Balance brought forward</td>
              <td className="px-3 py-2" />
              <td className="px-3 py-2 text-right font-mono tabular-nums" />
              <td className="px-3 py-2 text-right font-mono tabular-nums">
                {formatTrimmedQuantity(meta.openingBalance, {
                  allowZero: true,
                })}
              </td>
              {showValues ? (
                <>
                  <td className="px-3 py-2 text-right font-mono tabular-nums" />
                  <td className="px-3 py-2 text-right font-mono tabular-nums" />
                </>
              ) : null}
              <td className="px-3 py-2" />
            </tr>
          ) : null}

          {meta.openingBalance !== null && meta.openingBalance !== undefined ? (
            <tr className="border-y-2 border-foreground/30 bg-muted/20 font-medium">
              <td className="px-3 py-2">{formatLedgerDate(new Date())}</td>
              <td className="px-3 py-2 font-mono">—</td>
              <td className="px-3 py-2">Opening Balance</td>
              <td className="px-3 py-2" />
              <td className="px-3 py-2 text-right font-mono tabular-nums" />
              <td className="px-3 py-2 text-right font-mono tabular-nums">
                {formatTrimmedQuantity(meta.openingBalance, {
                  allowZero: true,
                })}
              </td>
              {showValues ? (
                <>
                  <td className="px-3 py-2 text-right font-mono tabular-nums" />
                  <td className="px-3 py-2 text-right font-mono tabular-nums" />
                </>
              ) : null}
              <td className="px-3 py-2" />
            </tr>
          ) : null}

          {entries.length === 0 ? (
            <tr>
              <td
                colSpan={showValues ? 9 : 7}
                className="px-4 py-8 text-center text-muted-foreground"
              >
                No ledger entries recorded for the selected criteria.
              </td>
            </tr>
          ) : (
            entries.map((entry) => {
              const isSelected = selectedEntryId === entry.id;
              const qtyText = formatTrimmedQuantity(entry.quantity);
              const balanceText = formatTrimmedQuantity(entry.balanceAfter, {
                allowZero: true,
              });
              const unitCostText =
                entry.unitCost && entry.unitCost > 0
                  ? formatGhs(entry.unitCost)
                  : "";
              const valueText =
                entry.totalValue && entry.totalValue > 0
                  ? formatGhs(entry.totalValue)
                  : "";

              return (
                <tr
                  key={entry.id}
                  tabIndex={0}
                  aria-label={`${formatLedgerDate(entry.date)} ${entry.reference} ${entry.particulars}`}
                  onClick={() => onSelectEntry(entry)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      onSelectEntry(entry);
                    }
                  }}
                  className={[
                    "cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isSelected ? "bg-accent/60" : "hover:bg-muted/40",
                    entry.isReversed
                      ? "line-through text-muted-foreground"
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                    {formatLedgerDate(entry.date)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                    {entry.reference}
                  </td>
                  <td className="px-3 py-2.5">{entry.particulars}</td>
                  <td className="px-3 py-2.5">{entry.purpose}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                    {qtyText}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                    {balanceText}
                  </td>
                  {showValues ? (
                    <>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                        {unitCostText}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                        {valueText}
                      </td>
                    </>
                  ) : null}
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                    {entry.signatureInitials ?? ""}
                  </td>
                </tr>
              );
            })
          )}

          {meta.closingBalance !== null && meta.closingBalance !== undefined ? (
            <tr className="border-y-2 border-foreground/40 bg-muted/20 font-semibold">
              <td className="px-3 py-2.5 font-mono">{closingLabelDate}</td>
              <td className="px-3 py-2.5 font-mono">—</td>
              <td className="px-3 py-2.5">
                Closing Stock as at {closingLabelDate}
              </td>
              <td className="px-3 py-2.5 text-muted-foreground">
                {unitSymbol}
              </td>
              <td className="px-3 py-2.5 text-right font-mono tabular-nums" />
              <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                {formatTrimmedQuantity(meta.closingBalance, {
                  allowZero: true,
                })}
              </td>
              {showValues ? (
                <>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums" />
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums" />
                </>
              ) : null}
              <td className="px-3 py-2.5" />
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
