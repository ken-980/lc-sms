/**
 * @file requestWithReauth.ts
 * @description Wrapper around `apiRequest` that catches `REAUTH_REQUIRED` / `MFA_REQUIRED` and retries once.
 */
import type { AxiosRequestConfig } from "axios";
import { ApiError, apiRequest } from "@/lib/api";
import { invokeSharedReauth } from "./ReauthContext";

const REAUTH_CODES = new Set(["REAUTH_REQUIRED", "MFA_REQUIRED"]);
const USER_ROLES_PUT_PATH = /\/admin\/users\/[^/?#]+\/roles(?:\?.*)?$/;

function getReauthCode(err: ApiError): string | undefined {
  if (err.code && REAUTH_CODES.has(err.code)) {
    return err.code;
  }
  const detailCode = err.details?.code;
  if (typeof detailCode === "string" && REAUTH_CODES.has(detailCode)) {
    return detailCode;
  }
  return undefined;
}

function normalizeConfig(config: AxiosRequestConfig): AxiosRequestConfig {
  const method = config.method?.toUpperCase();
  const url = typeof config.url === "string" ? config.url : "";

  if (method !== "PUT" || !USER_ROLES_PUT_PATH.test(url)) {
    return config;
  }

  let data = config.data;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return config;
    }
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return config;
  }

  const record = data as Record<string, unknown>;
  if (Array.isArray(record.roleCodes) || !Array.isArray(record.roles)) {
    return config;
  }

  return {
    ...config,
    data: {
      ...record,
      roleCodes: record.roles,
    },
  };
}

/**
 * Executes an API request and, if the server responds with `REAUTH_REQUIRED` or `MFA_REQUIRED`,
 * prompts for re-authentication and retries the request once.
 */
export async function requestWithReauth<T>(
  config: AxiosRequestConfig,
): Promise<T> {
  const normalizedConfig = normalizeConfig(config);

  try {
    return await apiRequest<T>(normalizedConfig);
  } catch (err: unknown) {
    if (!(err instanceof ApiError)) {
      throw err;
    }

    const reauthCode = getReauthCode(err);
    const isReauthStatus =
      err.status === 401 || err.status === 403 || err.status === 400;

    if (!reauthCode || !isReauthStatus) {
      throw err;
    }

    await invokeSharedReauth({ requireOtp: reauthCode === "MFA_REQUIRED" });

    console.log("[reauth] before retry", {
      url: normalizedConfig.url,
      data: normalizedConfig.data,
    });
    const retryResult = await apiRequest<T>(normalizedConfig);
    console.log("[reauth] retry succeeded", { url: normalizedConfig.url });
    return retryResult;
  }
}
