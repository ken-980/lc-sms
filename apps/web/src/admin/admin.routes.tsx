import { type RouteObject } from "react-router";
import { RequireAuth } from "@/router/guards/RequireAuth";

export const adminRoutes: RouteObject[] = [
  {
    path: "/admin",
    element: <RequireAuth />,
    children: [
      {
        index: true,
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
];
