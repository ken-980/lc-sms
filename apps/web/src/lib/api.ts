/**
 * Provides the shared HTTP client and request helpers for the web application.
 *
 * This module configures Axios with the application base URL, credential support,
 * request timeouts, and response error normalization.
 */
import axios, { type AxiosRequestConfig } from "axios";

/**
 * Represents an error returned by or encountered during an API request.
 */
export class ApiError extends Error {
  /**
   * HTTP response status code, or `0` when no HTTP response was received.
   */
  status: number;

  /**
   * Creates an API error.
   *
   * @param status - HTTP response status code, or `0` for network and timeout errors.
   * @param message - Human-readable description of the request failure.
   */
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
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

// Helper to extract cookie by name on the client side
function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
  return match ? decodeURIComponent(match[2]) : null;
}

// Request Interceptor: Attach CSRF token on mutating requests
client.interceptors.request.use(async (config) => {
  const method = config.method?.toUpperCase();
  if (method && ["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    let token = getCookie("csrf-token");

    // If token doesn't exist yet, fetch it dynamically before sending the request
    if (!token) {
      try {
        await client.get("/csrf");
        token = getCookie("csrf-token");
      } catch (err) {
        // Stop the request entirely and reject before sending
        return Promise.reject(
          new ApiError(
            0,
            "Security token initialization failed. Please refresh the page.",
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
        const body = error.response.data as { message?: unknown } | undefined;
        const message =
          typeof body?.message === "string" ? body.message : "Request failed";

        return Promise.reject(new ApiError(error.response.status, message));
      }

      if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
        return Promise.reject(
          new ApiError(0, "The request timed out. Try again."),
        );
      }

      return Promise.reject(
        new ApiError(0, "Cannot reach the server. Check your connection."),
      );
    }

    return Promise.reject(error);
  },
);

/**
 * Sends an HTTP request and returns the response body.
 *
 * @typeParam T - Expected type of the response body.
 * @param config - Axios request configuration.
 * @returns A promise that resolves with the response body.
 * @throws {ApiError} When the server returns an error, or the request times out or cannot reach the server.
 */
export async function apiRequest<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await client.request<T>(config);
  return response.data;
}
