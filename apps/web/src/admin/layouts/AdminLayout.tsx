/**
 * @file AdminLayout.tsx
 * @description Fixed workspace shell for the Admin portal with top bar, collapsible sidebar, and scrolling main area.
 */

import { useState } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Outlet, useNavigate, useRouteLoaderData } from "react-router";
import { BrandLogo } from "@/components/nav/BrandLogo";
import { NotificationBell } from "@/components/nav/NotificationBell";
import { UserProfileMenu } from "@/components/nav/UserProfileMenu";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";
import { AdminSidebarContent } from "../components/AdminSidebarContent";
import { getAdminDashboardRole } from "../helpers/getAdminDashboardRole";

interface AdminRootLoaderData {
  user?: {
    id?: string;
    name?: string;
    fullName?: string;
    email?: string;
    roles?: string[];
  };
}

/**
 * Renders the fixed h-dvh shell with a h-16 top bar (notifications, theme switcher, user profile/logout)
 * and collapsible left sidebar (w-64 expanded / w-16 collapsed) while scrolling <Outlet /> independently.
 */
export function AdminLayout() {
  const rootData = useRouteLoaderData("admin-root") as
    | AdminRootLoaderData
    | undefined;
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const roles = rootData?.user?.roles ?? [];
  const dashboardRole = getAdminDashboardRole(roles);
  const displayName =
    rootData?.user?.fullName ?? rootData?.user?.name ?? "System Administrator";
  const displayEmail = rootData?.user?.email ?? "admin@lc.gov.gh";

  const handleLogout = async () => {
    try {
      await apiRequest({
        url: "/api/admin/auth/logout",
        method: "POST",
      });
    } finally {
      navigate("/admin");
    }
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      {/* Top Bar */}
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-4 lg:px-6">
        <div className="flex items-center gap-3">
          {/* Base UI SheetTrigger renders a <button> natively; style directly with buttonVariants */}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              aria-label="Open navigation menu"
              className={cn(
                buttonVariants({ variant: "outline", size: "icon" }),
                "h-9 w-9 rounded-md md:hidden",
              )}
            >
              <Menu aria-hidden="true" className="h-4 w-4" />
            </SheetTrigger>
            <SheetContent
              side="left"
              className="w-64 bg-sidebar p-0 text-sidebar-foreground"
            >
              <SheetHeader className="border-b border-sidebar-border px-4 py-4 text-left">
                <SheetTitle className="text-sm font-semibold">
                  Admin Portal
                </SheetTitle>
              </SheetHeader>
              <AdminSidebarContent
                role={dashboardRole}
                onNavigate={() => setMobileOpen(false)}
              />
            </SheetContent>
          </Sheet>

          <BrandLogo size="sm" />

          <span className="hidden rounded-md border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline-flex">
            {dashboardRole === "SUPER_ADMIN" ? "Super Admin" : "System Admin"}
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <NotificationBell />
          <ThemeSwitcher />
          <div aria-hidden="true" className="h-6 w-px bg-border" />
          <UserProfileMenu
            name={displayName}
            email={displayEmail}
            onProfileClick={() => navigate("/admin/profile")}
            onLogout={handleLogout}
          />
        </div>
      </header>

      {/* Main Shell Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside
          className={cn(
            "hidden shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-all duration-200 md:flex",
            collapsed ? "w-16" : "w-64",
          )}
        >
          <AdminSidebarContent role={dashboardRole} collapsed={collapsed} />

          <div className="border-t border-sidebar-border p-3">
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className={cn(
                "flex w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                collapsed && "justify-center px-0",
              )}
            >
              {collapsed ? (
                <PanelLeftOpen
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0"
                />
              ) : (
                <>
                  <PanelLeftClose
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0"
                  />
                  <span>Collapse</span>
                </>
              )}
            </button>
          </div>
        </aside>

        <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
