// departments/actions/login.ts
import { apiRequest } from "@/lib/api";
import { redirect } from "react-router";
import type { ActionFunctionArgs } from "react-router";

interface DepartmentLoginResponse {
  data: {
    user: {
      id: string;
      username: string;
      roles: string[];
    } | null;
    requiredSteps: string[];
  };
}

export async function departmentLoginAction({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const identifier = String(formData.get("identifier") ?? "");
  const password = String(formData.get("password") ?? "");

  try {
    const response = await apiRequest<DepartmentLoginResponse>({
      url: "/department/auth/login",
      method: "POST",
      data: { identifier, password },
      withCredentials: true,
    });

    if (response.data.requiredSteps.length > 0) {
      return redirect("/department/setup");
    }

    return redirect("/department/dashboard");
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Login failed.",
    };
  }
}
