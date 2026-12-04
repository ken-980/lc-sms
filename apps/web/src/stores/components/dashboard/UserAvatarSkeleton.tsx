import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface UserAvatarSkeletonProps {
  className?: string;
}

export const UserAvatarSkeleton = ({ className }: UserAvatarSkeletonProps) => {
  return (
    <Skeleton className={cn("h-7 w-7 shrink-0 rounded-full", className)} />
  );
};
