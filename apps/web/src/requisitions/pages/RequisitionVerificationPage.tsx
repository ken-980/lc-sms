/**
 * @file RequisitionVerificationPage.tsx
 * @description Storekeeper incoming verification queue (`/storekeeper/requisitions/verification`).
 * Displays posted department requisitions, previews live stock availability per line,
 * and starts SIV processing.
 */
import React, { useState } from "react";
import { useLoaderData, useFetcher, Link } from "react-router";
import {
  Play,
  ExternalLink,
  Search,
  ClipboardList,
  CheckCircle2,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const RequisitionVerificationPage: React.FC = () => {
  const { queue } = useLoaderData() as { queue: any[] };
  const fetcher = useFetcher();
  const [search, setSearch] = useState("");
  const [activeReqId, setActiveReqId] = useState<string | null>(null);

  const filtered = (queue ?? []).filter((req) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      req.requisitionNumber?.toLowerCase().includes(q) ||
      req.department?.name?.toLowerCase().includes(q) ||
      req.requestedBy?.fullName?.toLowerCase().includes(q) ||
      req.purpose?.toLowerCase().includes(q)
    );
  });

  const handleStartProcessing = (requisitionId: string) => {
    setActiveReqId(requisitionId);
    fetcher.submit({ requisitionId } as any, {
      method: "POST",
      encType: "application/json",
    });
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            Requisition Verification Queue
          </h1>
          <p className="text-sm text-muted-foreground">
            Posted department requisitions awaiting stock verification and SIV
            generation
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search req #, department, staff..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 rounded-md"
          />
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="bg-card border border-border rounded-md p-12 text-center space-y-2">
          <ClipboardList className="h-8 w-8 text-muted-foreground mx-auto" />
          <h2 className="text-sm font-semibold text-foreground">
            No Requisitions Awaiting Verification
          </h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {search
              ? "No posted requisitions match your search filter."
              : "All posted department requisitions at your station have been processed."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((req) => {
            const isLocked = Boolean(req.processingStartedAt && req.siv?.id);
            const isStarting =
              fetcher.state !== "idle" && activeReqId === req.id;

            // Compute stock readiness across requested lines
            let allInStock = true;
            for (const line of req.items ?? []) {
              const folio = line.item?.folios?.[0];
              const bal = folio ? Number(folio.balance) : 0;
              if (bal < Number(line.quantityRequested)) {
                allInStock = false;
                break;
              }
            }

            return (
              <div
                key={req.id}
                className="bg-card border border-border rounded-md p-5 space-y-4"
              >
                {/* Card Top Row */}
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-sm font-semibold text-foreground">
                        {req.requisitionNumber}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-700 border border-blue-500/30 font-medium">
                        {req.department?.name} ({req.department?.code})
                      </span>
                      {allInStock ? (
                        <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 border border-emerald-500/30">
                          <CheckCircle2 className="h-3 w-3" />
                          Full Stock Available
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 border border-amber-500/30">
                          <AlertTriangle className="h-3 w-3" />
                          Partial / Zero Stock on Items
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-foreground">{req.purpose}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground pt-0.5">
                      <span>
                        Requested by{" "}
                        <strong className="font-medium text-foreground">
                          {req.requestedBy?.fullName}
                        </strong>
                      </span>
                      {req.approvedBy && (
                        <span>
                          Approved by{" "}
                          <strong className="font-medium text-foreground">
                            {req.approvedBy.fullName}
                          </strong>
                        </span>
                      )}
                      {req.postedToStoresAt && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Posted{" "}
                          {new Date(req.postedToStoresAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Action Button */}
                  <div className="shrink-0">
                    {isLocked ? (
                      <Button variant="outline" className="rounded-md">
                        <Link
                          to={`/storekeeper/requisitions/issues/${req.siv.id}`}
                        >
                          <ExternalLink className="h-4 w-4 mr-1.5" />
                          Resume SIV (
                          {req.processingStartedBy?.fullName ?? "In Progress"})
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        disabled={fetcher.state !== "idle"}
                        onClick={() => handleStartProcessing(req.id)}
                        className="rounded-md bg-primary text-primary-foreground"
                      >
                        <Play className="h-4 w-4 mr-1.5" />
                        {isStarting ? "Creating SIV..." : "Start Processing"}
                      </Button>
                    )}
                  </div>
                </div>

                {/* Compact Item Stock Preview Table */}
                <div className="overflow-x-auto border border-border rounded-md">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 text-muted-foreground uppercase">
                      <tr>
                        <th className="text-left px-3 py-2">Item</th>
                        <th className="text-left px-3 py-2">Folio</th>
                        <th className="text-right px-3 py-2">Requested</th>
                        <th className="text-right px-3 py-2">
                          Station Balance
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {req.items?.map((line: any) => {
                        const folio = line.item?.folios?.[0];
                        const balance = folio ? Number(folio.balance) : 0;
                        const requested = Number(line.quantityRequested);
                        return (
                          <tr key={line.id}>
                            <td className="px-3 py-2 font-medium text-foreground">
                              {line.item?.name}{" "}
                              <span className="font-mono text-muted-foreground">
                                ({line.item?.code})
                              </span>
                            </td>
                            <td className="px-3 py-2 font-mono text-muted-foreground">
                              {folio?.folioNumber ?? "—"}
                            </td>
                            <td className="px-3 py-2 text-right font-medium">
                              {requested} {line.unitOfMeasure?.code}
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-mono font-semibold ${
                                balance < requested
                                  ? "text-amber-600"
                                  : "text-emerald-600"
                              }`}
                            >
                              {balance} {line.unitOfMeasure?.code}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
