/**
 * @file Storekeeper portal route configuration.
 */
import { type RouteObject } from "react-router";
import { StoreKeeperSignIn } from "@/stores/pages/auth/StoreKeeperSignIn";
import { storekeeperLoginAction } from "@/stores/action/auth/login";
import { StoresLayout } from "@/stores/pages/auth/StoresLayout";
import {
  requireStorekeeperLoader,
  storekeeperSetupLoader,
} from "@/stores/loaders/requireStorekeeperLoader";
import { StoresDashboardMain } from "@/stores/dashboard/StoresDashboardMain";
import { storekeeperDashboardLoader } from "@/stores/loaders/storekeeperDashboardLoader";
import {
  storesQueueLoader,
  storesQueueAction,
  stationSivsLoader,
} from "./loaders/store.loader";
import ServicesPage from "@/components/maintainance/ServicePage";
import { RouteLoaderFallback } from "@/components/RouteLoaderFallback";
import { StoreSivDetailPage } from "@/requisitions/pages/StoreSivDetailPage";
import { RequisitionVerificationPage } from "@/requisitions/pages/RequisitionVerificationPage";
import { SivIssuesListPage } from "@/requisitions/pages/SivIssuesListPage";
import { StoresSetupPage } from "@/stores/pages/setup/StoresSetupPage";
import { StoresProfilePage } from "./pages/account/StoresProfilePage";
import {
  balancesLoader,
  folioDetailLoader,
  folioListLoader,
} from "@/stores/loaders/ledger.loaders";

import { LedgerIndexPage } from "./components/ledger/LedgerIndexPage";
import { BalanceSummaryPage } from "./components/ledger/BalanceSummaryPage";
import { FolioDetailPage } from "./components/ledger/FolioDetailPage";
import { FolioPrintPage } from "./components/ledger/FolioPrintPage";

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
        path: "setup",
        HydrateFallback: RouteLoaderFallback,
        loader: storekeeperSetupLoader,
        Component: StoresSetupPage,
      },
      {
        path: "ledger/:folioId/print",
        HydrateFallback: RouteLoaderFallback,
        loader: requireStorekeeperLoader,
        Component: FolioPrintPage,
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
            element: <ServicesPage />,
          },
          {
            path: "profile",
            Component: StoresProfilePage,
          },
          {
            path: "account",
            Component: StoresProfilePage,
          },
          {
            path: "sivs/:sivId",
            Component: StoreSivDetailPage,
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
                    Component: StoreSivDetailPage,
                  },
                ],
              },
            ],
          },
          { path: "disposal", element: <ServicesPage /> },
          {
            path: "stock",
            children: [
              {
                index: true,
                Component: LedgerIndexPage,
                loader: folioListLoader,
              },
              {
                path: "balances",
                Component: BalanceSummaryPage,
                loader: balancesLoader,
              },
              {
                path: ":folioId",
                Component: FolioDetailPage,
                loader: folioDetailLoader,
              },
            ],
          },
          { path: "activity-log", element: <ServicesPage /> },
        ],
      },
    ],
  },
  {
    path: "stores",
    id: "stores-siv-alias-root",
    Component: StoresLayout,
    loader: requireStorekeeperLoader,
    children: [
      {
        path: "sivs/:sivId",
        Component: StoreSivDetailPage,
      },
    ],
  },
];
