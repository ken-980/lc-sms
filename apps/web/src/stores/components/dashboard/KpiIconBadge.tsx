import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface KpiIconBadgeProps {
  icon: LucideIcon;
  size?: "sm" | "md";
  className?: string;
}

export const KpiIconBadge = ({
  icon: Icon,
  size = "sm",
  className,
}: KpiIconBadgeProps) => {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-amber-300 text-zinc-950 dark:bg-amber-400 dark:text-zinc-950",
        size === "sm" ? "h-8 w-8" : "h-10 w-10",
        className,
      )}
    >
      <Icon className={cn(size === "sm" ? "h-4 w-4" : "h-5 w-5")} />
    </span>
  );
};
