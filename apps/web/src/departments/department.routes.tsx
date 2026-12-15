/**
 * @file React Router configuration for the Department portal.
 */
import { type RouteObject } from "react-router";
import { ReauthProvider } from "@/lib/reauth/ReauthContext";
import { DepartmentSignIn } from "./pages/auth/DepartmentSignIn";
import { departmentLoginAction } from "./actions/login";
import { departmentSessionLoader } from "./loaders/department.session.loader";
import { RequireDepartmentRole } from "./guards/RequireDepartmentAuth";
import { DepartmentMainDashboard } from "./dashboard/DepartmentMainDashboard";
import { DepartmentLayout } from "./layouts/DepartmentLayout";
import { NewRequisitionWizard } from "@/requisitions/pages/NewRequisitionWizard";
import { HeadApprovalInboxPage } from "@/requisitions/pages/HeadApprovalInboxPage";
import { DepartmentSetupPage } from "./pages/setup/DepartmentSetupPage";
import { DepartmentProfilePage } from "./pages/profile/DepartmentProfilePage";
import { DepartmentRequisitionsPage } from "@/requisitions/pages/DepartmentRequisitionsPage";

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
        path: "setup",
        element: <DepartmentSetupPage />,
      },
      {
        id: "department-root",
        loader: departmentSessionLoader,
        element: (
          <ReauthProvider mfaEnabled>
            <DepartmentLayout />
          </ReauthProvider>
        ),
        children: [
          {
            path: "dashboard",
            element: <DepartmentMainDashboard />,
          },
          {
            path: "requisitions",
            children: [
              { index: true, element: <DepartmentRequisitionsPage /> },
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
            element: <DepartmentProfilePage />,
          },
        ],
      },
    ],
  },
];
