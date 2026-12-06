import { Skeleton } from "@/components/ui/skeleton";
import { DashboardSectionSkeleton } from "./DashboardSectionSkeleton";

export interface RequisitionsTableSkeletonProps {
  rows?: number;
  className?: string;
}

export function RequisitionsTableSkeleton({
  rows = 5,
  className,
}: RequisitionsTableSkeletonProps) {
  return (
    <DashboardSectionSkeleton className={className}>
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-4 border-b border-border pb-3 last:border-b-0 last:pb-0"
          >
            <Skeleton className="h-4 w-24 rounded-md" />
            <Skeleton className="hidden h-3.5 w-40 rounded-md sm:block" />
            <Skeleton className="h-3.5 w-14 rounded-md" />
            <Skeleton className="h-5 w-20 rounded-md" />
            <Skeleton className="h-6 w-12 rounded-md" />
          </div>
        ))}
      </div>
    </DashboardSectionSkeleton>
  );
}
