// src/shared/errors/prisma-error.mapper.ts
import { ErrorCode, HttpError } from "./http.errors";

interface DriverAdapterCause {
  code?: string;
  message?: string;
}

interface DriverAdapterErrorMeta {
  driverAdapterError?: {
    message?: string;
    cause?: DriverAdapterCause & { cause?: DriverAdapterCause };
  };
}

function extractPgAdapterError(err: unknown): {
  sqlState?: string;
  message?: string;
} {
  if (!err || typeof err !== "object") return {};
  const record = err as { code?: string; meta?: DriverAdapterErrorMeta };
  if (record.code !== "P2039") return {};

  const adapter = record.meta?.driverAdapterError;
  const cause = adapter?.cause;
  const nestedCause = cause?.cause;

  const sqlState =
    nestedCause?.code ??
    cause?.code ??
    (adapter as { code?: string } | undefined)?.code;
  const message =
    nestedCause?.message ??
    cause?.message ??
    adapter?.message ??
    "Database constraint check failed.";

  return { sqlState, message };
}

/**
 * Maps Prisma `P2039` pg driver adapter errors to friendly `HttpError`s
 * without leaking raw Prisma error text.
 */
export function mapPrismaDriverError(err: unknown): HttpError | null {
  const { sqlState, message } = extractPgAdapterError(err);
  if (!sqlState) return null;

  const cleanMessage = (message ?? "Database constraint check failed.")
    .replace(/^ERROR:\s*/i, "")
    .trim();

  switch (sqlState) {
    case "23514":
      return HttpError.unprocessable(cleanMessage, ErrorCode.VALIDATION_ERROR);
    case "23505":
    case "23503":
      return HttpError.conflict(cleanMessage, { code: ErrorCode.CONFLICT });
    case "42501":
      return HttpError.forbidden(cleanMessage, ErrorCode.FORBIDDEN);
    default:
      return HttpError.conflict("Database constraint violation.", {
        code: ErrorCode.CONFLICT,
      });
  }
}
