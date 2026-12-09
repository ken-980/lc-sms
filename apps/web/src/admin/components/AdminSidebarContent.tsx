/**
 * @file AdminSidebarContent.tsx
 * @description Navigation list for the Admin portal sidebar and mobile drawer.
 */

import { NavLink } from "react-router";
import { cn } from "@/lib/utils";
import { getFilteredAdminSidebar } from "../config/adminSidebar.config";
import type { AdminDashboardRole } from "../helpers/getAdminDashboardRole";

export interface AdminSidebarContentProps {
  role: AdminDashboardRole;
  collapsed?: boolean;
  onNavigate?: () => void;
}

/**
 * Renders grouped links with active state styling and collapsed icon-only mode.
 */
export function AdminSidebarContent({
  role,
  collapsed = false,
  onNavigate,
}: AdminSidebarContentProps) {
  const groups = getFilteredAdminSidebar(role);

  return (
    <nav
      aria-label="Admin Portal Navigation"
      className="flex-1 space-y-6 overflow-y-auto px-3 py-4"
    >
      {groups.map((group) => (
        <div key={group.id} className="space-y-1.5">
          {!collapsed ? (
            <p className="px-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              {group.label}
            </p>
          ) : null}

          <ul className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-3 rounded-md px-2.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        collapsed && "justify-center px-0",
                        isActive
                          ? "bg-sidebar-primary text-sidebar-primary-foreground"
                          : "text-sidebar-foreground hover:bg-accent hover:text-accent-foreground",
                      )
                    }
                  >
                    <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                    {!collapsed ? (
                      <span className="truncate">{item.label}</span>
                    ) : null}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
