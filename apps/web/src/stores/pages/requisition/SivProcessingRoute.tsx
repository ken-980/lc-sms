import { useRouteLoaderData } from "react-router";
import type { requireStorekeeperLoader } from "@/stores/loaders/requireStorekeeperLoader";
import { SivProcessingPage } from "./SivProcessingPage";

export function SivProcessingRoute() {
  const loaderData = useRouteLoaderData<typeof requireStorekeeperLoader>(
    "storekeeper-root",
  );
  const user = loaderData?.user;

  return (
    <SivProcessingPage
      currentUserId={user?.id ?? ""}
      isSeniorStorekeeper={
        user?.roles.includes("SENIOR_STORE_KEEPER") ?? false
      }
    />
  );
}
