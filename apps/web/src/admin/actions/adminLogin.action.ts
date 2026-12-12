/**
 * @file adminLogin.action.ts
 * @description React Router action for admin sign-in; redirects to /admin/setup when setup steps are required.
 */
import { redirect, type ActionFunctionArgs } from "react-router";
import { apiRequest, ApiError } from "@/lib/api";
import type { SetupStepCode } from "@/admin/types/setup.types";

interface AdminLoginResponseBody {
  data?: {
    requiredSteps?: SetupStepCode[];
    pendingSteps?: SetupStepCode[];
  };
  requiredSteps?: SetupStepCode[];
  pendingSteps?: SetupStepCode[];
}

/**
 * Submits credentials to /admin/auth/login and routes to /admin/setup if requiredSteps
 * is non-empty, or /admin/dashboard once ready.
 */
export async function adminLoginAction({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const identifier = formData.get("identifier");
  const password = formData.get("password");
  const roleType = formData.get("roleType"); // "super-admin" or "sys-admin"

  try {
    const response = await apiRequest<AdminLoginResponseBody>({
      url: "/admin/auth/login",
      method: "POST",
      data: {
        identifier,
        password,
        expectedRole:
          roleType === "super-admin" ? "SUPER_ADMIN" : "SYSTEM_ADMIN",
      },
    });

    const steps =
      response?.data?.requiredSteps ??
      response?.data?.pendingSteps ??
      response?.requiredSteps ??
      response?.pendingSteps ??
      [];

    if (steps.length > 0) {
      return redirect("/admin/setup");
    }

    return redirect("/admin/dashboard");
  } catch (error) {
    if (error instanceof ApiError) {
      return { error: error.message };
    }
    return { error: "An unexpected error occurred. Please try again." };
  }
}
