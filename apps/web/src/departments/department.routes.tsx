/**
 * @file React Router configuration for the Department portal.
 */
import { type RouteObject } from "react-router";
import { DepartmentSignIn } from "./pages/auth/DepartmentSignIn";
// import { departmentLoginAction } from "./actions/login";
// import { departmentSessionLoader } from "./loaders/departmentSessionLoader";
// import { RequireDepartmentRole } from "./guards/RequireDepartmentRole";
// import { DepartmentLayout } from "./layouts/DepartmentLayout";
// import { DepartmentMainDashboard } from "./pages/DepartmentMainDashboard";
import { departmentLoginAction } from "./actions/login";
import { departmentSessionLoader } from "./loaders/department.session.loader";
import { RequireDepartmentRole } from "./guards/RequireDepartmentAuth";
import { DepartmentMainDashboard } from "./dashboard/DepartmentMainDashboard";
import { DepartmentLayout } from "./layouts/DepartmentLayout";
import { NewRequisitionWizard } from "@/requisitions/pages/NewRequisitionWizard";
import ServicesPage from "@/components/maintainance/ServicePage";
import { HeadApprovalInboxPage } from "@/requisitions/pages/HeadApprovalInboxPage";

export const departmentRoutes: RouteObject[] = [
  {
    path: "department",
    children: [
      {
        index: true,
        Component: DepartmentSignIn,
        action: departmentLoginAction,
      },
      {
        id: "department-root",
        loader: departmentSessionLoader,
        Component: DepartmentLayout,
        children: [
          {
            path: "dashboard",
            element: <DepartmentMainDashboard />,
          },
          {
            path: "requisitions",
            children: [
              { index: true, element: <ServicesPage /> },
              { path: "new", element: <NewRequisitionWizard /> },
              {
                element: (
                  <RequireDepartmentRole allowedRoles={["DEPARTMENT_HEAD"]} />
                ),
                children: [
                  {
                    path: "approvals",
                    element: <HeadApprovalInboxPage />,
                  },
                ],
              },
            ],
          },
          {
            path: "catalogue",
            element: <div>Item Catalogue</div>,
          },
          {
            path: "issued-items",
            element: <div>Issued Items</div>,
          },
          {
            path: "returns",
            element: <div>Returns</div>,
          },
          {
            path: "notifications",
            element: <div>Notifications</div>,
          },
          {
            path: "profile",
            element: <div>Profile</div>,
          },
          // Head-only route branch
        ],
      },
    ],
  },
];
