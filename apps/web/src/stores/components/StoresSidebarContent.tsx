import React from "react";
import { cn } from "@/lib/utils";
import { NavLink, useLocation, useRouteLoaderData } from "react-router";
import {
  LayoutDashboard,
  Boxes,
  ClipboardCheck,
  Trash2,
  BookOpen,
  History,
  ChevronDown,
  FileText,
  PackagePlus,
  Layers,
} from "lucide-react";
import type { StoresSessionLoaderData } from "@/stores/types/auth.types.stores";

interface NavItem {
  label: string;
  to?: string;
  icon: React.ElementType;
  allowedRoles?: string[];
  children?: {
    label: string;
    to: string;
  }[];
}

const LEDGER_AND_READ_ROLES = [
  "STORE_KEEPER",
  "SENIOR_STORE_KEEPER",
  "STOCK_CONTROL_OFFICER",
  "ACCOUNTS_OFFICER",
  "INTERNAL_AUDITOR",
];

const STOCK_CONTROL_ROLES = ["STOCK_CONTROL_OFFICER"];

const ADMIN_ROLES = new Set(["SUPER_ADMIN", "SYSTEM_ADMIN"]);

const STOREKEEPER_NAV: NavItem[] = [
  {
    label: "Dashboard",
    to: "/storekeeper/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Inventory",
    to: "/storekeeper/inventory",
    icon: Boxes,
  },
  {
    label: "Requisitions",
    icon: ClipboardCheck,
    children: [
      {
        label: "Verification",
        to: "/storekeeper/requisitions/verification",
      },
      {
        label: "Issues",
        to: "/storekeeper/requisitions/issues",
      },
    ],
  },
  {
    label: "Receipts",
    to: "/storekeeper/receipts",
    icon: PackagePlus,
    allowedRoles: LEDGER_AND_READ_ROLES,
  },
  {
    label: "Contracts",
    to: "/storekeeper/contracts",
    icon: FileText,
    allowedRoles: LEDGER_AND_READ_ROLES,
  },
  {
    label: "Items",
    to: "/storekeeper/items",
    icon: Layers,
    allowedRoles: STOCK_CONTROL_ROLES,
  },
  {
    label: "Stores Ledger",
    to: "/storekeeper/stock",
    icon: BookOpen,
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

export const StoresSidebarNavContent = ({
  collapsed = false,
  onExpandRequest,
  onNavigate,
}: SidebarNavContentProps) => {
  const { pathname } = useLocation();
  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const userRoles = rootData?.user?.roles ?? [];
  const isAdmin = userRoles.some((r) => ADMIN_ROLES.has(r));

  const visibleNav = STOREKEEPER_NAV.filter((item) => {
    if (!item.allowedRoles) return true;
    if (isAdmin) return false;
    return (
      userRoles.length === 0 ||
      userRoles.some((role) => item.allowedRoles!.includes(role))
    );
  });

  const isRequisitionsActive = pathname.startsWith("/storekeeper/requisitions");
  const [requisitionsOpen, setRequisitionsOpen] =
    React.useState(isRequisitionsActive);

  React.useEffect(() => {
    if (isRequisitionsActive && !collapsed) {
      setRequisitionsOpen(true);
    }
  }, [isRequisitionsActive, collapsed]);

  const handleRequisitionsClick = () => {
    if (collapsed) {
      onExpandRequest?.();
      setRequisitionsOpen(true);
      return;
    }
    setRequisitionsOpen((prev) => !prev);
  };

  return (
    <nav
      aria-label="Storekeeper navigation"
      className={cn("flex-1 space-y-1", collapsed ? "p-2" : "p-3")}
    >
      {visibleNav.map((item) => {
        const Icon = item.icon;

        if (item.children) {
          return (
            <div key={item.label} className="space-y-1">
              <button
                type="button"
                title={collapsed ? item.label : undefined}
                onClick={handleRequisitionsClick}
                className={cn(
                  "flex w-full items-center rounded-md py-2 text-sm font-medium transition-colors",
                  collapsed ? "justify-center px-2" : "justify-between px-3",
                  isRequisitionsActive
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
                      requisitionsOpen && "rotate-180",
                    )}
                  />
                )}
              </button>

              {!collapsed && requisitionsOpen && (
                <div className="ml-4 space-y-1 border-l border-sidebar-border pl-3">
                  {item.children.map((subItem) => (
                    <NavLink
                      key={subItem.to}
                      to={subItem.to}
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
