/**
 * @file KpiCardSkeleton.tsx
 * @description Dimension-matched loading skeleton for KpiCard.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { KpiIconBadgeSkeleton } from "./KpiIconBadgeSkeleton";

export interface KpiCardSkeletonProps {
  className?: string;
}

/**
 * Renders a skeleton matching KpiCard dimensions.
 */
export function KpiCardSkeleton({ className }: KpiCardSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex flex-col justify-between rounded-md border border-border bg-card p-4 shadow-xs",
        className,
      )}
    >
      <div className="flex items-center gap-2.5">
        <KpiIconBadgeSkeleton size="sm" />
        <Skeleton className="h-4 w-28 rounded-md" />
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-2">
        <Skeleton className="h-7 w-16 rounded-md" />
        <Skeleton className="h-5 w-14 rounded-md" />
      </div>

      <div className="mt-2 flex justify-end">
        <Skeleton className="h-4 w-24 rounded-md" />
      </div>
    </div>
  );
}
