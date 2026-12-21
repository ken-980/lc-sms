// src/shared/http.errors.ts

/**
 * @file Application-level HTTP error type and factory helpers.
 * Throw these from services and controllers. The global error handler turns
 * them into the standard JSON error body.
 */

/**
 * Stable, machine-readable error codes. Share this with the frontend so the UI
 * can branch on `code` instead of parsing `message`.
 * @readonly
 */
export const ErrorCode = {
  BAD_REQUEST: "BAD_REQUEST",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHORIZED: "UNAUTHORIZED",
  MFA_REQUIRED: "MFA_REQUIRED",
  MFA_ALREADY_ENROLLED: "MFA_ALREADY_ENROLLED",
  INVALID_MFA_CODE: "INVALID_MFA_CODE",
  REAUTH_REQUIRED: "REAUTH_REQUIRED",
  SIGNATURE_IMAGE_REQUIRED: "SIGNATURE_IMAGE_REQUIRED",
  ACCOUNT_LOCKED: "ACCOUNT_LOCKED",
  FORBIDDEN: "FORBIDDEN",
  SEPARATION_OF_DUTIES: "SEPARATION_OF_DUTIES",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  INVALID_STATUS_TRANSITION: "INVALID_STATUS_TRANSITION",
  INSUFFICIENT_STOCK: "INSUFFICIENT_STOCK",
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE",
  UNSUPPORTED_MEDIA_TYPE: "UNSUPPORTED_MEDIA_TYPE",
  UNPROCESSABLE: "UNPROCESSABLE",
  TOO_MANY_REQUESTS: "TOO_MANY_REQUESTS",
  INVALID_REFERENCE: "INVALID_REFERENCE",
  DATABASE_CONSTRAINT: "DATABASE_CONSTRAINT",
  TRANSACTION_CONFLICT: "TRANSACTION_CONFLICT",
  DATABASE_ERROR: "DATABASE_ERROR",
  INTERNAL_SERVER_ERROR: "INTERNAL_SERVER_ERROR",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
  HTTP_ERROR: "HTTP_ERROR",
  CSRF_INVALID: "CSRF_INVALID",
  LEDGER_NO_OPEN_BOOK: "LEDGER_NO_OPEN_BOOK",
  LEDGER_CLOSED: "LEDGER_CLOSED",
  LEDGER_TYPE_REQUIRED: "LEDGER_TYPE_REQUIRED",
  LEDGER_BOOK_FULL: "LEDGER_BOOK_FULL",
  SIGNATURE_REQUIRED: "SIGNATURE_REQUIRED",
  INVOICE_PHOTO_REQUIRED: "INVOICE_PHOTO_REQUIRED",
  FOLIO_MISSING: "FOLIO_MISSING",
  DUPLICATE_INVOICE: "DUPLICATE_INVOICE",
  MISSING_REQUIRED_PHOTO: "MISSING_REQUIRED_PHOTO",
} as const;

/** Union of all known error code strings. */
export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

/**
 * Optional settings for an {@link HttpError}.
 * @typedef {object} HttpErrorOptions
 * @property {ErrorCodeValue} [code] Machine-readable code. Defaults to `HTTP_ERROR`.
 * @property {unknown} [details] Extra client-safe data (ignored for 5xx responses).
 * @property {unknown} [cause] Underlying error, kept for server logs only.
 */
export type HttpErrorOptions = {
  code?: ErrorCodeValue;
  details?: unknown;
  cause?: unknown;
};

/**
 * An expected, operational error carrying an HTTP status.
 *
 * @example
 * throw HttpError.conflict("Requisition is not awaiting approval", {
 *   code: ErrorCode.INVALID_STATUS_TRANSITION,
 *   details: { from: "DRAFT", to: "FULLY_ISSUED" },
 * });
 */
export class HttpError extends Error {
  /** HTTP status code sent to the client. */
  readonly status: number;
  /** Stable machine-readable code. */
  readonly code: ErrorCodeValue;
  /** Client-safe extra data. Never sent for 5xx. */
  readonly details?: unknown;
  /** True when `message` is safe to show to the client (all non-5xx errors). */
  readonly expose: boolean;

  /**
   * @param {number} status HTTP status code.
   * @param {string} message Client-safe message (for 5xx it is replaced by a generic one).
   * @param {HttpErrorOptions} [options]
   */
  constructor(status: number, message: string, options: HttpErrorOptions = {}) {
    super(
      message,
      options.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.name = "HttpError";
    this.status = status;
    this.code = options.code ?? ErrorCode.HTTP_ERROR;
    this.details = options.details;
    this.expose = status < 500;
  }

  /** @returns {HttpError} A 400 error. */
  static badRequest(message = "Invalid request", details?: unknown) {
    return new HttpError(400, message, {
      code: ErrorCode.BAD_REQUEST,
      details,
    });
  }

  /** @returns {HttpError} A 401 error. */
  static unauthorized(
    message = "Authentication required",
    code: ErrorCodeValue = ErrorCode.UNAUTHORIZED,
  ) {
    return new HttpError(401, message, { code });
  }

  /** @returns {HttpError} A 403 error. */
  static forbidden(
    message = "You do not have permission to perform this action",
    code: ErrorCodeValue = ErrorCode.FORBIDDEN,
  ) {
    return new HttpError(403, message, { code });
  }

  /** @returns {HttpError} A 404 error. */
  static notFound(message = "Resource not found") {
    return new HttpError(404, message, { code: ErrorCode.NOT_FOUND });
  }

  /** @returns {HttpError} A 409 error. Use a specific `code` for workflow conflicts. */
  static conflict(
    message = "The request conflicts with an existing resource",
    options: Pick<HttpErrorOptions, "code" | "details"> = {},
  ) {
    return new HttpError(409, message, {
      code: options.code ?? ErrorCode.CONFLICT,
      details: options.details,
    });
  }

  /** @returns {HttpError} A 422 error for valid syntax that breaks a business rule. */
  static unprocessable(
    message = "The request could not be processed",
    code: ErrorCodeValue = ErrorCode.UNPROCESSABLE,
    details?: unknown,
  ) {
    return new HttpError(422, message, {
      code,
      details,
    });
  }

  /** @returns {HttpError} A 429 error. */
  static tooManyRequests(
    message = "Too many requests. Please try again later",
  ) {
    return new HttpError(429, message, { code: ErrorCode.TOO_MANY_REQUESTS });
  }

  /** @returns {HttpError} A 503 error. */
  static serviceUnavailable(message = "Service temporarily unavailable") {
    return new HttpError(503, message, { code: ErrorCode.SERVICE_UNAVAILABLE });
  }
}
