/**
 * @file KpiIconBadgeSkeleton.tsx
 * @description Circular skeleton matching KpiIconBadge dimensions.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface KpiIconBadgeSkeletonProps {
  size?: "sm" | "md";
  className?: string;
}

/**
 * Renders a circular placeholder matching KpiIconBadge.
 */
export function KpiIconBadgeSkeleton({
  size = "sm",
  className,
}: KpiIconBadgeSkeletonProps) {
  return (
    <Skeleton
      aria-hidden="true"
      className={cn(
        "shrink-0 rounded-full",
        size === "sm" ? "h-8 w-8" : "h-10 w-10",
        className,
      )}
    />
  );
}
