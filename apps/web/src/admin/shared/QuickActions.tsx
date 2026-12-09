/**
 * @file QuickActions.tsx
 * @description Action buttons and navigation links for common administrative workflows.
 */

import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { QuickActionItem } from "../types/admin-dashboard.types";

export interface QuickActionsProps {
  actions: QuickActionItem[];
  className?: string;
}

/**
 * Renders a list of quick actions; dangerous/privileged actions remain inert buttons for now.
 */
export function QuickActions({ actions, className }: QuickActionsProps) {
  return (
    <div className={cn("grid grid-cols-1 gap-2 sm:grid-cols-2", className)}>
      {actions.map((action) => {
        if (action.to) {
          return (
            <Link
              key={action.id}
              to={action.to}
              className="flex flex-col items-start rounded-md border border-border bg-background p-3 text-left transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="text-xs font-semibold text-foreground">
                {action.label}
              </span>
              <span className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                {action.description}
              </span>
            </Link>
          );
        }

        return (
          <Button
            key={action.id}
            type="button"
            variant={action.destructive ? "destructive" : "outline"}
            className="h-auto flex-col items-start justify-start rounded-md p-3 text-left"
          >
            <span className="text-xs font-semibold">{action.label}</span>
            <span className="mt-0.5 line-clamp-1 text-[11px] font-normal opacity-80">
              {action.description}
            </span>
          </Button>
        );
      })}
    </div>
  );
}
