import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { KpiIconBadgeSkeleton } from "./KpiIconBadgeSkeleton";

export interface KpiCardSkeletonProps {
  className?: string;
}

export const KpiCardSkeleton = ({ className }: KpiCardSkeletonProps) => {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex flex-col justify-between rounded-md border border-border bg-card p-4",
        className,
      )}
    >
      <div className="flex items-center gap-2.5">
        <KpiIconBadgeSkeleton size="sm" />
        <Skeleton className="h-3.5 w-24 rounded-md" />
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <Skeleton className="h-7 w-11 rounded-md" />
          <Skeleton className="h-3.5 w-10 rounded-md" />
        </div>
        <Skeleton className="h-3.5 w-16 rounded-md" />
      </div>
    </div>
  );
};
