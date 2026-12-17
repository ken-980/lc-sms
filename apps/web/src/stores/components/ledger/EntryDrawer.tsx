/**
 * @file EntryDrawer.tsx
 * @description Right-side Sheet inspecting a single Stores Ledger entry and linking to its SIV when present.
 */
import { ExternalLink } from "lucide-react";
import { Link } from "react-router";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { LedgerEntry } from "../../types/ledger.types";
import {
  formatGhs,
  formatLedgerDate,
  formatTrimmedQuantity,
} from "./ledger.format";

export interface EntryDrawerProps {
  entry: LedgerEntry | null;
  unitSymbol: string;
  onClose: () => void;
}

/**
 * Displays full audit details for a selected ledger entry in a right-hand sheet drawer.
 */
export function EntryDrawer({ entry, unitSymbol, onClose }: EntryDrawerProps) {
  return (
    <Sheet
      open={Boolean(entry)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        {entry ? (
          <div className="space-y-5 p-1">
            <SheetHeader>
              <SheetTitle className="font-mono text-base">
                {entry.reference || "Ledger Entry"}
              </SheetTitle>
              <SheetDescription>
                {entry.type} &bull; Recorded on {formatLedgerDate(entry.date)}
              </SheetDescription>
            </SheetHeader>

            {entry.isReversed ? (
              <div className="rounded-md border border-destructive/40 bg-destructive/15 p-2.5 text-xs font-medium text-destructive">
                This ledger entry has been reversed.
              </div>
            ) : null}

            <dl className="grid grid-cols-1 gap-3 rounded-md border border-border bg-card p-3.5 text-xs">
              <div>
                <dt className="text-muted-foreground">Document Number</dt>
                <dd className="mt-0.5 font-mono font-semibold text-foreground">
                  {entry.reference || "—"}
                </dd>
              </div>

              <div>
                <dt className="text-muted-foreground">Date</dt>
                <dd className="mt-0.5 font-mono text-foreground">
                  {formatLedgerDate(entry.date)}
                </dd>
              </div>

              <div>
                <dt className="text-muted-foreground">
                  Supplier / Requester (Particulars)
                </dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {entry.particulars || "—"}
                </dd>
              </div>

              <div>
                <dt className="text-muted-foreground">Purpose of Issue</dt>
                <dd className="mt-0.5 text-foreground">
                  {entry.purpose || "—"}
                </dd>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
                <div>
                  <dt className="text-muted-foreground">Quantity In</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-foreground">
                    {formatTrimmedQuantity(entry.quantityIn) || "0"}{" "}
                    {unitSymbol}
                  </dd>
                </div>

                <div>
                  <dt className="text-muted-foreground">Quantity Out</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-foreground">
                    {formatTrimmedQuantity(entry.quantityOut) || "0"}{" "}
                    {unitSymbol}
                  </dd>
                </div>

                <div>
                  <dt className="text-muted-foreground">Movement Quantity</dt>
                  <dd className="mt-0.5 font-mono font-semibold tabular-nums text-foreground">
                    {formatTrimmedQuantity(entry.quantity, { allowZero: true })}{" "}
                    {unitSymbol}
                  </dd>
                </div>

                <div>
                  <dt className="text-muted-foreground">Balance After</dt>
                  <dd className="mt-0.5 font-mono font-semibold tabular-nums text-foreground">
                    {formatTrimmedQuantity(entry.balanceAfter, {
                      allowZero: true,
                    })}{" "}
                    {unitSymbol}
                  </dd>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
                <div>
                  <dt className="text-muted-foreground">Unit Cost</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-foreground">
                    {entry.unitCost !== null ? formatGhs(entry.unitCost) : "—"}
                  </dd>
                </div>

                <div>
                  <dt className="text-muted-foreground">Total Value</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-foreground">
                    {entry.totalValue !== null
                      ? formatGhs(entry.totalValue)
                      : "—"}
                  </dd>
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-3">
                <div>
                  <dt className="text-muted-foreground">Posted By</dt>
                  <dd className="mt-0.5 font-mono text-foreground">
                    {entry.createdById || "—"}
                  </dd>
                </div>

                <div>
                  <dt className="text-muted-foreground">Posted At</dt>
                  <dd className="mt-0.5 font-mono text-foreground">
                    {formatLedgerDate(entry.createdAt)}
                  </dd>
                </div>

                <div>
                  <dt className="text-muted-foreground">Signature</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-foreground">
                    {entry.signatureInitials || "—"}
                  </dd>
                </div>
              </div>
            </dl>

            <div className="rounded-md border border-border bg-muted/40 p-3 text-xs">
              <p className="font-medium text-foreground">Linked Voucher</p>
              {entry.sivId ? (
                <Link
                  to={`/stores/sivs/${encodeURIComponent(entry.sivId)}`}
                  className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-primary hover:underline"
                >
                  <span>Open SIV ({entry.reference || entry.sivId})</span>
                  <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              ) : entry.srvId ? (
                <p className="mt-1 font-mono text-muted-foreground">
                  SRV: {entry.reference || entry.srvId}
                </p>
              ) : (
                <p className="mt-1 text-muted-foreground">
                  No voucher linked to this entry.
                </p>
              )}
            </div>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
