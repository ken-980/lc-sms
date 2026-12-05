/**
 * @file Root React Router configuration combining all actor mini-apps.
 */
import { createBrowserRouter, redirect } from "react-router";
import { adminRoutes } from "@/admin/admin.routes";
import { departmentRoutes } from "@/departments/department.routes";
import { RouteLoaderFallback } from "@/components/RouteLoaderFallback";
import { procurementRoutes } from "@/procurement/procurement.route";
import { storeRoutes } from "@/stores/store.route";

export const router = createBrowserRouter([
  {
    path: "/",
    HydrateFallback: RouteLoaderFallback,
    children: [
      {
        // Root index redirects or renders default landing entry point (Department Portal)
        index: true,
        loader: () => redirect("/department"),
      },
      // Modular Actor Portals
      ...departmentRoutes,
      ...procurementRoutes,
      ...storeRoutes,
    ],
  },
  // Admin mini-app (mounted at /admin)
  ...adminRoutes,
]);
