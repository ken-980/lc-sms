/**
 * This action reads the form data submitted by the sign-in forms, invokes your apiRequest  helper (triggering the automatic CSRF token fetch and header injection), and redirects upon success or returns validation/error messages to the UI.
 *
 * @file Admin Login Action for React Router data mode.
 */
import { redirect, type ActionFunctionArgs } from "react-router";
import { apiRequest, ApiError } from "@/lib/api"; // Adjust path to your apiRequest file

export async function adminLoginAction({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const identifier = formData.get("identifier");
  const password = formData.get("password");
  const roleType = formData.get("roleType"); // "super-admin" or "sys-admin"

  try {
    // Axios interceptor automatically calls GET /csrf if missing,
    // then attaches X-CSRF-Token and sends withCredentials: true.
    await apiRequest({
      url: "/admin/auth/login",
      method: "POST",
      data: {
        identifier,
        password,
        expectedRole:
          roleType === "super-admin" ? "SUPER_ADMIN" : "SYSTEM_ADMIN",
      },
    });
    console.log("login successful");
    // Redirect to admin dashboard on success
    return redirect("/admin/dashboard");
  } catch (error) {
    if (error instanceof ApiError) {
      return { error: error.message };
    }
    return { error: "An unexpected error occurred. Please try again." };
  }
}
