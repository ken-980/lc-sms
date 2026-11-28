import { type RouteObject } from "react-router";
import { RequireAuth } from "@/router/guards/RequireAuth";
import { SuperAdminSignIn } from "./pages/auth/SuperAdminSignIn";
import { SysAdminSignIn } from "./pages/auth/SysAdminSignIn";

export const adminRoutes: RouteObject[] = [
  {
    path: "/admin",
    children: [
      // Public Auth Routes (No RequireAuth wrapper)
      {
        index: true,
        element: <SuperAdminSignIn />,
      },
      {
        path: "sys-admin",
        element: <SysAdminSignIn />,
      },

      // Protected Admin Routes
      {
        element: <RequireAuth />,
        children: [
          {
            path: "dashboard",
            element: <div>Admin Dashboard Placeholder</div>,
          },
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
];
