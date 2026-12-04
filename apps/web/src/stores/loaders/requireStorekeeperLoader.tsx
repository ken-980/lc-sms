import { redirect, type LoaderFunctionArgs } from "react-router";
import { getStorekeeperSession } from "@/stores/api/stores.auth.api";
import type { StoresSessionUser } from "../types/auth.types.stores";

const STOREKEEPER_ROLES = ["STORE_KEEPER"];

type RequireStorekeeperLoaderData = {
  user: StoresSessionUser;
};

export async function requireStorekeeperLoader({
  request,
}: LoaderFunctionArgs): Promise<RequireStorekeeperLoaderData> {
  const user = await getStorekeeperSession();

  if (!user) {
    const url = new URL(request.url);
    const redirectTo = encodeURIComponent(url.pathname + url.search);
    throw redirect(`/storekeeper?redirectTo=${redirectTo}`);
  }

  if (!user.roles.some((role) => STOREKEEPER_ROLES.includes(role))) {
    throw redirect("/");
  }
  // console.log(user);
  return { user };
}
