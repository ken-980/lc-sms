import type { ActionFunctionArgs } from "react-router";
import { submitLoginRequest } from "@/shared/actions/loginRequest";

export async function departmentLoginAction({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  return submitLoginRequest(
    "/api/auth/department/login",
    "/department/dashboard",
    formData,
  );
}
