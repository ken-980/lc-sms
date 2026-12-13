import * as React from "react";
import { Outlet, useNavigate, useRouteLoaderData } from "react-router";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { apiRequest } from "@/lib/api";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { BrandLogo } from "@/components/nav/BrandLogo";
import { UserProfileMenu } from "@/components/nav/UserProfileMenu";
import { NotificationBell } from "@/components/nav/NotificationBell";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { notify } from "@/components/toast/Notify";
import type { DepartmentSessionLoaderData } from "@/departments/types/auth.types.department";
import { DepartmentSidebarContent } from "@/departments/components/DepartmentSidebarContent";

/**
 * Persistent shell for authenticated Department Portal routes.
 * Reads session state from the ancestor `"department-root"` loader, renders a
 * fixed header and collapsible role-filtered sidebar, and scrolls `<Outlet />`.
 */
export const DepartmentLayout = () => {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [isCollapsed, setIsCollapsed] = React.useState(false);
  const navigate = useNavigate();

  const { user } = useRouteLoaderData(
    "department-root",
  ) as DepartmentSessionLoaderData;

  const handleLogout = async () => {
    try {
      await apiRequest({
        url: "/department/auth/logout",
        method: "POST",
        withCredentials: true,
      });

      navigate("/department", { replace: true });
      notify.success({
        title: "Logout successful",
        description: "You successfully logged out of your account",
      });
    } catch (error) {
      console.error("Department logout failed:", error);

      notify.error({
        title: "Logout failed",
        description:
          error instanceof Error
            ? error.message
            : "Unable to logout right now. Please try again",
        action: {
          label: "Retry",
          onClick: () => handleLogout(),
        },
      });
    }
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      {/* Full-Width Fixed Top Bar */}
      <header className="z-30 flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-4 lg:px-6">
        <div className="flex items-center gap-3">
          {/* Mobile Sidebar Drawer Trigger (Base UI compatible) */}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              aria-label="Open menu"
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon" }),
                "md:hidden",
              )}
            >
              <Menu className="h-5 w-5" />
            </SheetTrigger>
            <SheetContent side="left" className="w-64 bg-sidebar p-0">
              <div className="flex h-16 items-center border-b border-sidebar-border px-4">
                <BrandLogo size="sm" />
              </div>
              <DepartmentSidebarContent
                user={user}
                onNavigate={() => setMobileOpen(false)}
              />
            </SheetContent>
          </Sheet>

          {/* Left Logo + Optional Department Badge */}
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            {user?.departmentName && (
              <span className="hidden rounded-md border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground lg:inline-block">
                {user.departmentName}
              </span>
            )}
          </div>
        </div>

        {/* Far Right: Notification Bell + Theme Switcher + Divider + User Profile */}
        <div className="flex items-center gap-2 sm:gap-3">
          <NotificationBell />
          <ThemeSwitcher />

          <div className="hidden h-6 w-px bg-border sm:block" />

          <UserProfileMenu
            name={user?.fullName ?? "Department User"}
            email={user?.email ?? ""}
            avatarUrl={user?.profileImageUrl}
            onProfileClick={() => navigate("/department/profile")}
            onLogout={handleLogout}
          />
        </div>
      </header>

      {/* Body: Fixed Collapsible Desktop Sidebar + Scrollable Outlet */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside
          className={cn(
            "hidden min-h-0 shrink-0 flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:flex",
            isCollapsed ? "w-16" : "w-64",
          )}
        >
          <DepartmentSidebarContent
            user={user}
            collapsed={isCollapsed}
            onExpandRequest={() => setIsCollapsed(false)}
          />

          {/* Sidebar Collapse Toggle Footer */}
          <div className="mt-auto border-t border-sidebar-border p-2">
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

        {/* Scrollable Main Content Area */}
        <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
