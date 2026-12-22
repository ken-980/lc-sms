// /**
//  * @file Storekeeper portal route configuration.
//  */
// import { type RouteObject } from "react-router";
// import { StoreKeeperSignIn } from "@/stores/pages/auth/StoreKeeperSignIn";
// import { storekeeperLoginAction } from "@/stores/action/auth/login";
// import { StoresLayout } from "@/stores/pages/auth/StoresLayout";
// import {
//   requireStorekeeperLoader,
//   storekeeperSetupLoader,
// } from "@/stores/loaders/requireStorekeeperLoader";
// import { StoresDashboardMain } from "@/stores/dashboard/StoresDashboardMain";
// import { storekeeperDashboardLoader } from "@/stores/loaders/storekeeperDashboardLoader";
// import {
//   storesQueueLoader,
//   storesQueueAction,
//   stationSivsLoader,
// } from "./loaders/store.loader";
// import ServicesPage from "@/components/maintainance/ServicePage";
// import { RouteLoaderFallback } from "@/components/RouteLoaderFallback";
// import { StoreSivDetailPage } from "@/requisitions/pages/StoreSivDetailPage";
// import { RequisitionVerificationPage } from "@/requisitions/pages/RequisitionVerificationPage";
// import { SivIssuesListPage } from "@/requisitions/pages/SivIssuesListPage";
// import { StoresSetupPage } from "@/stores/pages/setup/StoresSetupPage";
// import { StoresProfilePage } from "./pages/account/StoresProfilePage";
// import {
//   balancesLoader,
//   folioDetailLoader,
//   folioListLoader,
// } from "@/stores/loaders/ledger.loaders";

// import { BalanceSummaryPage } from "./components/ledger/BalanceSummaryPage";
// import { FolioDetailPage } from "./components/ledger/FolioDetailPage";
// import { LedgerIndexPage } from "./components/ledger/LedgerIndexPage";
// import { ItemsPage } from "./pages/stock/ItemsPage";
// import { FolioPrintPage } from "./components/ledger/FolioPrintPage";
// import { ContractsListPage } from "@/stores/pages/contracts/ContractsListPage";
// import { ContractCreatePage } from "@/stores/pages/contracts/ContractCreatePage";
// import { ContractDetailPage } from "@/stores/pages/contracts/ContractDetailPage";
// import { ReceiptsListPage } from "@/stores/pages/receipts/ReceiptsListPage";
// import { NewReceiptWizardPage } from "@/stores/pages/receipts/NewReceiptWizardPage";
// import { SrvDetailPage } from "@/stores/pages/receipts/SrvDetailPage";
// import { SrvPrintPage } from "@/stores/pages/receipts/SrvPrintPage";
// import { SrvVerificationQueuePage } from "@/stores/pages/verification/SrvVerificationQueuePage";
// import { SrvVerificationReviewPage } from "@/stores/pages/verification/SrvVerificationReviewPage";

// export const storeRoutes: RouteObject[] = [
//   {
//     path: "storekeeper",
//     HydrateFallback: RouteLoaderFallback,
//     children: [
//       {
//         index: true,
//         HydrateFallback: RouteLoaderFallback,
//         Component: StoreKeeperSignIn,
//         action: storekeeperLoginAction,
//       },
//       {
//         path: "setup",
//         HydrateFallback: RouteLoaderFallback,
//         loader: storekeeperSetupLoader,
//         Component: StoresSetupPage,
//       },
//       {
//         path: "ledger/:folioId/print",
//         HydrateFallback: RouteLoaderFallback,
//         loader: requireStorekeeperLoader,
//         Component: FolioPrintPage,
//       },
//       {
//         path: "receipts/:id/print",
//         HydrateFallback: RouteLoaderFallback,
//         loader: requireStorekeeperLoader,
//         Component: SrvPrintPage,
//       },

//       {
//         id: "storekeeper-root",
//         Component: StoresLayout,
//         loader: requireStorekeeperLoader,
//         children: [
//           {
//             path: "dashboard",
//             Component: StoresDashboardMain,
//             loader: storekeeperDashboardLoader,
//           },
//           {
//             path: "inventory",
//             element: <ServicesPage />,
//           },
//           {
//             path: "items",
//             Component: ItemsPage,
//           },
//           {
//             path: "contracts",
//             children: [
//               {
//                 index: true,
//                 Component: ContractsListPage,
//               },
//               {
//                 path: "new",
//                 Component: ContractCreatePage,
//               },
//               {
//                 path: ":id",
//                 Component: ContractDetailPage,
//               },
//             ],
//           },
//           {
//             path: "receipts",
//             children: [
//               {
//                 index: true,
//                 Component: ReceiptsListPage,
//               },
//               {
//                 path: "new",
//                 Component: NewReceiptWizardPage,
//               },
//               {
//                 path: "verification",
//                 children: [
//                   {
//                     index: true,
//                     Component: SrvVerificationQueuePage,
//                   },
//                   {
//                     path: ":id",
//                     Component: SrvVerificationReviewPage,
//                   },
//                 ],
//               },
//               {
//                 path: ":id",
//                 Component: SrvDetailPage,
//               },
//             ],
//           },
//           {
//             path: "profile",
//             Component: StoresProfilePage,
//           },
//           {
//             path: "account",
//             Component: StoresProfilePage,
//           },
//           {
//             path: "sivs/:sivId",
//             Component: StoreSivDetailPage,
//           },
//           {
//             path: "requisitions",
//             children: [
//               {
//                 path: "verification",
//                 Component: RequisitionVerificationPage,
//                 loader: storesQueueLoader,
//                 action: storesQueueAction,
//               },
//               {
//                 path: "issues",
//                 children: [
//                   {
//                     index: true,
//                     Component: SivIssuesListPage,
//                     loader: stationSivsLoader,
//                   },
//                   {
//                     path: ":id",
//                     Component: StoreSivDetailPage,
//                   },
//                 ],
//               },
//             ],
//           },
//           { path: "disposal", element: <ServicesPage /> },
//           {
//             path: "stock",
//             children: [
//               {
//                 index: true,
//                 Component: LedgerIndexPage,
//                 loader: folioListLoader,
//               },
//               {
//                 path: "balances",
//                 Component: BalanceSummaryPage,
//                 loader: balancesLoader,
//               },
//               {
//                 path: ":folioId",
//                 Component: FolioDetailPage,
//                 loader: folioDetailLoader,
//               },
//             ],
//           },
//           { path: "activity-log", element: <ServicesPage /> },
//         ],
//       },
//     ],
//   },
//   {
//     path: "stores",
//     id: "stores-siv-alias-root",
//     Component: StoresLayout,
//     loader: requireStorekeeperLoader,
//     children: [
//       {
//         path: "sivs/:sivId",
//         Component: StoreSivDetailPage,
//       },
//     ],
//   },
// ];

/**
 * @file Storekeeper portal route configuration (paper-style ledger books & simplified intake).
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
import { ItemsPage } from "@/stores/pages/stock/ItemsPage";
import { ReceiptsListPage } from "@/stores/pages/receipts/ReceiptsListPage";
import { NewReceiptWizardPage } from "@/stores/pages/receipts/NewReceiptWizardPage";
import { SrvDetailPage } from "@/stores/pages/receipts/SrvDetailPage";
import { SrvPrintPage } from "@/stores/pages/receipts/SrvPrintPage";
import { SrvVerificationQueuePage } from "@/stores/pages/verification/SrvVerificationQueuePage";
import { SrvVerificationReviewPage } from "@/stores/pages/verification/SrvVerificationReviewPage";
import { LedgersHomePage } from "@/stores/pages/ledger/LedgersHomePage";
import { LedgerBooksPage } from "@/stores/pages/ledger/LedgerBooksPage";
import { LedgerBookDetailPage } from "@/stores/pages/ledger/LedgerBookDetailPage";
import { LedgerPageViewPage } from "@/stores/pages/ledger/LedgerPageViewPage";
import { LedgerEntryDetailsPage } from "@/stores/pages/ledger/LedgerEntryDetailsPage";
// import { YearEndPage } from "@/stores/pages/ledger/YearEndPage";
import { YearEndPage } from "./components/ledger/YearEndPage";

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
        path: "receipts/:id/print",
        HydrateFallback: RouteLoaderFallback,
        loader: requireStorekeeperLoader,
        Component: SrvPrintPage,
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
            path: "items",
            Component: ItemsPage,
          },
          {
            path: "receipts",
            children: [
              { index: true, Component: ReceiptsListPage },
              { path: "new", Component: NewReceiptWizardPage },
              {
                path: "verification",
                children: [
                  { index: true, Component: SrvVerificationQueuePage },
                  { path: ":id", Component: SrvVerificationReviewPage },
                ],
              },
              { path: ":id", Component: SrvDetailPage },
            ],
          },
          { path: "profile", Component: StoresProfilePage },
          { path: "account", Component: StoresProfilePage },
          { path: "sivs/:sivId", Component: StoreSivDetailPage },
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
                  { path: ":id", Component: StoreSivDetailPage },
                ],
              },
            ],
          },
          {
            path: "stock",
            children: [
              { index: true, Component: LedgersHomePage },
              { path: "books", Component: LedgerBooksPage },
              { path: "books/:bookId", Component: LedgerBookDetailPage },
              {
                path: "books/:bookId/pages/:pageNumber",
                Component: LedgerPageViewPage,
              },
              { path: "year-end", Component: YearEndPage },
            ],
          },
          { path: "disposal", element: <ServicesPage /> },
          { path: "activity-log", element: <ServicesPage /> },
        ],
      },
    ],
  },
  {
    path: "stores",
    id: "stores-ledger-entries-root",
    Component: StoresLayout,
    loader: requireStorekeeperLoader,
    children: [
      { path: "sivs/:sivId", Component: StoreSivDetailPage },
      { path: "ledger/entries/:id", Component: LedgerEntryDetailsPage },
    ],
  },
];
