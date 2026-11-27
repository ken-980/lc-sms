import axios, { type AxiosRequestConfig } from "axios";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "",
  withCredentials: true,
  timeout: 15_000,
  headers: { "Content-Type": "application/json" },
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
        return Promise.reject(new ApiError(0, "The request timed out. Try again."));
      }

      return Promise.reject(
        new ApiError(0, "Cannot reach the server. Check your connection."),
      );
    }

    return Promise.reject(error);
  },
);

export async function apiRequest<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await client.request<T>(config);
  return response.data;
}