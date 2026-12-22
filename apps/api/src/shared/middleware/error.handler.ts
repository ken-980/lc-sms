/**
 * @file Global Express error handler.
 * Normalises every thrown error into `{ error: { code, message, requestId, details? } }`,
 * logs it at the right level, and reports failures to an optional audit hook.
 */
import { randomUUID } from "node:crypto";
import type { ErrorRequestHandler, Request } from "express";
import { Prisma } from "../../generated/prisma/client";
import { ZodError } from "zod";
import {
  ErrorCode,
  HttpError,
  type ErrorCodeValue,
} from "../errors/http.errors";
import { mapPrismaDriverError } from "../errors/prisma-error.mapper";

/**
 * Standard error response body. Export and share with the frontend.
 * @typedef {object} ErrorBody
 */
export type ErrorBody = {
  error: {
    code: ErrorCodeValue;
    message: string;
    requestId: string;
    details?: unknown;
  };
};

/** Internal normalised error. @typedef {object} MappedError */
type MappedError = {
  status: number;
  code: ErrorCodeValue;
  message: string;
  details?: unknown;
};

/**
 * Context passed to the failure hook (use it to write the audit-log entry).
 * @typedef {object} FailureContext
 */
export type FailureContext = {
  request: Request;
  status: number;
  code: ErrorCodeValue;
  requestId: string;
};

/**
 * Called for every error response with status >= 400. The hook decides which
 * ones to record. It must not throw. Rejections are caught and logged.
 * @callback FailureAuditHook
 */
export type FailureAuditHook = (
  context: FailureContext,
) => Promise<void> | void;

const GENERIC_500: MappedError = {
  status: 500,
  code: ErrorCode.INTERNAL_SERVER_ERROR,
  message: "An unexpected error occurred.",
};

/**
 * Maps a Zod error to a 400 response. Each issue keeps its full dotted path
 * (e.g. "items.2.quantity") so the frontend can attach it to the right field.
 * @param {ZodError} error
 * @returns {MappedError}
 */
function mapZodError(error: ZodError): MappedError {
  return {
    status: 400,
    code: ErrorCode.VALIDATION_ERROR,
    message: "The submitted data is invalid.",
    details: {
      issues: error.issues.map((issue) => ({
        // String() guards against symbol keys, which would make join() throw
        path: issue.path.map(String).join("."),
        message: issue.message,
        code: issue.code,
      })),
    },
  };
}

/**
 * Maps known Prisma request errors. Constraint metadata (column names) is
 * deliberately NOT returned to avoid leaking schema details and aiding user
 * enumeration.
 * @param {Prisma.PrismaClientKnownRequestError} error
 * @returns {MappedError}
 */
function mapPrismaKnownError(
  error: Prisma.PrismaClientKnownRequestError,
): MappedError {
  switch (error.code) {
    case "P2002":
      return {
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "A record with the same unique value already exists.",
      };
    case "P2025":
      return {
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "The requested record could not be found.",
      };
    case "P2003":
      return {
        status: 409,
        code: ErrorCode.INVALID_REFERENCE,
        message: "The operation conflicts with related records.",
      };
    case "P2004":
      return {
        status: 400,
        code: ErrorCode.DATABASE_CONSTRAINT,
        message: "The request violated a database constraint.",
      };
    case "P2034": // write conflict / deadlock, e.g. concurrent stock postings
      return {
        status: 409,
        code: ErrorCode.TRANSACTION_CONFLICT,
        message: "The record was modified by another request. Please retry.",
      };
    case "P2024": // connection pool timeout
      return {
        status: 503,
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: "The service is busy. Please try again shortly.",
      };
    default:
      return {
        status: 500,
        code: ErrorCode.DATABASE_ERROR,
        message: "The database request could not be completed.",
      };
  }
}

/**
 * Detects 4xx errors from middleware such as `express.json()`
 * (malformed JSON, payload too large) that carry a numeric `status`.
 * @param {unknown} error
 * @returns {error is { status: number }}
 */
function isClientHttpError(error: unknown): error is { status: number } {
  if (typeof error !== "object" || error === null) return false;
  const status = (error as { status?: unknown }).status;
  return typeof status === "number" && status >= 400 && status < 500;
}

/**
 * Converts any thrown value into a {@link MappedError}.
 * Order matters: HttpError is checked before the generic `status` check.
 * @param {unknown} error
 * @returns {MappedError}
 */
function mapError(error: unknown): MappedError {
  const mappedDriverError = mapPrismaDriverError(error);
  if (mappedDriverError) return mapError(mappedDriverError);

  if (error instanceof ZodError) return mapZodError(error);

  if (error instanceof HttpError) {
    // Never expose messages or details from server-side (5xx) errors.
    return error.expose
      ? {
          status: error.status,
          code: error.code,
          message: error.message,
          details: error.details,
        }
      : { ...GENERIC_500, status: error.status, code: error.code };
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return mapPrismaKnownError(error);
  }

  if (error instanceof Prisma.PrismaClientValidationError) {
    // Do not forward error.message: it contains query arguments.
    return {
      status: 400,
      code: ErrorCode.VALIDATION_ERROR,
      message:
        "The request could not be processed because its data is invalid.",
    };
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    return {
      status: 503,
      code: ErrorCode.SERVICE_UNAVAILABLE,
      message: "The service is temporarily unavailable.",
    };
  }

  if (isClientHttpError(error)) {
    return error.status === 413
      ? {
          status: 413,
          code: ErrorCode.PAYLOAD_TOO_LARGE,
          message: "The request body is too large.",
        }
      : {
          status: error.status,
          code: ErrorCode.BAD_REQUEST,
          message: "The request could not be understood.",
        };
  }

  return GENERIC_500;
}

/**
 * Logs at a level matching severity. Expected 4xx errors are logged without
 * the raw error object, which may contain submitted data. Replace `console`
 * with a structured logger (e.g. pino) that redacts sensitive fields.
 * @param {Request} request
 * @param {MappedError} mapped
 * @param {unknown} error
 * @param {string} requestId
 * @returns {void}
 */
function logError(
  request: Request,
  mapped: MappedError,
  error: unknown,
  requestId: string,
): void {
  const base = {
    requestId,
    method: request.method,
    path: request.originalUrl,
    status: mapped.status,
    code: mapped.code,
    userId: (request as Request & { user?: { id?: string } }).user?.id,
  };
  if (mapped.status >= 500) {
    console.error({ ...base, error });
  } else {
    console.warn(base);
  }
}

/**
 * Creates the global error handler. Register it LAST, after all routes and
 * after a catch-all 404 handler.
 *
 * @param {{ onFailure?: FailureAuditHook }} [options]
 * @returns {ErrorRequestHandler}
 *
 * @example
 * app.use(createErrorHandler({
 *   onFailure: ({ request, status, code, requestId }) =>
 *     auditService.recordFailure({ request, status, code, requestId }),
 * }));
 */
export function createErrorHandler(
  options: { onFailure?: FailureAuditHook } = {},
): ErrorRequestHandler {
  return (error, request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }

    const requestId = randomUUID(); // move to a request-ID middleware when you add one
    const mapped = mapError(error);

    logError(request, mapped, error, requestId);

    // Fire-and-forget: audit failures must never break the error response.
    void Promise.resolve()
      .then(() =>
        options.onFailure?.({
          request,
          status: mapped.status,
          code: mapped.code,
          requestId,
        }),
      )
      .catch((hookError) => {
        console.error({
          requestId,
          message: "Failure audit hook failed",
          hookError,
        });
      });

    const body: ErrorBody = {
      error: {
        code: mapped.code,
        message: mapped.message,
        requestId,
        ...(mapped.details !== undefined ? { details: mapped.details } : {}),
      },
    };

    response.setHeader("x-request-id", requestId);
    response.status(mapped.status).json(body);
  };
}

/** Default handler with no audit hook. Prefer {@link createErrorHandler}. */
export const errorHandler = createErrorHandler();
