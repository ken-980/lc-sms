import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface KpiIconBadgeSkeletonProps {
  size?: "sm" | "md";
  className?: string;
}

export const KpiIconBadgeSkeleton = ({
  size = "sm",
  className,
}: KpiIconBadgeSkeletonProps) => {
  return (
    <Skeleton
      className={cn(
        "shrink-0 rounded-full",
        size === "sm" ? "h-8 w-8" : "h-10 w-10",
        className,
      )}
    />
  );
};
