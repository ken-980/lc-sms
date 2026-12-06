import * as React from "react";
import { Link, useRouteLoaderData } from "react-router";
import { Plus, ClipboardCheck } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getDashboardRole } from "../helpers/dashboard/getDashboardRole";
import type { DashboardRole } from "../types/department-dashboard.types";
import { StaffDashboardVariationA } from "@/departments/components/dashboard/staff/StaffDashboardVariationA";
import { StaffDashboardVariationB } from "@/departments/components/dashboard/staff/StaffDashboardVariationB";
import { StaffDashboardVariationC } from "@/departments/components/dashboard/staff/StaffDashboardVariationC";
import { HeadDashboardVariationA } from "@/departments/components/dashboard/head/HeadDashboardVariationA";
import { HeadDashboardVariationB } from "@/departments/components/dashboard/head/HeadDashboardVariationB";
import { HeadDashboardVariationC } from "@/departments/components/dashboard/head/HeadDashboardVariationC";

/**
 * Local type assumption for the ancestor `"department-root"` route loader payload.
 * Only `user.roles` is assumed for UX role selection.
 */
interface DepartmentRootLoaderPayload {
  user?: {
    roles: string[];
  };
}

type LayoutVariation = "A" | "B" | "C";

export interface DepartmentMainDashboardProps {
  isLoading?: boolean;
}

export function DepartmentMainDashboard({
  isLoading: externalLoading = false,
}: DepartmentMainDashboardProps) {
  const rootData = useRouteLoaderData("department-root") as
    | DepartmentRootLoaderPayload
    | undefined;

  const detectedRole = getDashboardRole(rootData?.user?.roles);

  const [devRoleOverride, setDevRoleOverride] =
    React.useState<DashboardRole | null>(null);
  const [variation, setVariation] = React.useState<LayoutVariation>("A");
  const [devLoading, setDevLoading] = React.useState(false);

  const activeRole = devRoleOverride ?? detectedRole;
  const isLoading = externalLoading || devLoading;
  const isHead = activeRole === "HEAD";

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Dashboard
          </h1>
          <p className="text-xs text-muted-foreground">
            {isHead
              ? "Review pending staff approvals and monitor your department's requisition activity"
              : "Track your requisitions, resolve returned items, and submit new store requests"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isHead && (
            <Link
              to="/department/requisitions/approvals"
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "gap-2 rounded-md",
              )}
            >
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              <span>Review approvals</span>
            </Link>
          )}

          <Link
            to="/department/requisitions/new"
            className={cn(
              buttonVariants({
                variant: isHead ? "outline" : "default",
                size: "sm",
              }),
              "gap-2 rounded-md",
            )}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Requisition</span>
          </Link>
        </div>
      </header>

      {/* Dev-Only Preview Controls */}
      {import.meta.env.DEV && (
        <div
          aria-label="Developer preview controls"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed border-border bg-muted/40 px-3 py-2"
        >
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Dev Preview
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {/* Variation Switcher */}
            <div className="inline-flex rounded-md border border-border bg-background p-0.5">
              {(["A", "B", "C"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setVariation(key)}
                  className={cn(
                    "rounded-md px-2 py-1 text-xs font-medium transition-colors",
                    variation === key
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Layout {key}
                </button>
              ))}
            </div>

            {/* UX Role View Switcher */}
            <div className="inline-flex rounded-md border border-border bg-background p-0.5">
              {(["STAFF", "HEAD"] as const).map((roleOption) => (
                <button
                  key={roleOption}
                  type="button"
                  onClick={() => setDevRoleOverride(roleOption)}
                  className={cn(
                    "rounded-md px-2 py-1 text-xs font-medium transition-colors",
                    activeRole === roleOption
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {roleOption === "HEAD" ? "Head View" : "Staff View"}
                </button>
              ))}
            </div>

            {/* Skeleton Loading Toggle */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 rounded-md text-xs"
              onClick={() => setDevLoading((prev) => !prev)}
            >
              {devLoading ? "Show Data" : "Preview Loading"}
            </Button>
          </div>
        </div>
      )}

      {/* Role-Specific Dashboard Selection */}
      {isHead ? (
        <>
          {variation === "A" && (
            <HeadDashboardVariationA isLoading={isLoading} />
          )}
          {variation === "B" && (
            <HeadDashboardVariationB isLoading={isLoading} />
          )}
          {variation === "C" && (
            <HeadDashboardVariationC isLoading={isLoading} />
          )}
        </>
      ) : (
        <>
          {variation === "A" && (
            <StaffDashboardVariationA isLoading={isLoading} />
          )}
          {variation === "B" && (
            <StaffDashboardVariationB isLoading={isLoading} />
          )}
          {variation === "C" && (
            <StaffDashboardVariationC isLoading={isLoading} />
          )}
        </>
      )}
    </div>
  );
}
