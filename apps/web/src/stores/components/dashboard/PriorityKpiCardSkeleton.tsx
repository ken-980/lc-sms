import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { KpiIconBadgeSkeleton } from "./KpiIconBadgeSkeleton";

export interface PriorityKpiCardSkeletonProps {
  className?: string;
}

export const PriorityKpiCardSkeleton = ({
  className,
}: PriorityKpiCardSkeletonProps) => {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex flex-col justify-between rounded-md border border-border bg-card p-5",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <KpiIconBadgeSkeleton size="md" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-36 rounded-md" />
            <Skeleton className="h-3 w-48 rounded-md" />
          </div>
        </div>
        <Skeleton className="h-7 w-24 rounded-md" />
      </div>

      <div className="mt-5 flex items-baseline justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <Skeleton className="h-9 w-14 rounded-md" />
          <Skeleton className="h-4 w-12 rounded-md" />
        </div>
        <Skeleton className="h-3.5 w-16 rounded-md" />
      </div>

      <div className="mt-4 space-y-1.5">
        <Skeleton className="h-2.5 w-full rounded-md" />
        <Skeleton className="h-3 w-32 rounded-md" />
      </div>
    </div>
  );
};
