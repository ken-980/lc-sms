import { type RouteObject } from "react-router";
import { RequireDepartmentAuth } from "./dempartment-guards/RequireDepartmentAuth";

export const departmentRoutes: RouteObject[] = [
  {
    element: <RequireDepartmentAuth />,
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
