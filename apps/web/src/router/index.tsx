import { createBrowserRouter } from "react-router";
import { storeRoutes } from "@/store/store.routes";
import { departmentRoutes } from "@/departments/department.routes";
import { adminRoutes } from "@/admin/admin.routes";

// Temporary Login page placeholder until auth feature is wired up
const LoginPage = () => (
  <div className="flex h-screen items-center justify-center">
    <h1 className="text-2xl font-bold">Lands Commission Stores - Login</h1>
  </div>
);

export const router = createBrowserRouter([
  {
    path: "/",
    element: <LoginPage />,
  },
  ...departmentRoutes,
  ...storeRoutes,
  ...adminRoutes,
]);
