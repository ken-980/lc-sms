import { createBrowserRouter, redirect } from "react-router";

import { AdminPortalPage } from "@/features/auth/pages/AdminPortalPage";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { PortalPage } from "@/features/auth/pages/PortalPage";
import {
  createLoginAction,
  createLoginLoader,
  createLogoutAction,
  entryLoader,
  requireArea,
} from "@/features/auth/route-handlers";
import { DashboardPage } from "@/features/dashboard/pages/DashboardPage";
import { AdminLayout, UserLayout } from "@/layouts/ProtectedLayout";

function Splash() {
  return <p className="p-6 text-muted-foreground">Loading...</p>;
}

function loginRoute(path: string, portal: Parameters<typeof createLoginLoader>[0]) {
  return {
    path,
    loader: createLoginLoader(portal),
    action: createLoginAction(portal),
    Component: LoginPage,
  };
}

export const router = createBrowserRouter([
  {
    HydrateFallback: Splash,
    children: [
      { path: "/", loader: entryLoader, Component: PortalPage },
      loginRoute("/login/department-head", "DEPARTMENT_HEAD"),
      loginRoute("/login/staff", "DEPARTMENT_STAFF"),
      {
        path: "/dashboard",
        loader: requireArea("user"),
        Component: UserLayout,
        children: [{ index: true, Component: DashboardPage }],
      },
      {
        path: "/logout",
        loader: () => redirect("/"),
        action: createLogoutAction("user"),
      },

      { path: "/admin", loader: entryLoader, Component: AdminPortalPage },
      loginRoute("/admin/login/super-admin", "SUPER_ADMIN"),
      loginRoute("/admin/login/system-admin", "SYSTEM_ADMIN"),
      {
        path: "/admin/dashboard",
        loader: requireArea("admin"),
        Component: AdminLayout,
        children: [{ index: true, Component: DashboardPage }],
      },
      {
        path: "/admin/logout",
        loader: () => redirect("/admin"),
        action: createLogoutAction("admin"),
      },
    ],
  },
]);