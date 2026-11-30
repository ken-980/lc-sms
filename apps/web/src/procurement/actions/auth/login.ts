import { submitLoginRequest } from "@/shared/actions/loginRequest";
import type { ActionFunctionArgs } from "react-router";

export async function procurementLoginAction({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  return submitLoginRequest(
    "/api/auth/procurement/login",
    "/procurement/dashboard",
    formData,
  );
}
