/**
 * @file admin.routes.tsx
 * @description Complete route configuration for the Admin portal.
 */
import { type RouteObject } from "react-router";

import { RequireAdminAuth } from "@/admin/admin-guards/RequireAdminAuth";
import { ReauthProvider } from "@/lib/reauth/ReauthContext";
import { SuperAdminSignIn } from "./pages/auth/SuperAdminSignIn";
import { SysAdminSignIn } from "./pages/auth/SysAdminSignIn";
import { adminLoginAction } from "./actions/adminLogin.action";
import { requireAdminLoader } from "./admin-guards/requireAdmin.loader";
import { AdminDashboard } from "./pages/dashboard/AdminDashboard";
import { SuperAdminDashboard } from "./sueper-admin/SuperAdminDashboard";
import { AdminSetupPage } from "./components/setup/AdminSetupPage";
import { AdminAccountPage } from "./pages/account/AdminAccountPage";
import { AdminUsersPage } from "./pages/users/AdminUsersPage";
import { AdminUserDetailPage } from "./pages/users/AdminUserDetailPage";
import { AdminDepartmentsPage } from "./pages/departments/AdminDepartmentsPage";
import { AdminDepartmentDetailPage } from "./pages/departments/AdminDepartmentDetailPage";
import { AdminLayout } from "./layouts/AdminLayout";
import { AdminRouteErrorBoundary } from "./components/AdminRouteErrorBoundary";
import ServicesPage from "@/components/maintainance/ServicePage";

export const adminRoutes: RouteObject[] = [
  {
    path: "/admin",
    children: [
      {
        index: true,
        element: <SuperAdminSignIn />,
        action: adminLoginAction,
      },
      {
        path: "sys-admin",
        element: <SysAdminSignIn />,
        action: adminLoginAction,
      },
      {
        path: "setup",
        element: <AdminSetupPage />,
      },
      {
        id: "admin-root",
        loader: requireAdminLoader,
        element: <RequireAdminAuth />,
        errorElement: <AdminRouteErrorBoundary />,
        children: [
          {
            element: (
              <ReauthProvider mfaEnabled>
                <AdminLayout />
              </ReauthProvider>
            ),
            children: [
              { path: "dashboard", element: <AdminDashboard /> },
              { path: "super/dashboard", element: <SuperAdminDashboard /> },
              { path: "account", element: <AdminAccountPage /> },
              { path: "users", element: <AdminUsersPage /> },
              { path: "users/:id", element: <AdminUserDetailPage /> },
              { path: "departments", element: <AdminDepartmentsPage /> },
              {
                path: "departments/:id",
                element: <AdminDepartmentDetailPage />,
              },

              {
                path: "audit-logs",
                element: <ServicesPage />,
              },
            ],
          },
        ],
      },
    ],
  },
];
