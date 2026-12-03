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
import { RequireAuth } from "./guards/RequireAuth";

export const router = createBrowserRouter([
  {
    path: "/",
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
        children: [
          {
            index: true,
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
                        element: (
                          <div>Requisitions Verification Placeholder</div>
                        ),
                      },
                      {
                        path: "issues",
                        element: <div>Requisitions Issues Placeholder</div>,
                      },
                    ],
                  },
                  {
                    path: "disposal",
                    element: <div>Disposal Placeholder</div>,
                  },
                  {
                    path: "stock",
                    element: <div>Stock Placeholder</div>,
                  },
                  {
                    path: "activity-log",
                    element: <div>Activity Log Placeholder</div>,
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
