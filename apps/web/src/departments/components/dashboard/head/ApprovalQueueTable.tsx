import { Link } from "react-router";
import { ClipboardCheck, ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ApprovalQueueRow } from "@/departments/types/department-dashboard.types";
import { DashboardSection } from "../shared/DashboardSection";
import { UserAvatar } from "../shared/UserAvatar";
import { EmptyState } from "../shared/EmptyState";

export interface ApprovalQueueTableProps {
  items: ApprovalQueueRow[];
  seeAllTo?: string;
  className?: string;
}

export function ApprovalQueueTable({
  items,
  seeAllTo = "/department/requisitions/approvals",
  className,
}: ApprovalQueueTableProps) {
  // Sort oldest first (`ageHours` descending)
  const sortedItems = [...items].sort((a, b) => b.ageHours - a.ageHours);

  return (
    <DashboardSection
      title="Approval Queue"
      icon={ClipboardCheck}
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
      {sortedItems.length === 0 ? (
        <EmptyState
          title="No requisitions awaiting approval"
          description="All staff requisitions for your department have been reviewed."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                <th scope="col" className="px-4 py-2.5">
                  Requester
                </th>
                <th scope="col" className="px-4 py-2.5">
                  Reference
                </th>
                <th scope="col" className="px-4 py-2.5">
                  Items
                </th>
                <th scope="col" className="px-4 py-2.5">
                  Submitted
                </th>
                <th scope="col" className="px-4 py-2.5 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sortedItems.map((item) => {
                const isOverdue = item.ageHours >= 72;
                return (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          name={item.requester.name}
                          avatarUrl={item.requester.avatarUrl}
                        />
                        <div className="leading-tight">
                          <span className="block text-xs font-medium text-foreground">
                            {item.requester.name}
                          </span>
                          <span className="block text-[11px] text-muted-foreground">
                            {item.requester.roleTitle}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block font-mono text-xs font-medium text-foreground">
                        {item.reference}
                      </span>
                      <span className="line-clamp-1 max-w-[200px] text-[11px] text-muted-foreground">
                        {item.summary}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-foreground">
                      {item.itemCount} {item.itemCount === 1 ? "item" : "items"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="block text-xs text-foreground">
                        {item.submittedDate}
                      </span>
                      <span
                        className={cn(
                          "inline-block rounded-md px-1.5 py-0.5 text-[11px] font-medium",
                          isOverdue
                            ? "bg-warning/20 text-warning-foreground dark:text-warning"
                            : "text-muted-foreground",
                        )}
                      >
                        {item.ageLabel}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <Link
                        to={item.to}
                        className={cn(
                          buttonVariants({ variant: "outline", size: "sm" }),
                          "h-7 gap-1 rounded-md px-2.5 text-xs",
                        )}
                      >
                        <span>Review</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </DashboardSection>
  );
}
