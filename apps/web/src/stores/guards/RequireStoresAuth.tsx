/**
 * @file RequireStoresAuth.tsx
 * @description Role-based route guard for Stores portal sub-routes (e.g., `SENIOR_STORE_KEEPER` approvals).
 */
import { Navigate, Outlet, useRouteLoaderData } from "react-router";
import type {
  StoresRoleCode,
  StoresSessionLoaderData,
} from "../types/auth.types.stores";

export interface RequireStoresRoleProps {
  allowedRoles: StoresRoleCode[];
}

export function RequireStoresRole({ allowedRoles }: RequireStoresRoleProps) {
  const data = useRouteLoaderData("stores-root") as
    | StoresSessionLoaderData
    | undefined;

  if (!data?.user) {
    return <Navigate to="/stores/login" replace />;
  }

  if (data.pendingSteps.length > 0) {
    return <Navigate to="/stores/setup" replace />;
  }

  const permitted = data.user.roles.some((role) =>
    allowedRoles.includes(role as StoresRoleCode),
  );

  if (!permitted) {
    return <Navigate to="/stores/dashboard" replace />;
  }

  return <Outlet />;
}
