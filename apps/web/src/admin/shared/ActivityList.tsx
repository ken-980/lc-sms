/**
 * @file ActivityList.tsx
 * @description Feed list for recent user activity or privileged administrative actions.
 */

import { cn } from "@/lib/utils";
import type { ActivityFeedEntry } from "../types/admin-dashboard.types";
import { EmptyState } from "./EmptyState";
import { StatusPill } from "./StatusPill";

export interface ActivityListProps {
  items: ActivityFeedEntry[];
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

/**
 * Renders chronological operational activity items with actor, target, and relative timestamp.
 */
export function ActivityList({
  items,
  emptyTitle = "No recent activity",
  emptyDescription = "Administrative changes will appear here once recorded.",
  className,
}: ActivityListProps) {
  if (items.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        className={className}
      />
    );
  }

  return (
    <ul className={cn("divide-y divide-border", className)}>
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-foreground">
                {item.actorName}
              </span>
              <span className="text-muted-foreground">({item.actorRole})</span>
              <StatusPill label={item.summary} tone={item.tone} />
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {item.target}
            </p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">
            {item.relativeTime}
          </span>
        </li>
      ))}
    </ul>
  );
}
