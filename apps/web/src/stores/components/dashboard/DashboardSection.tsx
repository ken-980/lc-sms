import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DashboardSectionProps {
  title: string;
  icon: LucideIcon;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}

export const DashboardSection = ({
  title,
  icon: Icon,
  rightSlot,
  children,
  className,
  contentClassName,
}: DashboardSectionProps) => {
  return (
    <section
      className={cn("rounded-md border border-border bg-card", className)}
    >
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Icon
            className="h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        </div>

        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </header>

      <div className={cn("p-4", contentClassName)}>{children}</div>
    </section>
  );
};
