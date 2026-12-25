/**
 * @file SrvVerificationQueuePage.tsx
 * @description Verification queue for Senior Storekeeper (and Stock Control for senior-recorded receipts).
 */
import { useCallback, useEffect, useState } from "react";
import { Clock, RefreshCw } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/stores/components/dashboard/StatusPill";
import {
  formatGhs,
  formatLedgerDate,
} from "@/stores/components/ledger/ledger.format";
import { fetchSrvs } from "../../api/stores.srv.api";
import type { SrvSummary } from "../../types/srv.types";

function formatWaitingTime(isoDate: string): string {
  const created = new Date(isoDate).getTime();
  if (Number.isNaN(created)) return "—";
  const diffMins = Math.max(0, Math.floor((Date.now() - created) / 60_000));
  if (diffMins < 60) return `${diffMins}m waiting`;
  const hours = Math.floor(diffMins / 60);
  if (hours < 24) return `${hours}h ${diffMins % 60}m waiting`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h waiting`;
}

/**
 * Renders `/storekeeper/receipts/verification`.
 */
export function SrvVerificationQueuePage() {
  const [rows, setRows] = useState<SrvSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function toTimestamp(isoDate: string | null | undefined): number {
    if (!isoDate) return 0;
    const parsed = new Date(isoDate).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSrvs({
        status: "PENDING_VERIFICATION",
        scope: "station",
        pageSize: 100,
      });
      // Oldest first for FIFO verification; missing/invalid dates sort to the front.
      const sorted = [...res.items].sort(
        (a, b) => toTimestamp(a.createdAt) - toTimestamp(b.createdAt),
      );
      setRows(sorted);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load verification queue.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  function formatSrvSource(
    source: SrvSummary["source"] | string | null | undefined,
  ): string {
    const normalized = (source ?? "").trim();
    if (!normalized) return "Unknown";
    if (normalized === "OPENING_BALANCE") return "Opening balance";
    return normalized
      .toLowerCase()
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            SRV Verification Queue
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Pending receipts and opening balances, oldest first.
          </p>
        </div>

        <Button
          onClick={() => void load()}
          size="sm"
          type="button"
          variant="outline"
          className="h-9 rounded-md text-xs"
        >
          <RefreshCw aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-md border border-border bg-card shadow-xs">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/60 font-semibold text-foreground">
              <th scope="col" className="px-3 py-2.5">
                SRV No.
              </th>
              <th scope="col" className="px-3 py-2.5">
                Source
              </th>
              <th scope="col" className="px-3 py-2.5">
                Recorder
              </th>
              <th scope="col" className="px-3 py-2.5">
                Receipt Date
              </th>
              <th scope="col" className="px-3 py-2.5">
                Waiting
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                Value
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                Review
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  Loading queue...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  No receipts waiting for verification.
                </td>
              </tr>
            ) : (
              rows.map((srv) => (
                <tr key={srv.id} className="hover:bg-muted/40">
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold">
                    {srv.srvNumber || "DRAFT"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <StatusPill
                      label={formatSrvSource(
                        srv.source ??
                          (srv as SrvSummary & { entrySource?: string })
                            .entrySource,
                      )}
                      tone="info"
                    />
                  </td>
                  <td className="px-3 py-2.5">{srv.createdByName ?? "—"}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                    {formatLedgerDate(srv.receiptDate)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                      {formatWaitingTime(srv.createdAt)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                    {srv.totalValue !== undefined
                      ? formatGhs(srv.totalValue)
                      : "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    <Link
                      className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                      to={`/storekeeper/receipts/verification/${encodeURIComponent(srv.id)}`}
                    >
                      Review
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
