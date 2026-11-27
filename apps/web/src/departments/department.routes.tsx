import { type RouteObject } from "react-router";
import { RequireAuth } from "@/router/guards/RequireAuth";

export const departmentRoutes: RouteObject[] = [
  {
    element: <RequireAuth />,
    children: [
      {
        path: "/department/dashboard",
        element: <div>Department Dashboard Placeholder</div>,
      },
      {
        path: "/department/requisitions",
        element: <div>My Requisitions Placeholder</div>,
      },
      {
        path: "/department/requisitions/new",
        element: <div>Create Requisition Placeholder</div>,
      },
    ],
  },
];
