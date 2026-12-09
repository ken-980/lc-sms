import { type RouteObject } from "react-router";

import { RequireAdminAuth } from "@/admin/admin-guards/RequireAdminAuth";
import { SuperAdminSignIn } from "./pages/auth/SuperAdminSignIn";
import { SysAdminSignIn } from "./pages/auth/SysAdminSignIn";
import { adminLoginAction } from "./actions/adminLogin.action";
import { requireAdminLoader } from "./admin-guards/requireAdmin.loader";
import { AdminDashboard } from "./pages/dashboard/AdminDashboard";
import { SuperAdminDashboard } from "./sueper-admin/SuperAdminDashboard";
import { AdminLayout } from "./layouts/AdminLayout";

/**
 * Routes for the administrative mini-app.
 *
 * Public routes:
 * - `/admin`: Super Admin sign-in.
 * - `/admin/sys-admin`: System Administrator sign-in.
 *
 * Protected routes:
 * - `/admin/dashboard`
 * - `/admin/users`
 * - `/admin/departments`
 * - `/admin/audit-logs`
 *
 * The guard is placed on the protected route group, not on the sign-in routes.
 */
export const adminRoutes: RouteObject[] = [
  {
    path: "/admin",
    children: [
      /**
       * Super Admin sign-in.
       * Public route; no authentication or admin role is required.
       */
      {
        index: true,
        element: <SuperAdminSignIn />,
        action: adminLoginAction,
      },

      /**
       * System Administrator sign-in.
       * Public route; no authentication or admin role is required.
       */
      {
        path: "sys-admin",
        element: <SysAdminSignIn />,
        action: adminLoginAction,
      },

      /**
       * Protected administrative routes.
       * Only authenticated users with SUPER_ADMIN or SYSTEM_ADMIN may enter.
       */
      {
        id: "admin-root",
        loader: requireAdminLoader,
        element: <RequireAdminAuth />,
        children: [
          {
            element: <AdminLayout />,
            children: [
              { path: "dashboard", element: <AdminDashboard /> },
              { path: "super/dashboard", element: <SuperAdminDashboard /> },
              {
                path: "users",
                element: <div>User Management Placeholder</div>,
              },
              {
                path: "departments",
                element: <div>Department Management Placeholder</div>,
              },
              {
                path: "audit-logs",
                element: <div>Audit Trail Placeholder</div>,
              },
            ],
          },
        ],
      },
    ],
  },
];
