import * as React from "react";
import { NavLink } from "react-router";
import { cn } from "@/lib/utils";
import type { DepartmentSessionUser } from "@/departments/types/auth.types.department";
import { getFilteredDepartmentNavGroups } from "@/departments/config/departmentSidebar.config";

export interface DepartmentSidebarContentProps {
  user: DepartmentSessionUser;
  collapsed?: boolean;
  onNavigate?: () => void;
  onExpandRequest?: () => void;
}

/**
 * Role-filtered grouped sidebar navigation for the Department Portal.
 * Supports expanded grouped sections and compact icon-only collapsed mode.
 */
export const DepartmentSidebarContent = ({
  user,
  collapsed = false,
  onNavigate,
}: DepartmentSidebarContentProps) => {
  const navGroups = React.useMemo(
    () => getFilteredDepartmentNavGroups(user),
    [user],
  );

  return (
    <nav
      aria-label="Department navigation"
      className={cn("flex-1 space-y-5", collapsed ? "p-2" : "p-3")}
    >
      {navGroups.map((section) => (
        <div key={section.group} className="space-y-1">
          {!collapsed ? (
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/55">
              {section.group}
            </p>
          ) : (
            <div
              aria-hidden="true"
              className="mx-auto my-1 h-px w-6 bg-sidebar-border"
            />
          )}

          <div className="space-y-1">
            {section.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={collapsed ? item.label : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center rounded-md py-2 text-sm font-medium transition-colors",
                      collapsed ? "justify-center px-2" : "gap-3 px-3",
                      isActive
                        ? "bg-sidebar-primary text-sidebar-primary-foreground"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
};
