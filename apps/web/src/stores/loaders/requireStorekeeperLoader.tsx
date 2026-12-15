/**
 * @file src/stores/loaders/requireStorekeeperLoader.ts
 * @description Session & first-login setup loaders for `/storekeeper` routes.
 */
import { redirect } from "react-router";
import { ApiError } from "@/lib/api";
import { fetchStoresSession } from "@/stores/api/stores.auth.api";
import type {
  StoresSessionLoaderData,
  StoresSetupLoaderData,
} from "@/stores/types/auth.types.stores";

export async function requireStorekeeperLoader(): Promise<StoresSessionLoaderData> {
  try {
    const session = await fetchStoresSession();
    if (!session.user) {
      throw redirect("/storekeeper");
    }
    if (session.pendingSteps.length > 0) {
      throw redirect("/storekeeper/setup");
    }
    return {
      user: session.user,
      pendingSteps: session.pendingSteps,
    };
  } catch (err: unknown) {
    if (err instanceof Response) throw err;
    if (err instanceof ApiError && err.status === 401) {
      throw redirect("/storekeeper");
    }
    throw redirect("/storekeeper");
  }
}

export async function storekeeperSetupLoader(): Promise<StoresSetupLoaderData> {
  try {
    const session = await fetchStoresSession();
    if (!session.user) {
      throw redirect("/storekeeper");
    }
    if (session.pendingSteps.length === 0) {
      throw redirect("/storekeeper/dashboard");
    }
    return {
      user: session.user,
      pendingSteps: session.pendingSteps,
    };
  } catch (err: unknown) {
    if (err instanceof Response) throw err;
    throw redirect("/storekeeper");
  }
}
