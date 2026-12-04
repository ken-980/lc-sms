import { Skeleton } from "@/components/ui/skeleton";
import { DashboardSectionSkeleton } from "./DashboardSectionSkeleton";

export interface FulfilmentBarChartSkeletonProps {
  className?: string;
}

export const FulfilmentBarChartSkeleton = ({
  className,
}: FulfilmentBarChartSkeletonProps) => {
  return (
    <DashboardSectionSkeleton className={className}>
      <div className="space-y-2 pt-5">
        <div className="flex h-40 items-end justify-between gap-2.5 border-b border-border pb-2">
          <Skeleton className="h-16 flex-1 rounded-md" />
          <Skeleton className="h-12 flex-1 rounded-md" />
          <Skeleton className="h-24 flex-1 rounded-md" />
          <Skeleton className="h-28 flex-1 rounded-md" />
          <Skeleton className="h-20 flex-1 rounded-md" />
          <Skeleton className="h-36 flex-1 rounded-md" />
          <Skeleton className="h-28 flex-1 rounded-md" />
        </div>
        <div className="flex justify-between gap-2.5">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-3 flex-1 rounded-md" />
          ))}
        </div>
      </div>
    </DashboardSectionSkeleton>
  );
};
