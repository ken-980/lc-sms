/**
 * @file Route-level role guard for Department sub-pages (e.g. Head-only Approvals).
 */
import { Navigate, Outlet, useRouteLoaderData } from "react-router";
import type {
  DepartmentRoleCode,
  DepartmentSessionLoaderData,
} from "../types/auth.types.department";

import { hasAnyRole } from "../utils/role.util";

interface RequireDepartmentRoleProps {
  allowedRoles: readonly DepartmentRoleCode[];
  redirectTo?: string;
}

/**
 * Protects nested routes inside `department-root` by checking the user's roles
 * from the ancestor route loader. Redirects unauthorized Staff away from Head-only URLs.
 */
export function RequireDepartmentRole({
  allowedRoles,
  redirectTo = "/department/dashboard",
}: RequireDepartmentRoleProps) {
  const sessionData = useRouteLoaderData("department-root") as
    | DepartmentSessionLoaderData
    | undefined;

  if (!sessionData?.user) {
    return <Navigate to="/department" replace />;
  }

  if (!hasAnyRole(sessionData.user, allowedRoles)) {
    return <Navigate to={redirectTo} replace />;
  }

  return <Outlet />;
}
