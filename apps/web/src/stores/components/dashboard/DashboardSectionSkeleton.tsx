import * as React from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface DashboardSectionSkeletonProps {
  hasRightSlot?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const DashboardSectionSkeleton = ({
  hasRightSlot = true,
  children,
  className,
}: DashboardSectionSkeletonProps) => {
  return (
    <div
      aria-hidden="true"
      className={cn("rounded-md border border-border bg-card", className)}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-4 rounded-md" />
          <Skeleton className="h-4 w-36 rounded-md" />
        </div>
        {hasRightSlot && <Skeleton className="h-4 w-16 rounded-md" />}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
};
