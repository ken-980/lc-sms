/**
 * @file AdminDashboard.tsx
 * @description Admin operational dashboard with active variation selector and dev preview controls.
 */

import { useState } from "react";
import { useRouteLoaderData } from "react-router";
import { Button } from "@/components/ui/button";
// import { cn } from "@/lib/utils";
// import { getAdminDashboardRole } from "../helpers/getAdminDashboardRole";
// import type { DashboardVariation } from "../types/admin-dashboard.types";
// import { ADMIN_DASHBOARD_PLACEHOLDER } from "./data/admin-dashboard.placeholder";
import { getAdminDashboardRole } from "@/admin/helpers/getAdminDashboardRole";
import type { DashboardVariation } from "@/admin/types/admin-dashboard.types";
import { ADMIN_DASHBOARD_PLACEHOLDER } from "@/admin/data/admin-dashboard.placeholder";
import { AdminDashboardVariationA } from "./AdminDashboardVariationA";
import { AdminDashboardVariationB } from "./AdminDashboardVariationB";
import { AdminDashboardVariationC } from "./AdminDashboardVariationC";
import { cn } from "@/lib/utils";

export const ACTIVE_ADMIN_VARIATION: DashboardVariation = "A";

interface AdminRootLoaderData {
  user?: {
    name?: string;
    roles?: string[];
  };
}

export interface AdminDashboardProps {
  isLoading?: boolean;
}

/**
 * Renders the Admin dashboard and provides a dev-only switcher for layout variations and loading states.
 * Note: Role checks are for UX display only; backend APIs enforce authorization.
 */
export function AdminDashboard({ isLoading = false }: AdminDashboardProps) {
  const rootData = useRouteLoaderData("admin-root") as
    | AdminRootLoaderData
    | undefined;
  const resolvedRole = getAdminDashboardRole(rootData?.user?.roles ?? []);

  const [variation, setVariation] = useState<DashboardVariation>(
    ACTIVE_ADMIN_VARIATION,
  );
  const [previewLoading, setPreviewLoading] = useState<boolean>(isLoading);

  const effectiveLoading = isLoading || previewLoading;

  return (
    <div className="min-h-screen bg-background p-4 text-foreground md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 rounded-md border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Administration Overview
            </h1>
            <p className="text-xs text-muted-foreground">
              User access, account status, and recent audit activity (
              {resolvedRole} view)
            </p>
          </div>

          {import.meta.env.DEV ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-muted-foreground">
                Dev Layout:
              </span>
              {(["A", "B", "C"] as const).map((key) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant={variation === key ? "default" : "outline"}
                  onClick={() => setVariation(key)}
                  className={cn("h-7 rounded-md px-2.5 text-xs")}
                >
                  Var {key}
                </Button>
              ))}
              <Button
                type="button"
                size="sm"
                variant={previewLoading ? "secondary" : "outline"}
                onClick={() => setPreviewLoading((prev) => !prev)}
                className="h-7 rounded-md px-2.5 text-xs"
              >
                {previewLoading ? "Loading: ON" : "Preview Loading"}
              </Button>
            </div>
          ) : null}
        </div>

        {variation === "A" ? (
          <AdminDashboardVariationA
            data={ADMIN_DASHBOARD_PLACEHOLDER}
            isLoading={effectiveLoading}
          />
        ) : null}
        {variation === "B" ? (
          <AdminDashboardVariationB
            data={ADMIN_DASHBOARD_PLACEHOLDER}
            isLoading={effectiveLoading}
          />
        ) : null}
        {variation === "C" ? (
          <AdminDashboardVariationC
            data={ADMIN_DASHBOARD_PLACEHOLDER}
            isLoading={effectiveLoading}
          />
        ) : null}
      </div>
    </div>
  );
}
