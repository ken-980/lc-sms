/**
 * @file api.ts
 * @description Shared HTTP client, normalized ApiError, envelope unwrapping helpers, and CSRF/401 handling.
 */
import axios, { type AxiosRequestConfig } from "axios";

/** Base version prefix for v1 API endpoints. */
export const API_V1_PREFIX = import.meta.env.VITE_API_URL ?? "";

/** Expected field error map returned inside error details. */
export type ApiFieldErrors = Record<string, string[] | string>;

/** Normalized backend error body shape. */
export interface BackendErrorPayload {
  error?: {
    code?: string;
    message?: string;
    requestId?: string;
    details?: {
      fields?: ApiFieldErrors;
      [key: string]: unknown;
    };
  };
  message?: string;
  code?: string;
  requestId?: string;
}

/** Success envelope with a single resource payload. */
export interface DataEnvelope<T> {
  data: T;
}

/** Success envelope with paginated or list metadata. */
export interface PaginatedEnvelope<T, M = Record<string, unknown>> {
  data: T;
  meta?: M;
}

/** Callback invoked when a session is missing/expired (`401` non-reauth). */
export type UnauthorizedHandler = (error: ApiError) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Registers a global handler for expired or missing sessions (`401`).
 */
export function setUnauthorizedHandler(
  handler: UnauthorizedHandler | null,
): void {
  unauthorizedHandler = handler;
}

/**
 * Represents an error returned by or encountered during an API request.
 */
export class ApiError extends Error {
  /** HTTP response status code, or `0` for network/timeout/client errors. */
  status: number;
  /** Backend ErrorCode string when available (e.g., `REAUTH_REQUIRED`, `INVALID_MFA_CODE`). */
  code?: string;
  /** Structured error details or field-level validation messages from the server. */
  details?: Record<string, unknown>;
  /** Correlation request ID returned by the backend error handler. */
  requestId?: string;

  /**
   * Creates a normalized API error.
   */
  constructor(
    status: number,
    message: string,
    options?: {
      code?: string;
      details?: Record<string, unknown>;
      requestId?: string;
    },
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = options?.code;
    this.details = options?.details;
    this.requestId = options?.requestId;
  }
}

/**
 * Extracts normalized field error strings from an `ApiError` for inline form rendering.
 */
export function extractFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !error.details) {
    return {};
  }

  const rawFields = (error.details as { fields?: unknown }).fields;
  if (!rawFields || typeof rawFields !== "object") {
    return {};
  }

  const result: Record<string, string> = {};
  for (const [field, value] of Object.entries(
    rawFields as Record<string, unknown>,
  )) {
    if (Array.isArray(value)) {
      const firstString = value.find(
        (item): item is string => typeof item === "string",
      );
      if (firstString) {
        result[field] = firstString;
      }
    } else if (typeof value === "string") {
      result[field] = value;
    }
  }
  return result;
}

/**
 * Shared Axios client used for application API requests.
 */
const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "",
  withCredentials: true,
  timeout: 15_000,
  headers: { "Content-Type": "application/json" },
});

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
  return match ? decodeURIComponent(match[2]) : null;
}

// Business rule: mutating requests must include X-CSRF-Token synced from the csrf-token cookie.
client.interceptors.request.use(async (config) => {
  // Ensure any legacy `/reauth` endpoint targets `/reauth/reauthenticate`
  if (typeof config.url === "string") {
    config.url = config.url.replace(/\/reauth\/?$/, "/reauth/reauthenticate");
  }

  const method = config.method?.toUpperCase();
  if (method && ["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    let token = getCookie("csrf-token");

    if (!token) {
      try {
        await client.get("/csrf");
        token = getCookie("csrf-token");
      } catch {
        return Promise.reject(
          new ApiError(
            0,
            "Security token initialization failed. Please refresh the page.",
            { code: "CSRF_INIT_FAILED" },
          ),
        );
      }
    }

    if (token) {
      config.headers["X-CSRF-Token"] = token;
    }
  }
  return config;
});

client.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        const body = error.response.data as BackendErrorPayload | undefined;
        const errObj = body?.error;

        const message =
          (typeof errObj?.message === "string" && errObj.message) ||
          (typeof body?.message === "string" && body.message) ||
          "Request failed";

        const code =
          (typeof errObj?.code === "string" && errObj.code) ||
          (typeof body?.code === "string" && body.code) ||
          undefined;

        const requestId =
          (typeof errObj?.requestId === "string" && errObj.requestId) ||
          (typeof body?.requestId === "string" && body.requestId) ||
          undefined;

        const details =
          errObj?.details && typeof errObj.details === "object"
            ? (errObj.details as Record<string, unknown>)
            : undefined;

        const apiError = new ApiError(error.response.status, message, {
          code,
          details,
          requestId,
        });

        // Business rule: 401 without REAUTH_REQUIRED indicates missing/expired session.
        if (error.response.status === 401 && code !== "REAUTH_REQUIRED") {
          unauthorizedHandler?.(apiError);
        }

        return Promise.reject(apiError);
      }

      if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
        return Promise.reject(
          new ApiError(0, "The request timed out. Try again.", {
            code: "TIMEOUT",
          }),
        );
      }

      return Promise.reject(
        new ApiError(0, "Cannot reach the server. Check your connection.", {
          code: "NETWORK_ERROR",
        }),
      );
    }

    return Promise.reject(error);
  },
);

/**
 * Sends an HTTP request and returns the raw response body.
 */
export async function apiRequest<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await client.request<T>(config);
  return response.data;
}

/**
 * Unwraps a `{ data }` envelope while remaining compatible with direct payload responses.
 */
export async function unwrapData<T>(config: AxiosRequestConfig): Promise<T> {
  const payload = await apiRequest<DataEnvelope<T> | T>(config);
  if (payload && typeof payload === "object" && "data" in payload) {
    return (payload as DataEnvelope<T>).data;
  }
  return payload as T;
}

/**
 * Unwraps `{ data, meta }` list/paginated responses.
 */
export async function unwrapPaginated<T, M = Record<string, unknown>>(
  config: AxiosRequestConfig,
): Promise<{ data: T; meta?: M }> {
  const payload = await apiRequest<PaginatedEnvelope<T, M> | T>(config);
  if (payload && typeof payload === "object" && "data" in payload) {
    const env = payload as PaginatedEnvelope<T, M>;
    return { data: env.data, meta: env.meta };
  }
  return { data: payload as T };
}
