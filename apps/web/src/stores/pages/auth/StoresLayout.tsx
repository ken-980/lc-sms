import * as React from "react";
import {
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useLoaderData,
} from "react-router";
import {
  LayoutDashboard,
  Boxes,
  ClipboardCheck,
  Trash2,
  Warehouse,
  History,
  ChevronDown,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/toast";

import { logoutStorekeeper } from "@/stores/api/stores.auth.api";

import { ThemeSwitcher } from "@/components/theme-switcher";
import { UserProfileMenu } from "@/components/nav/UserProfileMenu";
import { BrandLogo } from "@/components/nav/BrandLogo";

import type { requireStorekeeperLoader } from "@/stores/loaders/requireStorekeeperLoader";

interface NavItem {
  label: string;
  to?: string;
  icon: React.ElementType;
  children?: {
    label: string;
    to: string;
  }[];
}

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
    label: "Disposal",
    to: "/storekeeper/disposal",
    icon: Trash2,
  },
  {
    label: "Stock",
    to: "/storekeeper/stock",
    icon: Warehouse,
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

const SidebarNavContent = ({
  collapsed = false,
  onExpandRequest,
  onNavigate,
}: SidebarNavContentProps) => {
  const { pathname } = useLocation();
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
      {STOREKEEPER_NAV.map((item) => {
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

export const StoresLayout = () => {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [isCollapsed, setIsCollapsed] = React.useState(false);
  const navigate = useNavigate();

  const { user } = useLoaderData<typeof requireStorekeeperLoader>();

  const handleLogout = async () => {
    try {
      await logoutStorekeeper();
      navigate("/", { replace: true });
    } catch (error) {
      console.error("Storekeeper logout failed:", error);

      const message =
        error instanceof Error
          ? error.message
          : "Unable to log out right now. Please try again.";

      const id = toast.add({
        type: "error",
        title: "Logout failed",
        description: message,
        actionProps: {
          children: "Retry",
          onClick() {
            toast.close(id);
            handleLogout();
          },
        },
      });
    }
  };

  const displayName =
    "fullName" in user && user.fullName
      ? String(user.fullName)
      : [
          "firstName" in user ? user.firstName : undefined,
          "lastName" in user ? user.lastName : undefined,
        ]
          .filter(Boolean)
          .join(" ") ||
        ("email" in user && user.email ? String(user.email) : "Storekeeper");

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Full-Width Top Bar */}
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-4 lg:px-6">
        <div className="flex items-center gap-3">
          {/* Mobile Sidebar Drawer Trigger (Base UI render prop) */}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  aria-label="Open menu"
                />
              }
            >
              <Menu className="h-5 w-5" />
            </SheetTrigger>
            <SheetContent side="left" className="w-64 bg-sidebar p-0">
              <div className="flex h-16 items-center border-b border-sidebar-border px-4">
                <BrandLogo size="sm" />
              </div>
              <SidebarNavContent onNavigate={() => setMobileOpen(false)} />
            </SheetContent>
          </Sheet>

          {/* Left Logo */}
          <BrandLogo size="sm" />
        </div>

        {/* Far Right: Theme Switcher + Divider + User Profile Section */}
        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeSwitcher />

          <div className="hidden h-6 w-px bg-border sm:block" />

          <UserProfileMenu
            name={displayName}
            email="test@email.com"
            avatarUrl={"SL"}
            onLogout={handleLogout}
          />
        </div>
      </header>

      {/* Body: Collapsible Desktop Sidebar + Main Content Area */}
      <div className="flex flex-1">
        <aside
          className={cn(
            "hidden shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:flex",
            isCollapsed ? "w-16" : "w-64",
          )}
        >
          <SidebarNavContent
            collapsed={isCollapsed}
            onExpandRequest={() => setIsCollapsed(false)}
          />

          {/* Sidebar Collapse Toggle Footer */}
          <div className="border-t border-sidebar-border p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsCollapsed((prev) => !prev)}
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className={cn(
                "w-full text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                isCollapsed
                  ? "justify-center px-2"
                  : "justify-start gap-3 px-3",
              )}
            >
              {isCollapsed ? (
                <PanelLeftOpen className="h-4 w-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4 shrink-0" />
                  <span className="truncate text-xs font-medium">
                    Collapse sidebar
                  </span>
                </>
              )}
            </Button>
          </div>
        </aside>

        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
