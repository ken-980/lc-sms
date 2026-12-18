/**
 * @file ContractsListPage.tsx
 * @description Contracts list with search, status filter, and Senior Storekeeper create action.
 */
import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Link, useRouteLoaderData, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/admin/shared/StatusPill";
import {
  formatGhs,
  formatLedgerDate,
} from "@/stores/components/ledger/ledger.format";
import { fetchContracts } from "../../api/stores.stock.api";
import type { StoresSessionLoaderData } from "../../types/auth.types.stores";
import type { ContractSummary } from "../../types/stock.types";

const SENIOR_ROLES = new Set(["SENIOR_STORE_KEEPER"]);

export function ContractsListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const canCreate = (rootData?.user?.roles ?? []).some((r) =>
    SENIOR_ROLES.has(r),
  );

  const [contracts, setContracts] = useState<ContractSummary[]>([]);
  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [loading, setLoading] = useState(true);
  const status = searchParams.get("status") ?? "";

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchContracts({
      q: searchParams.get("q") ?? undefined,
      status: status || undefined,
    })
      .then((res) => {
        if (active) setContracts(res.items);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [searchParams, status]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams(searchParams);
    if (q.trim()) next.set("q", q.trim());
    else next.delete("q");
    setSearchParams(next);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Contracts
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Track supply contracts, award letters, and delivery progress.
          </p>
        </div>

        {canCreate ? (
          <Link
            to="/storekeeper/contracts/new"
            className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            New Contract
          </Link>
        ) : null}
      </div>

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
            placeholder="Search contract number or supplier..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-9 rounded-md pl-9 text-xs"
          />
        </div>

        <select
          value={status}
          onChange={(e) => {
            const next = new URLSearchParams(searchParams);
            if (e.target.value) next.set("status", e.target.value);
            else next.delete("status");
            setSearchParams(next);
          }}
          className="h-9 rounded-md border border-input bg-background px-3 text-xs"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="CLOSED">Closed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>

        <Button type="submit" size="sm" className="h-9 rounded-md text-xs">
          Filter
        </Button>
      </form>

      <div className="overflow-x-auto rounded-md border border-border bg-card shadow-xs">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/60 font-semibold text-foreground">
              <th scope="col" className="px-3 py-2.5">
                Contract No.
              </th>
              <th scope="col" className="px-3 py-2.5">
                Supplier
              </th>
              <th scope="col" className="px-3 py-2.5">
                Award Date
              </th>
              <th scope="col" className="px-3 py-2.5">
                Status
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                Total Value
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
                  Loading contracts...
                </td>
              </tr>
            ) : contracts.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  No contracts found.
                </td>
              </tr>
            ) : (
              contracts.map((c) => (
                <tr key={c.id} className="hover:bg-muted/40">
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold">
                    {c.contractNumber}
                  </td>
                  <td className="px-3 py-2.5 font-medium">{c.supplierName}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                    {c.awardDate ? formatLedgerDate(c.awardDate) : "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <StatusPill
                      label={c.status}
                      tone={
                        c.status === "ACTIVE"
                          ? "success"
                          : c.status === "CANCELLED"
                            ? "destructive"
                            : "warning"
                      }
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                    {c.totalValue !== undefined ? formatGhs(c.totalValue) : "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    <Link
                      to={`/storekeeper/contracts/${encodeURIComponent(c.id)}`}
                      className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium hover:bg-muted"
                    >
                      View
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
