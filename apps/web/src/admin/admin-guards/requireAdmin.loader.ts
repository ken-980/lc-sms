/**
 * @file requireAdmin.loader.ts
 * @description Loader for protected full-session admin routes; redirects limited sessions to /admin/setup.
 */
import { redirect, type LoaderFunctionArgs } from "react-router";

import { getAdminSession } from "@/admin/api/admin.auth.api";
import type { SetupStepCode } from "@/admin/types/setup.types";

const ADMIN_ROLES = ["SUPER_ADMIN", "SYSTEM_ADMIN"];

interface SessionWithSteps {
  pendingSteps?: SetupStepCode[];
  requiredSteps?: SetupStepCode[];
  user?: {
    roles?: string[];
    pendingSteps?: SetupStepCode[];
    requiredSteps?: SetupStepCode[];
  };
  roles?: string[];
}

/**
 * Enforces authentication, admin role, and zero pending first-login setup steps.
 * Throws redirect("/admin/setup") whenever pendingSteps or requiredSteps is non-empty.
 */
export async function requireAdminLoader({ request }: LoaderFunctionArgs) {
  const sessionOrUser = (await getAdminSession()) as SessionWithSteps | null;

  if (!sessionOrUser) {
    const url = new URL(request.url);
    const redirectTo = encodeURIComponent(url.pathname + url.search);
    throw redirect(`/admin?redirectTo=${redirectTo}`);
  }

  const user = sessionOrUser.user ?? sessionOrUser;
  const roles = Array.isArray(user.roles) ? user.roles : [];

  if (!roles.some((role) => ADMIN_ROLES.includes(role))) {
    throw redirect("/");
  }

  const pendingSteps =
    sessionOrUser.pendingSteps ??
    sessionOrUser.requiredSteps ??
    user.pendingSteps ??
    user.requiredSteps ??
    [];

  // Business rule: limited sessions with pending setup steps must complete /admin/setup first.
  if (pendingSteps.length > 0) {
    throw redirect("/admin/setup");
  }

  return { user };
}
