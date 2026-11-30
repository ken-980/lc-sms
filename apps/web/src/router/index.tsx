import { createBrowserRouter } from "react-router";

import { DepartmentSignIn } from "@/departments/pages/auth/DepartmentSignIn";
import { ProcurementSignIn } from "@/procurement/pages/auth/ProcurementSignIn";
import { StoreKeeperSignIn } from "@/stores/pages/auth/StoreKeeperSignIn";

// Actions Functions
import { departmentLoginAction } from "@/departments/actions/login";
import { procurementLoginAction } from "@/procurement/actions/auth/login";
import { storekeeperLoginAction } from "@/stores/action/auth/login";

export const router = createBrowserRouter([
  {
    path: "/",
    children: [
      {
        index: true,
        element: <DepartmentSignIn />,
        action: departmentLoginAction,
      },
      {
        path: "procurement",
        element: <ProcurementSignIn />,
        action: procurementLoginAction,
      },
      {
        path: "storekeeper",
        element: <StoreKeeperSignIn />,
        action: storekeeperLoginAction,
      },
    ],
  },
]);
