import { createBrowserRouter } from "react-router";

import { DepartmentSignIn } from "@/departments/pages/auth/DepartmentSignIn";
import { ProcurementSignIn } from "@/procurement/pages/auth/ProcurementSignIn";
import { StoreKeeperSignIn } from "@/stores/pages/auth/StoreKeeperSignIn";

// Actions Functions
import { departmentLoginAction } from "@/departments/actions/login";
import { procurementLoginAction } from "@/procurement/actions/auth/login";
import { storekeeperLoginAction } from "@/stores/action/auth/login";
import { adminRoutes } from "@/admin/admin.routes";
import { ProcurementDashboardHome } from "@/procurement/pages/dashboard/ProcurementDashboardMain";
import { StoresDashboardMain } from "@/stores/dashboard/StoresDashboardMain";
import { DepartmentMainDashboard } from "@/departments/dashboard/DepartmentMainDashboard";
import { StoresLayout } from "@/stores/pages/auth/StoresLayout";
import { requireStorekeeperLoader } from "@/stores/loaders/requireStorekeeperLoader";
import ServicesPage from "@/components/maintainance/ServicePage";
import { RouteLoaderFallback } from "@/components/RouteLoaderFallback";
import { storekeeperDashboardLoader } from "@/stores/loaders/storekeeperDashboardLoader";

export const router = createBrowserRouter([
  {
    path: "/",
    HydrateFallback: RouteLoaderFallback,
    children: [
      {
        // app index page => Login Page
        index: true,
        element: <DepartmentSignIn />,
        action: departmentLoginAction,
      },
      // procurement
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

      // stores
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
            children: [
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
                      {
                        path: "verification",
                        element: <ServicesPage />,
                      },
                      {
                        path: "issues",
                        element: <ServicesPage />,
                      },
                    ],
                  },
                  {
                    path: "disposal",
                    element: <ServicesPage />,
                  },
                  {
                    path: "stock",
                    element: <ServicesPage />,
                  },
                  {
                    path: "activity-log",
                    element: <ServicesPage />,
                  },
                ],
              },
            ],
          },
        ],
      },

      // departments
      {
        path: "department",
        children: [
          {
            index: true,
            Component: DepartmentSignIn,
            action: departmentLoginAction,
          },
          {
            path: "dashboard",
            element: <DepartmentMainDashboard />,
          },
        ],
      },
    ],
  },

  // admin routes only
  ...adminRoutes,
]);
