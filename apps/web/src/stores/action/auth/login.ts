/**
 * @file src/stores/action/auth/login.ts
 * @description Action for `/storekeeper` login form redirecting pending onboarding accounts to `/storekeeper/setup`.
 */
import { type ActionFunctionArgs, redirect } from "react-router";
import { ApiError, apiRequest } from "@/lib/api";
import type { AuthActionData } from "@/components/auth/StaffSignInForm";
import type { StoresSetupStep } from "@/stores/types/auth.types.stores";

const VALID_STEPS: StoresSetupStep[] = [
  "CHANGE_PASSWORD",
  "ENROL_MFA",
  "VERIFY_MFA",
];

function extractSteps(payload: unknown): StoresSetupStep[] {
  const rec =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : {};
  const data =
    rec.data && typeof rec.data === "object"
      ? (rec.data as Record<string, unknown>)
      : rec;

  const raw = data.requiredSteps ?? data.pendingSteps;
  if (!Array.isArray(raw)) return [];
  return raw.filter((s): s is StoresSetupStep =>
    VALID_STEPS.includes(s as StoresSetupStep),
  );
}

export async function storekeeperLoginAction({
  request,
}: ActionFunctionArgs): Promise<Response | AuthActionData> {
  const formData = await request.formData();
  const identifier = String(formData.get("identifier") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!identifier || !password) {
    return {
      errors: {
        general: "Enter your Storekeeper ID or email and password.",
      },
    };
  }

  try {
    const res = await apiRequest<unknown>({
      url: "/stores/auth/login",
      method: "POST",
      data: {
        identifier,
        username: identifier,
        password,
      },
    });

    const requiredSteps = extractSteps(res);
    if (requiredSteps.length > 0) {
      return redirect("/storekeeper/setup");
    }

    return redirect("/storekeeper/dashboard");
  } catch (err: unknown) {
    if (err instanceof ApiError) {
      return {
        errors: {
          general: err.message,
        },
      };
    }
    return {
      errors: {
        general: "Sign-in failed. Check your credentials and try again.",
      },
    };
  }
}
