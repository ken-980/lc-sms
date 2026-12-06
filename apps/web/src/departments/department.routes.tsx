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
              { index: true, element: <div>My Requisitions</div> },
              { path: "new", element: <div>New Requisition</div> },
              {
                element: (
                  <RequireDepartmentRole
                    allowedRoles={["DEPARTMENT_HEAD"]}
                    redirectTo="/department/dashboard"
                  />
                ),
                children: [
                  {
                    path: "approvals",
                    element: <div>Department Head Approvals</div>,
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
          //   {
          //     element: (
          //       <RequireDepartmentRole
          //         allowedRoles={["DEPARTMENT_HEAD"]}
          //         redirectTo="/department/dashboard"
          //       />
          //     ),
          //     children: [
          //       {
          //         path: "approvals",
          //         element: <div>Department Head Approvals</div>,
          //       },
          //     ],
          //   },
        ],
      },
    ],
  },
];
