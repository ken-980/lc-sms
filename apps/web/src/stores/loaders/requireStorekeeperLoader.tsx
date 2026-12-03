import { redirect, type LoaderFunctionArgs } from "react-router";
import { getStorekeeperSession } from "@/stores/api/stores.auth.api";

const STOREKEEPER_ROLES = ["STORE_KEEPER"];

export async function requireStorekeeperLoader({
  request,
}: LoaderFunctionArgs) {
  const user = await getStorekeeperSession();

  if (!user) {
    const url = new URL(request.url);
    const redirectTo = encodeURIComponent(url.pathname + url.search);
    throw redirect(`/storekeeper?redirectTo=${redirectTo}`);
  }

  if (!user.roles.some((role) => STOREKEEPER_ROLES.includes(role))) {
    console.log("throwing to /");
    throw redirect("/");
  }

  return { user };
}
