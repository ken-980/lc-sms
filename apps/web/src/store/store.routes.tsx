import { type RouteObject } from "react-router";
import { RequireAuth } from "@/router/guards/RequireAuth";

export const storeRoutes: RouteObject[] = [
  {
    element: <RequireAuth />,
    children: [
      {
        path: "/store/dashboard",
        element: <div>Storekeeper Dashboard Placeholder</div>,
      },
      {
        path: "/store/verification",
        element: <div>Requisition Verification & SIV Issuance Placeholder</div>,
      },
      {
        path: "/store/inventory",
        element: <div>Inventory & Bin Cards Placeholder</div>,
      },
    ],
  },
];
