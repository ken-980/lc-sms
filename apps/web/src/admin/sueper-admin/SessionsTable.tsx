/**
 * @file SessionsTable.tsx
 * @description Active sessions table with user avatar, portal, IP address, last active time, and inert Revoke button.
 */

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ActiveSessionRow } from "../types/admin-dashboard.types";
import { DataTable, type DataTableColumn } from "../shared/DataTable";
import { UserAvatar } from "../shared/UserAvatar";

export interface SessionsTableProps {
  sessions: ActiveSessionRow[];
  className?: string;
}

/**
 * Renders active user sessions with a Revoke button (placeholder only).
 */
export function SessionsTable({ sessions, className }: SessionsTableProps) {
  const columns: DataTableColumn<ActiveSessionRow>[] = [
    {
      key: "user",
      header: "User",
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <UserAvatar name={row.userName} src={row.avatarUrl} size="sm" />
          <div>
            <div className="font-medium text-foreground">{row.userName}</div>
            <div className="text-[11px] text-muted-foreground">
              {row.userRole}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "portal",
      header: "Portal",
      render: (row) => <span>{row.portal}</span>,
    },
    {
      key: "ip",
      header: "IP Address",
      render: (row) => <span className="font-mono">{row.ipAddress}</span>,
    },
    {
      key: "lastActive",
      header: "Last Active",
      render: (row) => (
        <span className="text-muted-foreground">{row.lastActive}</span>
      ),
    },
    {
      key: "revoke",
      header: "Action",
      align: "right",
      render: (row) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={`Revoke session for ${row.userName}`}
          className="h-7 rounded-md px-2.5 text-xs text-destructive hover:bg-destructive/10"
        >
          Revoke
        </Button>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={sessions}
      getRowKey={(row) => row.id}
      emptyTitle="No active sessions"
      emptyDescription="There are currently no active sessions matching this view."
      className={cn(className)}
    />
  );
}
