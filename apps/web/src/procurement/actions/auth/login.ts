// procurement/actions/auth/login.ts
import { apiRequest } from "@/lib/api";
import { redirect } from "react-router";
import type { ActionFunctionArgs } from "react-router";

interface ProcurementLoginResponse {
  data: {
    user: {
      id: string;
      username: string;
      roles: string[];
    } | null;
    requiredSteps: string[];
  };
}

export async function procurementLoginAction({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const identifier = String(formData.get("identifier") ?? "");
  const password = String(formData.get("password") ?? "");

  try {
    const response = await apiRequest<ProcurementLoginResponse>({
      url: "/procurement/auth/login",
      method: "POST",
      data: { identifier, password },
      withCredentials: true,
    });

    if (response.data.requiredSteps.length > 0) {
      return redirect("/procurement/setup"); // adjust to your setup route
    }

    return redirect("/procurement/dashboard");
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Login failed.",
    };
  }
}
