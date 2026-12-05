/**
 * @file Storekeeper portal route configuration.
 */
import { type RouteObject } from "react-router";
import { StoreKeeperSignIn } from "@/stores/pages/auth/StoreKeeperSignIn";
import { storekeeperLoginAction } from "@/stores/action/auth/login";
import { StoresLayout } from "@/stores/pages/auth/StoresLayout";
import { requireStorekeeperLoader } from "@/stores/loaders/requireStorekeeperLoader";
import { StoresDashboardMain } from "@/stores/dashboard/StoresDashboardMain";
import { storekeeperDashboardLoader } from "@/stores/loaders/storekeeperDashboardLoader";
import ServicesPage from "@/components/maintainance/ServicePage";
import { RouteLoaderFallback } from "@/components/RouteLoaderFallback";

export const storeRoutes: RouteObject[] = [
  {
    path: "storekeeper",
    HydrateFallback: RouteLoaderFallback,
    children: [
      {
        index: true,
        HydrateFallback: RouteLoaderFallback,
        Component: StoreKeeperSignIn,
        action: storekeeperLoginAction,
      },
      {
        Component: StoresLayout,
        loader: requireStorekeeperLoader,
        children: [
          {
            path: "dashboard",
            Component: StoresDashboardMain,
            loader: storekeeperDashboardLoader,
          },
          {
            path: "inventory",
            element: <div>Inventory Placeholder</div>,
          },
          {
            path: "requisitions",
            children: [
              { path: "verification", element: <ServicesPage /> },
              { path: "issues", element: <ServicesPage /> },
            ],
          },
          { path: "disposal", element: <ServicesPage /> },
          { path: "stock", element: <ServicesPage /> },
          { path: "activity-log", element: <ServicesPage /> },
        ],
      },
    ],
  },
];
