import * as React from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import {
  LayoutDashboard,
  Boxes,
  ClipboardCheck,
  Trash2,
  Warehouse,
  History,
  ChevronDown,
  Menu,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { BrandLogo } from "@/components/nav/BrandLogo";
import { UserProfileMenu } from "@/components/nav/UserProfileMenu";
import { ThemeSwitcher } from "@/components/theme-switcher";
// 1. Import your existing theme switcher & auth hook/store here:
// import { ThemeSwitcher } from "@/components/ThemeSwitcher";
// import { useAuth } from "@/hooks/useAuth";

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
  onNavigate?: () => void;
}

const SidebarNavContent = ({ onNavigate }: SidebarNavContentProps) => {
  const { pathname } = useLocation();
  const isRequisitionsActive = pathname.startsWith("/storekeeper/requisitions");
  const [requisitionsOpen, setRequisitionsOpen] =
    React.useState(isRequisitionsActive);

  React.useEffect(() => {
    if (isRequisitionsActive) {
      setRequisitionsOpen(true);
    }
  }, [isRequisitionsActive]);

  return (
    <nav aria-label="Storekeeper navigation" className="flex-1 space-y-1 p-3">
      {STOREKEEPER_NAV.map((item) => {
        const Icon = item.icon;

        if (item.children) {
          return (
            <div key={item.label} className="space-y-1">
              <button
                type="button"
                onClick={() => setRequisitionsOpen((prev) => !prev)}
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  isRequisitionsActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 transition-transform duration-200",
                    requisitionsOpen && "rotate-180",
                  )}
                />
              </button>

              {requisitionsOpen && (
                <div className="ml-4 space-y-1 border-l border-sidebar-border pl-3">
                  {item.children.map((subItem) => (
                    <NavLink
                      key={subItem.to}
                      to={subItem.to}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          "block rounded-md px-3 py-1.5 text-sm transition-colors",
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
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {item.label}
          </NavLink>
        );
      })}
    </nav>
  );
};

export const StoresLayout = () => {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const navigate = useNavigate();

  // 2. Replace with your real auth hook/context/store:
  // const { user, logout } = useAuth();
  const user = {
    name: "Sarah Johnson",
    email: "Johns@gmail.com",
    avatarUrl: undefined,
  };

  const handleLogout = () => {
    // Call your auth logout helper here
    localStorage.removeItem("token");
    navigate("/storekeeper", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Full-Width Top Bar */}
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-4 lg:px-6">
        <div className="flex items-center gap-3">
          {/* Mobile Sidebar Drawer Trigger */}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger>
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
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
          {/* <ThemeSwitcher /> */}
          <ThemeSwitcher />

          <div className="hidden h-6 w-px bg-border sm:block" />

          <UserProfileMenu
            name={user?.name ?? "Storekeeper"}
            email={user?.email ?? ""}
            avatarUrl={user?.avatarUrl}
            onLogout={handleLogout}
          />
        </div>
      </header>

      {/* Body: Desktop Sidebar + Main Content Area */}
      <div className="flex flex-1">
        <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
          <SidebarNavContent />
        </aside>

        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
