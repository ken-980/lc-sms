/**
 * @file stores.session.loader.ts
 * @description React Router loaders enforcing Stores authentication and first-login setup completion.
 */
import { redirect } from "react-router";
import { ApiError } from "@/lib/api";
import { fetchStoresSession } from "../api/stores.auth.api";
import type {
  StoresSessionLoaderData,
  StoresSetupLoaderData,
} from "../types/auth.types.stores";

const ALLOWED_STORES_ROLES = new Set([
  "SENIOR_STORE_KEEPER",
  "STORE_KEEPER",
  "STOCK_CONTROL_OFFICER",
  "STOCK_CONTROL",
]);

function hasStoresPortalRole(roles: string[]): boolean {
  return roles.some((role) => ALLOWED_STORES_ROLES.has(role));
}

/**
 * Guard loader for authenticated `/stores/*` portal routes (dashboard, requisitions, SIVs, stock).
 */
export async function storesSessionLoader(): Promise<StoresSessionLoaderData> {
  try {
    const session = await fetchStoresSession();
    if (!session.user) {
      throw redirect("/stores/login");
    }

    if (!hasStoresPortalRole(session.user.roles)) {
      throw redirect("/stores/login?error=unauthorized_role");
    }

    if (session.pendingSteps.length > 0) {
      throw redirect("/stores/setup");
    }

    return {
      user: session.user,
      pendingSteps: session.pendingSteps,
    };
  } catch (err: unknown) {
    if (err instanceof Response) {
      throw err;
    }
    if (err instanceof ApiError && err.status === 401) {
      throw redirect("/stores/login");
    }
    throw redirect("/stores/login");
  }
}

/**
 * Guard loader for `/stores/setup`.
 * Redirects unauthenticated visitors to `/stores/login` and completed accounts to `/stores/dashboard`.
 */
export async function storesSetupLoader(): Promise<StoresSetupLoaderData> {
  try {
    const session = await fetchStoresSession();
    if (!session.user) {
      throw redirect("/stores/login");
    }

    if (!hasStoresPortalRole(session.user.roles)) {
      throw redirect("/stores/login?error=unauthorized_role");
    }

    if (session.pendingSteps.length === 0) {
      throw redirect("/stores/dashboard");
    }

    return {
      user: session.user,
      pendingSteps: session.pendingSteps,
    };
  } catch (err: unknown) {
    if (err instanceof Response) {
      throw err;
    }
    throw redirect("/stores/login");
  }
}
