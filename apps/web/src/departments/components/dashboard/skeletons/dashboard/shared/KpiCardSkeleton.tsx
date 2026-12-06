import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { KpiIconBadgeSkeleton } from "./KpiIconBadgeSkeleton";

export interface KpiCardSkeletonProps {
  variant?: "compact" | "prominent";
  showSparkline?: boolean;
  className?: string;
}

export function KpiCardSkeleton({
  variant = "compact",
  showSparkline = false,
  className,
}: KpiCardSkeletonProps) {
  const isProminent = variant === "prominent";

  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex flex-col justify-between rounded-md border border-border bg-card",
        isProminent ? "p-5" : "p-4",
        className,
      )}
    >
      <div className="flex items-center gap-2.5">
        <KpiIconBadgeSkeleton size={isProminent ? "md" : "sm"} />
        <Skeleton className="h-3.5 w-28 rounded-md" />
      </div>

      {isProminent && <Skeleton className="mt-2.5 h-3 w-44 rounded-md" />}

      <div
        className={cn(
          "flex items-end justify-between gap-2",
          isProminent ? "mt-5" : "mt-4",
        )}
      >
        <div className="flex items-baseline gap-2">
          <Skeleton
            className={cn("rounded-md", isProminent ? "h-8 w-16" : "h-7 w-11")}
          />
          <Skeleton className="h-3.5 w-10 rounded-md" />
        </div>

        {showSparkline ? (
          <div className="flex h-7 items-end gap-1">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-5 w-1.5 rounded-md" />
            ))}
          </div>
        ) : (
          <Skeleton className="h-3.5 w-16 rounded-md" />
        )}
      </div>
    </div>
  );
}
