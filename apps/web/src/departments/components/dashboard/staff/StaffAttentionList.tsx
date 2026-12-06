import { Link } from "react-router";
import { AlertCircle, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StaffAttentionItem } from "@/departments/types/department-dashboard.types";
import { DashboardSection } from "../shared/DashboardSection";
import { EmptyState } from "../shared/EmptyState";

export interface StaffAttentionListProps {
  items: StaffAttentionItem[];
  className?: string;
}

export function StaffAttentionList({
  items,
  className,
}: StaffAttentionListProps) {
  return (
    <DashboardSection
      title="Needs Your Attention"
      icon={AlertCircle}
      className={className}
      rightSlot={
        items.length > 0 ? (
          <span className="rounded-md bg-destructive/15 px-2 py-0.5 text-xs font-medium text-destructive">
            {items.length} {items.length === 1 ? "item" : "items"}
          </span>
        ) : undefined
      }
    >
      {items.length === 0 ? (
        <EmptyState
          title="All caught up"
          description="You have no rejected requisitions or unsubmitted drafts."
        />
      ) : (
        <ul className="space-y-2.5">
          {items.map((item) => {
            const isRejected = item.kind === "REJECTED";
            return (
              <li key={item.id}>
                <Link
                  to={item.to}
                  className={cn(
                    "block rounded-md border p-3 transition-colors",
                    isRejected
                      ? "border-destructive/35 bg-destructive/3 hover:border-destructive/65"
                      : "border-border bg-background hover:border-foreground/25",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {item.reference}
                      </span>
                      <span
                        className={cn(
                          "rounded-md px-2 py-0.5 text-[11px] font-medium",
                          isRejected
                            ? "bg-destructive/15 text-destructive"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {isRejected ? "Rejected" : "Draft"}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground">
                      <span>{isRejected ? "Revise" : "Continue"}</span>
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs font-medium text-foreground">
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.note}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardSection>
  );
}
