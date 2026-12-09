/**
 * @file PriorityKpiCardSkeleton.tsx
 * @description Dimension-matched loading skeleton for PriorityKpiCard.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { KpiIconBadgeSkeleton } from "./KpiIconBadgeSkeleton";

export interface PriorityKpiCardSkeletonProps {
  className?: string;
}

/**
 * Renders a skeleton matching PriorityKpiCard dimensions.
 */
export function PriorityKpiCardSkeleton({
  className,
}: PriorityKpiCardSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex flex-col justify-between rounded-md border border-border bg-card p-5 shadow-xs",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <KpiIconBadgeSkeleton size="md" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-36 rounded-md" />
            <Skeleton className="h-3 w-28 rounded-md" />
          </div>
        </div>
        <Skeleton className="h-7 w-20 rounded-md" />
      </div>

      <div className="mt-5 flex items-baseline justify-between gap-3">
        <Skeleton className="h-8 w-16 rounded-md" />
        <Skeleton className="h-5 w-14 rounded-md" />
      </div>

      <div className="mt-4 space-y-1.5">
        <Skeleton className="h-2 w-full rounded-md" />
        <div className="flex justify-end">
          <Skeleton className="h-3 w-16 rounded-md" />
        </div>
      </div>
    </div>
  );
}
