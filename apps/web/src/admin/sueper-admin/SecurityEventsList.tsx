/**
 * @file SecurityEventsList.tsx
 * @description Renders security events with explicit severity pills, source/actor, and relative time.
 */

import { cn } from "@/lib/utils";
import type { SecurityEventEntry } from "../types/admin-dashboard.types";
import { EmptyState } from "../shared/EmptyState";
import { SeverityPill } from "../shared/SeverityPill";

export interface SecurityEventsListProps {
  events: SecurityEventEntry[];
  className?: string;
}

/**
 * Displays security anomalies, lockouts, and re-auth events with severity badges.
 */
export function SecurityEventsList({
  events,
  className,
}: SecurityEventsListProps) {
  if (events.length === 0) {
    return (
      <EmptyState
        title="No security events"
        description="No elevated authentication or session alerts recorded."
        className={className}
      />
    );
  }

  return (
    <ul className={cn("divide-y divide-border", className)}>
      {events.map((ev) => (
        <li
          key={ev.id}
          className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityPill severity={ev.severity} />
              <span className="text-xs font-semibold text-foreground">
                {ev.title}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">{ev.detail}</p>
            <p className="font-mono text-[11px] text-muted-foreground">
              {ev.actorOrSource}
            </p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">
            {ev.relativeTime}
          </span>
        </li>
      ))}
    </ul>
  );
}
