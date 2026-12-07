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
import {
  sivDetailLoader,
  sivDetailAction,
  storesQueueLoader,
  storesQueueAction,
  stationSivsLoader,
} from "./loaders/store.loader";
import ServicesPage from "@/components/maintainance/ServicePage";
import { RouteLoaderFallback } from "@/components/RouteLoaderFallback";
import { SivProcessingRoute } from "./pages/requisition/SivProcessingRoute";
import { RequisitionVerificationPage } from "@/requisitions/pages/RequisitionVerificationPage";
import { SivIssuesListPage } from "@/requisitions/pages/SivIssuesListPage";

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
        id: "storekeeper-root",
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
              {
                path: "verification",
                Component: RequisitionVerificationPage,
                loader: storesQueueLoader,
                action: storesQueueAction,
              },
              {
                path: "issues",
                children: [
                  {
                    index: true,
                    Component: SivIssuesListPage,
                    loader: stationSivsLoader,
                  },
                  {
                    path: ":id",
                    element: <SivProcessingRoute />,
                    loader: sivDetailLoader,
                    action: sivDetailAction,
                  },
                ],
              },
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
