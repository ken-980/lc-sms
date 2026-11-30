import { Outlet, useLoaderData } from "react-router";

import type { requireAdminLoader } from "./requireAdmin.loader";

/** Renders protected admin routes. Access is decided by `requireAdminLoader`. */
export function RequireAdminAuth() {
  const { user } = useLoaderData<typeof requireAdminLoader>();
  return <Outlet context={{ user }} />;
}
