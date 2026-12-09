/**
 * @file EmptyState.tsx
 * @description Shared empty state placeholder for tables and lists with zero items.
 */

import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  title: string;
  description: string;
  className?: string;
}

/**
 * Renders a neutral empty state box using rounded-md borders.
 */
export function EmptyState({ title, description, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-md border border-dashed border-border bg-muted/20 px-4 py-8 text-center",
        className,
      )}
    >
      <Inbox aria-hidden="true" className="h-5 w-5 text-muted-foreground" />
      <p className="mt-2 text-xs font-semibold text-foreground">{title}</p>
      <p className="mt-1 max-w-xs text-xs text-muted-foreground">
        {description}
      </p>
    </div>
  );
}
