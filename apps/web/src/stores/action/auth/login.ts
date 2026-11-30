import type { ActionFunctionArgs } from "react-router";
import { submitLoginRequest } from "@/shared/actions/loginRequest";

export async function storekeeperLoginAction({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  return submitLoginRequest(
    "/api/auth/storekeeper/login",
    "/storekeeper/dashboard",
    formData,
  );
}
