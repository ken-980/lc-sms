/**
 * @file SivIssuesListPage.tsx
 * @description Station Store Issue Vouchers (SIV) list view (`/storekeeper/requisitions/issues`).
 * Supports filtering by status and navigating into SIV processing or countersignature.
 */
import React, { useState } from "react";
import { useLoaderData, useSearchParams, Link } from "react-router";
import { FileText, Search, ArrowRight, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const STATUS_FILTERS = [
  { label: "All SIVs", value: "" },
  { label: "Drafts", value: "DRAFT" },
  { label: "Pending Countersignature", value: "PENDING_COUNTERSIGNATURE" },
  { label: "Awaiting Collection", value: "ISSUED_AWAITING_COLLECTION" },
  { label: "Collected", value: "COLLECTED" },
  { label: "Cancelled", value: "CANCELLED" },
];

const STATUS_BADGE: Record<string, string> = {
  DRAFT: "bg-amber-500/10 text-amber-700 border-amber-500/30",
  PENDING_COUNTERSIGNATURE: "bg-blue-500/10 text-blue-700 border-blue-500/30",
  ISSUED_AWAITING_COLLECTION:
    "bg-indigo-500/10 text-indigo-700 border-indigo-500/30",
  COLLECTED: "bg-emerald-600/15 text-emerald-800 border-emerald-600/30",
  CANCELLED: "bg-destructive/10 text-destructive border-destructive/30",
};

export const SivIssuesListPage: React.FC = () => {
  const { sivs } = useLoaderData() as { sivs: any[] };
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");

  const activeStatus = searchParams.get("status") ?? "";

  const filtered = (sivs ?? []).filter((siv) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      siv.sivNumber?.toLowerCase().includes(q) ||
      siv.requisition?.requisitionNumber?.toLowerCase().includes(q) ||
      siv.requisition?.department?.name?.toLowerCase().includes(q) ||
      siv.issuedBy?.fullName?.toLowerCase().includes(q)
    );
  });

  const handleFilterChange = (statusValue: string) => {
    if (statusValue) {
      setSearchParams({ status: statusValue });
    } else {
      setSearchParams({});
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            Store Issue Vouchers (SIV)
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage draft vouchers, countersign pending issues, and track item
            collections
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search SIV #, req #, department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 rounded-md"
          />
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((tab) => {
          const isActive = activeStatus === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => handleFilterChange(tab.value)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                isActive
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Table */}
      <div className="bg-card border border-border rounded-md overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <FileText className="h-8 w-8 text-muted-foreground mx-auto" />
            <h2 className="text-sm font-semibold text-foreground">
              No Store Issue Vouchers Found
            </h2>
            <p className="text-xs text-muted-foreground">
              Start processing a requisition from the Verification Queue to
              generate an SIV.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-muted-foreground text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-3">SIV Number</th>
                  <th className="text-left px-4 py-3">Requisition</th>
                  <th className="text-left px-4 py-3">Department</th>
                  <th className="text-left px-4 py-3">Issued By</th>
                  <th className="text-center px-4 py-3">Lines</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((siv) => (
                  <tr key={siv.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-foreground">
                      {siv.sivNumber ?? "UNASSIGNED DRAFT"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs text-foreground">
                        {siv.requisition?.requisitionNumber}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {siv.requisition?.requestedBy?.fullName}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-foreground">
                      {siv.requisition?.department?.name}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {siv.issuedBy?.fullName}
                    </td>
                    <td className="px-4 py-3 text-center text-xs font-medium">
                      {siv.items?.length ?? 0}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-full border ${
                          STATUS_BADGE[siv.status] ??
                          "bg-muted text-foreground border-border"
                        }`}
                      >
                        {siv.status === "PENDING_COUNTERSIGNATURE" && (
                          <ShieldAlert className="h-3 w-3" />
                        )}
                        {siv.status.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-md"
                      >
                        <Link to={`/storekeeper/requisitions/issues/${siv.id}`}>
                          {siv.status === "DRAFT"
                            ? "Process"
                            : siv.status === "PENDING_COUNTERSIGNATURE"
                              ? "Review & Sign"
                              : "View"}
                          <ArrowRight className="h-3.5 w-3.5 ml-1" />
                        </Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
