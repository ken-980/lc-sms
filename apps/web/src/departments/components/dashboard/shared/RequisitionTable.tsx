import { Link } from "react-router";
import { FileSpreadsheet, ArrowUpRight } from "lucide-react";
import type { RequisitionRow } from "@/departments/types/department-dashboard.types";
import { DashboardSection } from "./DashboardSection";
import { StatusPill } from "./StatusPill";
import { EmptyState } from "./EmptyState";

export interface RequisitionsTableProps {
  title?: string;
  requisitions: RequisitionRow[];
  seeAllTo?: string;
  compact?: boolean;
  className?: string;
}

export function RequisitionsTable({
  title = "Recent Requisitions",
  requisitions,
  seeAllTo = "/department/requisitions",
  compact = false,
  className,
}: RequisitionsTableProps) {
  return (
    <DashboardSection
      title={title}
      icon={FileSpreadsheet}
      className={className}
      contentClassName="p-0"
      rightSlot={
        <Link
          to={seeAllTo}
          className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          See all
        </Link>
      }
    >
      {requisitions.length === 0 ? (
        <EmptyState
          title="No requisitions yet"
          description="Create a new requisition to start tracking approval and issue progress."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                <th scope="col" className="px-4 py-2.5">
                  Reference
                </th>
                {!compact && (
                  <th scope="col" className="px-4 py-2.5">
                    Summary
                  </th>
                )}
                <th scope="col" className="px-4 py-2.5">
                  Items
                </th>
                <th scope="col" className="px-4 py-2.5">
                  Date
                </th>
                <th scope="col" className="px-4 py-2.5">
                  Status
                </th>
                <th scope="col" className="px-4 py-2.5 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {requisitions.map((req) => (
                <tr
                  key={req.id}
                  className="transition-colors hover:bg-muted/30"
                >
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-foreground">
                    {req.reference}
                  </td>
                  {!compact && (
                    <td className="max-w-57.5 truncate px-4 py-3 text-xs text-foreground">
                      {req.summary}
                    </td>
                  )}
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                    {req.itemCount} {req.itemCount === 1 ? "item" : "items"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                    {req.date}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <StatusPill status={req.status} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <Link
                      to={`/department/requisitions/${req.id}`}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      <span>View</span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashboardSection>
  );
}
