import { Users } from "lucide-react";
import type { TopRequesterRow } from "@/departments/types/department-dashboard.types";
import { DashboardSection } from "../shared/DashboardSection";
import { UserAvatar } from "../shared/UserAvatar";

export interface TopRequestersListProps {
  requesters: TopRequesterRow[];
  className?: string;
}

export function TopRequestersList({
  requesters,
  className,
}: TopRequestersListProps) {
  return (
    <DashboardSection
      title="Top Requesters"
      icon={Users}
      className={className}
      rightSlot={
        <span className="text-xs text-muted-foreground">This month</span>
      }
    >
      <ul className="divide-y divide-border">
        {requesters.map((person) => (
          <li
            key={person.id}
            className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <UserAvatar name={person.name} avatarUrl={person.avatarUrl} />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-xs font-medium text-foreground">
                  {person.name}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {person.roleTitle}
                </p>
              </div>
            </div>

            <div className="shrink-0 text-right leading-tight">
              <span className="block text-xs font-semibold text-foreground">
                {person.requisitionCount} reqs
              </span>
              <span className="block text-[11px] text-muted-foreground">
                {person.issuedCount} issued
              </span>
            </div>
          </li>
        ))}
      </ul>
    </DashboardSection>
  );
}
