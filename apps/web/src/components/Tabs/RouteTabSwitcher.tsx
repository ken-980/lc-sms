import { NavLink } from "react-router";
import { cn } from "@/lib/utils";

export interface RouteTabItem {
  label: string;
  to: string;
  end?: boolean;
}

export interface RouteTabSwitcherProps {
  tabs: RouteTabItem[];
  className?: string;
}

export const RouteTabSwitcher = ({
  tabs,
  className,
}: RouteTabSwitcherProps) => {
  return (
    <nav
      aria-label="Role switcher"
      className={cn(
        "grid w-full grid-flow-col auto-cols-fr rounded-md bg-muted p-1 text-muted-foreground",
        className,
      )}
    >
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            cn(
              "inline-flex items-center justify-center rounded-sm px-3 py-1.5 text-sm font-medium transition-all",
              isActive
                ? "bg-background text-foreground shadow-xs dark:bg-card"
                : "hover:text-foreground",
            )
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
};
