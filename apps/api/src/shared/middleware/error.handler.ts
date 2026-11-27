import { NextFunction, Request, Response } from "express";
import { Prisma } from "../../generated/prisma/client";
import { ZodError } from "zod";
import { HttpError } from "../errors/http.errors";

type ErrorBody = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};

function isPrismaKnownRequestError(
  error: unknown,
): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError;
}

function isPrismaValidationError(
  error: unknown,
): error is Prisma.PrismaClientValidationError {
  return error instanceof Prisma.PrismaClientValidationError;
}

function zodDetails(error: ZodError) {
  return {
    formErrors: error.flatten().formErrors,
    fieldErrors: error.flatten().fieldErrors,
  };
}

function prismaDetails(error: Prisma.PrismaClientKnownRequestError): {
  code: string;
  message: string;
  details?: unknown;
} {
  switch (error.code) {
    case "P2002":
      return {
        code: "CONFLICT",
        message: "A record with the same unique value already exists.",
        details: { targets: error.meta?.target },
      };

    case "P2025":
      return {
        code: "NOT_FOUND",
        message: "The requested record could not be found.",
      };

    case "P2003":
      return {
        code: "INVALID_REFERENCE",
        message: "The operation refers to a record that does not exist.",
      };

    case "P2004":
      return {
        code: "DATABASE_CONSTRAINT",
        message: "The request violated a database constraint.",
      };

    default:
      return {
        code: "DATABASE_ERROR",
        message: "The database request could not be completed.",
      };
  }
}

export function errorHandler(
  error: unknown,
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  if (response.headersSent) {
    next(error);
    return;
  }

  let status = 500;
  let code = "INTERNAL_SERVER_ERROR";
  let message = "An unexpected error occurred.";
  let details: unknown;

  if (error instanceof ZodError) {
    status = 400;
    code = "VALIDATION_ERROR";
    message = "The submitted data is invalid.";
    details = zodDetails(error);
  } else if (error instanceof HttpError) {
    status = error.status;
    code = error.code;
    message = error.message;
    details = error.details;
  } else if (isPrismaKnownRequestError(error)) {
    const mapped = prismaDetails(error);
    status =
      mapped.code === "CONFLICT"
        ? 409
        : mapped.code === "NOT_FOUND"
          ? 404
          : 400;
    code = mapped.code;
    message = mapped.message;
    details = mapped.details;
  } else if (isPrismaValidationError(error)) {
    status = 400;
    code = "VALIDATION_ERROR";
    message = "The request could not be processed because its data is invalid.";
  }

  // Log the real error internally; never send it to the client.
  console.error({
    path: request.originalUrl,
    method: request.method,
    error,
  });

  const body: ErrorBody = {
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  };

  response.status(status).json(body);
}
