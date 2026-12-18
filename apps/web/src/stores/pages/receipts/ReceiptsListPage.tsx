/**
 * @file ReceiptsListPage.tsx
 * @description Receipts (SRV) list with search, status/source/date filters, draft resume, and role scoping.
 */
import { useCallback, useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Link, useRouteLoaderData, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/admin/shared/StatusPill";
import {
  formatGhs,
  formatLedgerDate,
} from "@/stores/components/ledger/ledger.format";
import { fetchSrvs } from "../../api/stores.srv.api";
import type { StoresSessionLoaderData } from "../../types/auth.types.stores";
import type { SrvSummary } from "../../types/srv.types";

const SENIOR_ROLES = new Set(["SENIOR_STORE_KEEPER"]);
const READ_ONLY_ROLES = new Set(["ACCOUNTS_OFFICER", "INTERNAL_AUDITOR"]);

function statusTone(
  status: string,
): "success" | "warning" | "destructive" | "info" {
  if (status === "POSTED") return "success";
  if (status === "PENDING_VERIFICATION" || status === "RETURNED")
    return "warning";
  if (status === "CANCELLED") return "destructive";
  return "info";
}

/**
 * Renders `/storekeeper/receipts`.
 */
export function ReceiptsListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const roles = rootData?.user?.roles ?? [];
  const isSenior = roles.some((r) => SENIOR_ROLES.has(r));
  const isReadOnly =
    roles.some((r) => READ_ONLY_ROLES.has(r)) &&
    !roles.some((r) => r === "STORE_KEEPER" || r === "SENIOR_STORE_KEEPER");

  const [rows, setRows] = useState<SrvSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const status = searchParams.get("status") ?? "";
  const source = searchParams.get("source") ?? "";
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSrvs({
        q: searchParams.get("q") ?? undefined,
        status: status || undefined,
        source: source || undefined,
        from: from || undefined,
        to: to || undefined,
        scope: isSenior ? "station" : "mine",
      });
      setRows(res.items);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load receipts.");
    } finally {
      setLoading(false);
    }
  }, [searchParams, status, source, from, to, isSenior]);

  useEffect(() => {
    void load();
  }, [load]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Receipts (SRV)
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {isSenior
              ? "All station Store Receipt Vouchers."
              : "Your Store Receipt Vouchers and resumable drafts."}
          </p>
        </div>

        {!isReadOnly ? (
          <Link
            to="/storekeeper/receipts/new"
            className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            New Receipt
          </Link>
        ) : null}
      </div>

      {/* Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setParam("q", q.trim());
        }}
        className="grid grid-cols-1 gap-3 rounded-md border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-6"
      >
        <div className="relative lg:col-span-2">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
          />
          <Input
            placeholder="SRV no., supplier, or invoice..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-9 rounded-md pl-9 text-xs"
          />
        </div>

        <select
          value={status}
          onChange={(e) => setParam("status", e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-xs"
        >
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="PENDING_VERIFICATION">Pending verification</option>
          <option value="RETURNED">Returned</option>
          <option value="POSTED">Posted</option>
          <option value="CANCELLED">Cancelled</option>
        </select>

        <select
          value={source}
          onChange={(e) => setParam("source", e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-xs"
        >
          <option value="">All sources</option>
          <option value="CONTRACT_DELIVERY">Contract delivery</option>
          <option value="RETURN">Return</option>
          <option value="TRANSFER_IN">Transfer in</option>
          <option value="DONATION">Donation</option>
          <option value="OPENING_BALANCE">Opening balance</option>
          <option value="OTHER">Other</option>
        </select>

        <Input
          type="date"
          value={from}
          onChange={(e) => setParam("from", e.target.value)}
          className="h-9 rounded-md text-xs"
        />

        <div className="flex gap-2">
          <Input
            type="date"
            value={to}
            onChange={(e) => setParam("to", e.target.value)}
            className="h-9 rounded-md text-xs"
          />
          <Button type="submit" size="sm" className="h-9 rounded-md text-xs">
            Go
          </Button>
        </div>
      </form>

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
                Date
              </th>
              <th scope="col" className="px-3 py-2.5">
                Source
              </th>
              <th scope="col" className="px-3 py-2.5">
                Supplier / Invoice
              </th>
              <th scope="col" className="px-3 py-2.5">
                Status
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                Value
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                Action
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
                  Loading receipts...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  No receipts found.
                </td>
              </tr>
            ) : (
              rows.map((srv) => (
                <tr key={srv.id} className="hover:bg-muted/40">
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold">
                    {srv.srvNumber || "DRAFT"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                    {formatLedgerDate(srv.receiptDate)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    {srv.source}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium">{srv.supplierName ?? "—"}</div>
                    {srv.invoiceNumber ? (
                      <div className="font-mono text-[11px] text-muted-foreground">
                        Inv: {srv.invoiceNumber}
                      </div>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <StatusPill
                      label={srv.status}
                      tone={statusTone(srv.status)}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                    {srv.totalValue !== undefined
                      ? formatGhs(srv.totalValue)
                      : "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right space-x-2">
                    {srv.status === "DRAFT" || srv.status === "RETURNED" ? (
                      <Link
                        to={`/storekeeper/receipts/new?draftId=${encodeURIComponent(srv.id)}`}
                        className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium hover:bg-muted"
                      >
                        Resume
                      </Link>
                    ) : null}
                    <Link
                      to={`/storekeeper/receipts/${encodeURIComponent(srv.id)}`}
                      className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium hover:bg-muted"
                    >
                      Open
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
