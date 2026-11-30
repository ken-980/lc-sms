import { redirect, type LoaderFunctionArgs } from "react-router";

import { getAdminSession } from "@/admin/api/admin.auth.api";

const ADMIN_ROLES = ["SUPER_ADMIN", "SYSTEM_ADMIN"];

/**
 * Loader for the protected admin route group.
 *
 * Redirects to the admin sign-in page when there is no session or the user
 * lacks an administrative role. Returns the user to nested routes otherwise.
 * Child routes that have their own loaders must not assume this ran first,
 * because React Router runs loaders in parallel.
 */
export async function requireAdminLoader({ request }: LoaderFunctionArgs) {
  const user = await getAdminSession();

  if (!user) {
    const url = new URL(request.url);
    const redirectTo = encodeURIComponent(url.pathname + url.search);
    console.log(redirectTo);
    throw redirect(`/admin?redirectTo=${redirectTo}`);
  }

  if (!user.roles.some((role) => ADMIN_ROLES.includes(role))) {
    throw redirect("/");
  }

  return { user };
}
