import { redirect } from "react-router";
import type { AuthActionData } from "@/components/auth/StaffSignInForm";

export async function submitLoginRequest(
  endpoint: string,
  redirectTo: string,
  formData: FormData,
): Promise<Response | AuthActionData> {
  const identifier = String(formData.get("identifier") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!identifier || !password) {
    return {
      errors: {
        identifier: !identifier ? "Identifier is required" : undefined,
        password: !password ? "Password is required" : undefined,
      },
    };
  }

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password }),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        errors: {
          general: data.message || "Invalid credentials. Please try again.",
        },
      };
    }

    // Save token/session if needed (e.g., localStorage.setItem("token", data.token))
    return redirect(redirectTo);
  } catch {
    return {
      errors: {
        general: "Unable to connect to the server. Check your connection.",
      },
    };
  }
}
