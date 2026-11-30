import { type RouteObject } from "react-router";

export const storeRoutes: RouteObject[] = [
  {
    element: <h1> require auth </h1>,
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
