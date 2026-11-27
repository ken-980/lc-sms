export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    status: number,
    message: string,
    options: {
      code?: string;
      details?: unknown;
      cause?: unknown;
    } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "HttpError";
    this.status = status;
    this.code = options.code ?? "HTTP_ERROR";
    this.details = options.details;
  }

  static badRequest(message = "Invalid request", details?: unknown) {
    return new HttpError(400, message, { code: "BAD_REQUEST", details });
  }

  static unauthorized(message = "Authentication required") {
    return new HttpError(401, message, { code: "UNAUTHORIZED" });
  }

  static forbidden(
    message = "You do not have permission to perform this action",
  ) {
    return new HttpError(403, message, { code: "FORBIDDEN" });
  }

  static notFound(message = "Resource not found") {
    return new HttpError(404, message, { code: "NOT_FOUND" });
  }

  static conflict(message = "The request conflicts with an existing resource") {
    return new HttpError(409, message, { code: "CONFLICT" });
  }
}
