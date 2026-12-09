/**
 * @file AdminAttentionList.tsx
 * @description Lists accounts needing administrative attention with avatar, reason, and action link.
 */

import { Link } from "react-router";
import { cn } from "@/lib/utils";
import type { AccountAttentionEntry } from "../types/admin-dashboard.types";
import { EmptyState } from "../shared/EmptyState";
import { StatusPill } from "../shared/StatusPill";
import { UserAvatar } from "../shared/UserAvatar";

export interface AdminAttentionListProps {
  items: AccountAttentionEntry[];
  className?: string;
}

/**
 * Renders locked, uninitialized, or unassigned accounts requiring admin follow-up.
 */
export function AdminAttentionList({
  items,
  className,
}: AdminAttentionListProps) {
  if (items.length === 0) {
    return (
      <EmptyState
        title="No accounts need attention"
        description="All active accounts have completed setup and have valid role assignments."
        className={className}
      />
    );
  }

  return (
    <ul className={cn("divide-y divide-border", className)}>
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <div className="flex min-w-0 items-center gap-3">
            <UserAvatar name={item.name} src={item.avatarUrl} size="sm" />
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-foreground">
                {item.name}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {item.reason}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <StatusPill label={item.detail} tone={item.tone} />
              </div>
            </div>
          </div>

          <Link
            to={item.to}
            className="shrink-0 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {item.actionLabel}
          </Link>
        </li>
      ))}
    </ul>
  );
}
