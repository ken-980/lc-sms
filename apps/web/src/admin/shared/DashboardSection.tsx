/**
 * @file DashboardSection.tsx
 * @description Section container with header icon, title, optional right-aligned slot, and body.
 */

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DashboardSectionProps {
  title: string;
  icon: LucideIcon;
  rightSlot?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

/**
 * Renders a bordered dashboard section card with a consistent header bar.
 */
export function DashboardSection({
  title,
  icon: Icon,
  rightSlot,
  children,
  className,
  bodyClassName,
}: DashboardSectionProps) {
  return (
    <section
      className={cn(
        "flex flex-col rounded-md border border-border bg-card text-card-foreground shadow-xs",
        className,
      )}
    >
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <Icon
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-muted-foreground"
          />
          <h2 className="truncate text-sm font-semibold text-foreground">
            {title}
          </h2>
        </div>
        {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
      </header>
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}
