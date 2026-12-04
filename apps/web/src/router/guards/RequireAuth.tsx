import { Outlet, useLoaderData } from "react-router";
import type { SessionUser } from "@/admin/types/auth";
import { redirect } from "react-router";

type RequireAuthProps = {
  allowedRoles?: string[];
};

type RequireAuthLoaderData = {
  user: SessionUser;
};

export function RequireAuth({ allowedRoles }: RequireAuthProps) {
  const { user } = useLoaderData<RequireAuthLoaderData>();

  const isAuthorized =
    !allowedRoles || user.roles.some((role) => allowedRoles.includes(role));

  if (!isAuthorized) {
    throw redirect("/");
  }

  return <Outlet />;
}
