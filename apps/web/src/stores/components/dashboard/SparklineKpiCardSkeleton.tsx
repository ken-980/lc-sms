import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { KpiIconBadgeSkeleton } from "./KpiIconBadgeSkeleton";

export interface SparklineKpiCardSkeletonProps {
  className?: string;
}

export const SparklineKpiCardSkeleton = ({
  className,
}: SparklineKpiCardSkeletonProps) => {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex flex-col justify-between rounded-md border border-border bg-card p-4",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <KpiIconBadgeSkeleton size="sm" />
          <Skeleton className="h-3.5 w-28 rounded-md" />
        </div>
        <Skeleton className="h-3.5 w-10 rounded-md" />
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="space-y-1">
          <Skeleton className="h-7 w-12 rounded-md" />
          <Skeleton className="h-3 w-14 rounded-md" />
        </div>
        <div className="flex h-8 items-end gap-1">
          <Skeleton className="h-4 w-1.5 rounded-md" />
          <Skeleton className="h-5 w-1.5 rounded-md" />
          <Skeleton className="h-3.5 w-1.5 rounded-md" />
          <Skeleton className="h-6 w-1.5 rounded-md" />
          <Skeleton className="h-5 w-1.5 rounded-md" />
          <Skeleton className="h-7 w-1.5 rounded-md" />
          <Skeleton className="h-8 w-1.5 rounded-md" />
        </div>
      </div>
    </div>
  );
};
