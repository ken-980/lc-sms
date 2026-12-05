/**
 * @file Procurement portal route configuration.
 */
import { type RouteObject } from "react-router";
import { ProcurementSignIn } from "./pages/auth/ProcurementSignIn";
import { procurementLoginAction } from "./actions/auth/login";
import { ProcurementDashboardHome } from "./pages/dashboard/ProcurementDashboardMain";

export const procurementRoutes: RouteObject[] = [
  {
    path: "procurement",
    children: [
      {
        index: true,
        Component: ProcurementSignIn,
        action: procurementLoginAction,
      },
      {
        path: "dashboard",
        Component: ProcurementDashboardHome,
      },
    ],
  },
];
