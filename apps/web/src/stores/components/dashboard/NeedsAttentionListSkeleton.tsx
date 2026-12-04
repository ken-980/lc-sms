import { Skeleton } from "@/components/ui/skeleton";
import { DashboardSectionSkeleton } from "./DashboardSectionSkeleton";

export interface NeedsAttentionListSkeletonProps {
  rows?: number;
  className?: string;
}

export const NeedsAttentionListSkeleton = ({
  rows = 4,
  className,
}: NeedsAttentionListSkeletonProps) => {
  return (
    <DashboardSectionSkeleton className={className}>
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-b-0 last:pb-0"
          >
            <div className="space-y-1">
              <Skeleton className="h-3.5 w-32 rounded-md" />
              <Skeleton className="h-3 w-24 rounded-md" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-3.5 w-10 rounded-md" />
              <Skeleton className="h-5 w-16 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </DashboardSectionSkeleton>
  );
};
