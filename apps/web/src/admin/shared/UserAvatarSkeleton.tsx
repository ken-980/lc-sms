/**
 * @file UserAvatarSkeleton.tsx
 * @description Circular skeleton matching UserAvatar dimensions.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface UserAvatarSkeletonProps {
  size?: "sm" | "md";
  className?: string;
}

/**
 * Renders a circular placeholder matching UserAvatar.
 */
export function UserAvatarSkeleton({
  size = "sm",
  className,
}: UserAvatarSkeletonProps) {
  return (
    <Skeleton
      aria-hidden="true"
      className={cn(
        "shrink-0 rounded-full",
        size === "sm" ? "h-7 w-7" : "h-9 w-9",
        className,
      )}
    />
  );
}
