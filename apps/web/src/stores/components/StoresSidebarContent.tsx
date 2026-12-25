/**
 * @file StoresSidebarContent.tsx
 * @description Role-aware sidebar navigation aligned with paper-style ledger books, simplified SRV intake, and requisitions.
 */
import React from "react";
import { cn } from "@/lib/utils";
import { NavLink, useLocation, useRouteLoaderData } from "react-router";
import {
  LayoutDashboard,
  ClipboardCheck,
  Trash2,
  BookOpen,
  History,
  ChevronDown,
  PackagePlus,
  Layers,
  Ruler,
} from "lucide-react";
import type { StoresSessionLoaderData } from "@/stores/types/auth.types.stores";

interface NavChildItem {
  label: string;
  to: string;
  end?: boolean;
  allowedRoles?: string[];
}

interface NavItem {
  label: string;
  to?: string;
  end?: boolean;
  icon: React.ElementType;
  allowedRoles?: string[];
  children?: NavChildItem[];
}

const LEDGER_AND_READ_ROLES = [
  "STORE_KEEPER",
  "SENIOR_STORE_KEEPER",
  "STOCK_CONTROL_OFFICER",
  "ACCOUNTS_OFFICER",
  "INTERNAL_AUDITOR",
];

const STOCK_CONTROL_ROLES = ["STOCK_CONTROL_OFFICER"];

const YEAR_END_ROLES = [
  "SENIOR_STORE_KEEPER",
  "STOCK_CONTROL_OFFICER",
  "ACCOUNTS_OFFICER",
  "INTERNAL_AUDITOR",
];

const ADMIN_ROLES = new Set(["SUPER_ADMIN", "SYSTEM_ADMIN"]);

const STOREKEEPER_NAV: NavItem[] = [
  {
    label: "Dashboard",
    to: "/storekeeper/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Stores Ledger",
    to: "/storekeeper/stock",
    icon: BookOpen,
    allowedRoles: LEDGER_AND_READ_ROLES,
    children: [
      {
        label: "Ledger Overview",
        to: "/storekeeper/stock",
        end: true,
      },
      {
        label: "Ledger Books",
        to: "/storekeeper/stock/books",
      },
      {
        label: "Year-End Close",
        to: "/storekeeper/stock/year-end",
        allowedRoles: YEAR_END_ROLES,
      },
    ],
  },
  {
    label: "Receipts (SRV)",
    to: "/storekeeper/receipts",
    icon: PackagePlus,
    allowedRoles: LEDGER_AND_READ_ROLES,
    children: [
      {
        label: "All Receipts",
        to: "/storekeeper/receipts",
        end: true,
      },
      {
        label: "New Receipt",
        to: "/storekeeper/receipts/new",
      },
      {
        label: "Verification",
        to: "/storekeeper/receipts/verification",
      },
    ],
  },
  {
    label: "Requisitions",
    to: "/storekeeper/requisitions",
    icon: ClipboardCheck,
    children: [
      {
        label: "Verification",
        to: "/storekeeper/requisitions/verification",
      },
      {
        label: "Issues (SIV)",
        to: "/storekeeper/requisitions/issues",
      },
    ],
  },
  {
    label: "Items",
    to: "/storekeeper/items",
    icon: Layers,
    allowedRoles: STOCK_CONTROL_ROLES,
  },
  {
    label: "Units & Conversions",
    to: "/storekeeper/units",
    icon: Ruler,
    allowedRoles: LEDGER_AND_READ_ROLES,
  },
  {
    label: "Disposal",
    to: "/storekeeper/disposal",
    icon: Trash2,
  },
  {
    label: "Activity Log",
    to: "/storekeeper/activity-log",
    icon: History,
  },
];

interface SidebarNavContentProps {
  collapsed?: boolean;
  onExpandRequest?: () => void;
  onNavigate?: () => void;
}

function canView(
  allowedRoles: string[] | undefined,
  userRoles: string[],
  isAdmin: boolean,
): boolean {
  if (!allowedRoles) return true;
  if (isAdmin) return false;
  return (
    userRoles.length === 0 ||
    userRoles.some((role) => allowedRoles.includes(role))
  );
}

export const StoresSidebarNavContent = ({
  collapsed = false,
  onExpandRequest,
  onNavigate,
}: SidebarNavContentProps) => {
  const { pathname } = useLocation();
  const storekeeperRoot = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const storesEntriesRoot = useRouteLoaderData("stores-ledger-entries-root") as
    | StoresSessionLoaderData
    | undefined;

  const userRoles =
    storekeeperRoot?.user?.roles ?? storesEntriesRoot?.user?.roles ?? [];
  const isAdmin = userRoles.some((r) => ADMIN_ROLES.has(r));

  const visibleNav = STOREKEEPER_NAV.filter((item) =>
    canView(item.allowedRoles, userRoles, isAdmin),
  ).map((item) =>
    item.children
      ? {
          ...item,
          children: item.children.filter((child) =>
            canView(child.allowedRoles, userRoles, isAdmin),
          ),
        }
      : item,
  );

  const isGroupActive = React.useCallback(
    (item: NavItem) => {
      if (
        item.to === "/storekeeper/stock" &&
        pathname.startsWith("/stores/ledger/entries/")
      ) {
        return true;
      }
      if (
        item.to === "/storekeeper/requisitions" &&
        pathname.startsWith("/stores/sivs/")
      ) {
        return true;
      }
      return item.to ? pathname.startsWith(item.to) : false;
    },
    [pathname],
  );

  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>(
    () => {
      const initial: Record<string, boolean> = {};
      for (const item of STOREKEEPER_NAV) {
        if (item.children && isGroupActive(item)) {
          initial[item.label] = true;
        }
      }
      return initial;
    },
  );

  React.useEffect(() => {
    if (collapsed) return;
    setOpenGroups((prev) => {
      const next = { ...prev };
      for (const item of STOREKEEPER_NAV) {
        if (item.children && isGroupActive(item)) {
          next[item.label] = true;
        }
      }
      return next;
    });
  }, [collapsed, isGroupActive]);

  const handleGroupToggle = (label: string) => {
    if (collapsed) {
      onExpandRequest?.();
      setOpenGroups((prev) => ({ ...prev, [label]: true }));
      return;
    }
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  return (
    <nav
      aria-label="Storekeeper navigation"
      className={cn("flex-1 space-y-1", collapsed ? "p-2" : "p-3")}
    >
      {visibleNav.map((item) => {
        const Icon = item.icon;

        if (item.children && item.children.length > 0) {
          const groupActive = isGroupActive(item);
          const isOpen = Boolean(openGroups[item.label]);

          return (
            <div key={item.label} className="space-y-1">
              <button
                type="button"
                aria-expanded={!collapsed ? isOpen : undefined}
                title={collapsed ? item.label : undefined}
                onClick={() => handleGroupToggle(item.label)}
                className={cn(
                  "flex w-full items-center rounded-md py-2 text-sm font-medium transition-colors",
                  collapsed ? "justify-center px-2" : "justify-between px-3",
                  groupActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>

                {!collapsed && (
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 transition-transform duration-200",
                      isOpen && "rotate-180",
                    )}
                  />
                )}
              </button>

              {!collapsed && isOpen && (
                <div className="ml-4 space-y-1 border-l border-sidebar-border pl-3">
                  {item.children.map((subItem) => (
                    <NavLink
                      key={subItem.to}
                      to={subItem.to}
                      end={subItem.end}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          "block truncate rounded-md px-3 py-1.5 text-sm transition-colors",
                          isActive
                            ? "bg-sidebar-primary font-medium text-sidebar-primary-foreground"
                            : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                        )
                      }
                    >
                      {subItem.label}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          );
        }

        return (
          <NavLink
            key={item.to}
            to={item.to!}
            end={item.end}
            title={collapsed ? item.label : undefined}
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
            <Icon className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">{item.label}</span>}
          </NavLink>
        );
      })}
    </nav>
  );
};
