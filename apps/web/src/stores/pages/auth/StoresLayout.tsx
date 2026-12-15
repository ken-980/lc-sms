import * as React from "react";
import { Outlet, useNavigate, useLoaderData } from "react-router";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { StoresSidebarNavContent } from "@/stores/components/StoresSidebarContent";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { BrandLogo } from "@/components/nav/BrandLogo";
import { UserProfileMenu } from "@/components/nav/UserProfileMenu";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { logoutStorekeeper } from "@/stores/api/stores.auth.api";
import { notify } from "@/components/toast/Notify";
import type { requireStorekeeperLoader } from "@/stores/loaders/requireStorekeeperLoader";
import { NotificationBell } from "@/components/nav/NotificationBell";
import { ReauthProvider } from "@/lib/reauth/ReauthContext";

export const StoresLayout = () => {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [isCollapsed, setIsCollapsed] = React.useState(false);
  const navigate = useNavigate();

  const { user } = useLoaderData<typeof requireStorekeeperLoader>();

  const handleLogout = async () => {
    try {
      await logoutStorekeeper();
      navigate("/storekeeper", { replace: true });
      notify.success({
        title: "Logout successful",
        description: "You successfully logged out of your account",
      });
    } catch (error) {
      console.error("Storekeeper logout failed", error);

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
    <ReauthProvider>
      <div className="flex h-dvh overflow-hidden flex-col bg-background text-foreground">
        {/* Full-Width Top Bar */}
        <header className="z-30 flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-4 lg:px-6">
          <div className="flex items-center gap-3">
            {/* Mobile Sidebar Drawer Trigger (hidden on md and up) */}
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
                <StoresSidebarNavContent
                  onNavigate={() => setMobileOpen(false)}
                />
              </SheetContent>
            </Sheet>

            {/* Left Logo */}
            <BrandLogo size="sm" />
          </div>

          {/* Far Right: Notification Bell + Theme Switcher + Divider + User Profile Section */}
          <div className="flex items-center gap-2 sm:gap-3">
            <NotificationBell />
            <ThemeSwitcher />

            <div className="hidden h-6 w-px bg-border sm:block" />

            <UserProfileMenu
              name={user?.fullName ?? "Storekeeper"}
              email={user?.email ?? ""}
              avatarUrl={user?.profileImageUrl ?? undefined}
              onProfileClick={() => navigate("/storekeeper/profile")}
              onLogout={handleLogout}
            />
          </div>
        </header>

        {/* Body: Collapsible Desktop Sidebar + Main Content Area */}
        <div className="flex flex-1 min-h-0 overflow-hidden ">
          <aside
            className={cn(
              "hidden shrink-0 flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:flex",
              isCollapsed ? "w-16" : "w-64",
            )}
          >
            <StoresSidebarNavContent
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

          <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </ReauthProvider>
  );
};
