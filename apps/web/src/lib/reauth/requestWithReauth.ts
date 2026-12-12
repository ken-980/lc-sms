/**
 * @file requestWithReauth.ts
 * @description Wrapper around `apiRequest` that catches `REAUTH_REQUIRED` / `MFA_REQUIRED` and retries once.
 */
import type { AxiosRequestConfig } from "axios";
import { ApiError, apiRequest } from "@/lib/api";
import { invokeSharedReauth } from "./ReauthContext";

/**
 * Executes an API request and, if the server responds with `REAUTH_REQUIRED` or `MFA_REQUIRED`,
 * prompts for re-authentication and retries the request once.
 */
export async function requestWithReauth<T>(
  config: AxiosRequestConfig,
): Promise<T> {
  try {
    return await apiRequest<T>(config);
  } catch (err: unknown) {
    const isReauthError =
      err instanceof ApiError &&
      err.status === 401 &&
      (err.code === "REAUTH_REQUIRED" || err.code === "MFA_REQUIRED");

    if (!isReauthError) {
      throw err;
    }

    await invokeSharedReauth({ requireOtp: err.code === "MFA_REQUIRED" });
    return await apiRequest<T>(config);
  }
}
