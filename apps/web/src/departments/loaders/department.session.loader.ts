/**
 * @file Root session loader for authenticated Department portal routes.
 */
import { redirect, type LoaderFunctionArgs } from "react-router";
import { apiRequest } from "@/lib/api";
import {
  DEPARTMENT_ROLES,
  type DepartmentSessionLoaderData,
  type DepartmentSessionUser,
} from "../types/auth.types.department";
import { hasAnyRole } from "../utils/role.util";

interface DepartmentSessionApiResponse {
  data?: {
    user?:
      | (DepartmentSessionUser & {
          fullname?: string;
          pendingSteps?: string[];
          requiredSteps?: string[];
        })
      | null;
    pendingSteps?: string[];
    requiredSteps?: string[];
  } | null;
}

/**
 * Validates the active session for the `department-root` layout route.
 * Redirects unauthenticated users to `/department`, limited sessions to `/department/setup`,
 * and non-department users to `/`.
 */
export async function departmentSessionLoader({
  request,
}: LoaderFunctionArgs): Promise<DepartmentSessionLoaderData> {
  const url = new URL(request.url);
  const redirectTo = encodeURIComponent(`${url.pathname}${url.search}`);

  let response: DepartmentSessionApiResponse;
  try {
    response = await apiRequest<DepartmentSessionApiResponse>({
      url: "/department/auth/session",
      method: "GET",
      withCredentials: true,
    });
  } catch {
    throw redirect(`/department?redirectTo=${redirectTo}`);
  }

  const sessionData = response?.data ?? null;
  const rawUser = sessionData?.user ?? null;

  if (!rawUser) {
    throw redirect(`/department?redirectTo=${redirectTo}`);
  }

  const pendingSteps =
    sessionData?.pendingSteps ??
    sessionData?.requiredSteps ??
    rawUser.pendingSteps ??
    rawUser.requiredSteps ??
    [];

  if (pendingSteps.length > 0) {
    throw redirect("/department/setup");
  }

  // Normalize fullName in case backend serializer still emits lowercase fullname
  const user: DepartmentSessionUser = {
    ...rawUser,
    fullName: rawUser.fullName ?? rawUser.fullname ?? rawUser.username,
  };

  if (!hasAnyRole(user, DEPARTMENT_ROLES)) {
    throw redirect("/");
  }

  return { user, pendingSteps };
}
