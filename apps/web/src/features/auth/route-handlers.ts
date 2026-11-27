import { redirect, type ActionFunctionArgs } from "react-router";

import { ApiError } from "@/lib/api";
import { getSession, login, logout } from "./api/auth.api";
import {
  areaEntry,
  areaForRoles,
  areaHome,
  portals,
  type Area,
  type Portal,
} from "./portals";
import { loginSchema } from "./schemas/login.schema";

export type LoginActionData = {
  formError?: string;
  fieldErrors?: {
    identifier?: string[];
    password?: string[];
  };
};

async function redirectIfAuthenticated() {
  const user = await getSession();
  if (user) throw redirect(areaHome[areaForRoles(user.roles)]);
}

export async function entryLoader() {
  await redirectIfAuthenticated();
  return null;
}

export function createLoginLoader(portal: Portal) {
  return async () => {
    await redirectIfAuthenticated();
    return { portal };
  };
}

export function requireArea(area: Area) {
  return async () => {
    const user = await getSession();
    if (!user) throw redirect(areaEntry[area]);

    const actual = areaForRoles(user.roles);
    if (actual !== area) throw redirect(areaHome[actual]);

    return user;
  };
}

export function createLoginAction(portal: Portal) {
  return async ({
    request,
  }: ActionFunctionArgs): Promise<LoginActionData | Response> => {
    const formData = await request.formData();
    const parsed = loginSchema.safeParse(Object.fromEntries(formData));

    if (!parsed.success) {
      return { fieldErrors: parsed.error.flatten().fieldErrors };
    }

    try {
      await login({ ...parsed.data, portal });
    } catch (error) {
      if (error instanceof ApiError) {
        return {
          formError:
            error.status === 401
              ? "Incorrect credentials. Check your details and try again."
              : error.message,
        };
      }
      throw error;
    }

    return redirect(areaHome[portals[portal].area]);
  };
}

export function createLogoutAction(area: Area) {
  return async () => {
    await logout();
    return redirect(areaEntry[area]);
  };
}