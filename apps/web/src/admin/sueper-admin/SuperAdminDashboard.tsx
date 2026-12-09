/**
 * @file SuperAdminDashboard.tsx
 * @description Super Admin security and system health dashboard with active variation selector and dev preview controls.
 */

import { useState } from "react";
import { useRouteLoaderData } from "react-router";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getAdminDashboardRole } from "../helpers/getAdminDashboardRole";
import type { DashboardVariation } from "../types/admin-dashboard.types";
import { SuperAdminDashboardVariationA } from "./SuperAdminDashboardVariationA";
import { SuperAdminDashboardVariationB } from "./SuperAdminDashboardVariationB";
import { SuperAdminDashboardVariationC } from "./SuperAdminDashboardVariationC";
import { SUPER_ADMIN_DASHBOARD_PLACEHOLDER } from "../data/super-admin-dashboard.placeholder";

export const ACTIVE_SUPER_ADMIN_VARIATION: DashboardVariation = "A";

interface AdminRootLoaderData {
  user?: {
    name?: string;
    roles?: string[];
  };
}

export interface SuperAdminDashboardProps {
  isLoading?: boolean;
}

/**
 * Renders the Super Admin dashboard and provides a dev-only switcher for layout variations and loading states.
 * Note: Role checks are for UX display only; backend APIs enforce authorization.
 */
export function SuperAdminDashboard({
  isLoading = false,
}: SuperAdminDashboardProps) {
  const rootData = useRouteLoaderData("admin-root") as
    | AdminRootLoaderData
    | undefined;
  const resolvedRole = getAdminDashboardRole(rootData?.user?.roles ?? []);

  const [variation, setVariation] = useState<DashboardVariation>(
    ACTIVE_SUPER_ADMIN_VARIATION,
  );
  const [previewLoading, setPreviewLoading] = useState<boolean>(isLoading);

  const effectiveLoading = isLoading || previewLoading;

  return (
    <div className="min-h-screen bg-background p-4 text-foreground md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 rounded-md border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Security &amp; System Health
            </h1>
            <p className="text-xs text-muted-foreground">
              Privileged activity, active sessions, and platform status (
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
          <SuperAdminDashboardVariationA
            data={SUPER_ADMIN_DASHBOARD_PLACEHOLDER}
            isLoading={effectiveLoading}
          />
        ) : null}
        {variation === "B" ? (
          <SuperAdminDashboardVariationB
            data={SUPER_ADMIN_DASHBOARD_PLACEHOLDER}
            isLoading={effectiveLoading}
          />
        ) : null}
        {variation === "C" ? (
          <SuperAdminDashboardVariationC
            data={SUPER_ADMIN_DASHBOARD_PLACEHOLDER}
            isLoading={effectiveLoading}
          />
        ) : null}
      </div>
    </div>
  );
}
