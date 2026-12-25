/**
 * @file Application entry point for the LC SMS API.
 *
 * Loads environment configuration, creates and configures the Express
 * application, registers middleware and routes, and starts the HTTP server.
 */
import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import v1Router from "./v1/routes/all.routes.index";
import cookieParser from "cookie-parser";
import { createErrorHandler } from "./shared/middleware/error.handler";
import { requestId } from "./shared/audit/audit.context";
import { HttpError } from "./shared/errors/http.errors";
import { recordFailure } from "./shared/audit/audit.service";
import healthRouter from "./server.health.check";

/**
 * Express application used by the API process.
 *
 * Middleware is registered in request-processing order. The global error
 * handler must remain after all routes and the catch-all 404 handler.
 *
 * @type {import("express").Application}
 */
const app = express();

// set to 1 only when behind a real reverse proxy
app.set("trust proxy", false);

/** Adds or accepts a request ID for the rest of the request lifecycle. */
app.use(requestId());

/** Applies baseline HTTP security headers. */
app.use(helmet());

/**
 * Configures browser CORS behavior.
 *
 * The allowed origin must match the frontend's running origin, and credentialed
 * requests are enabled for cookie-based authentication.
 */
app.use(
  cors({
    origin: process.env.CORS_ORIGIN,
    credentials: true,
  }),
);

/** Parses JSON request bodies with a maximum size of 15 MB. */
app.use(express.json({ limit: "15mb" }));

/** Parses signed or unsigned cookies attached to incoming requests. */
app.use(cookieParser());

/**
 * Reports whether the HTTP API process is available.
 *
 * @param {import("express").Request} _req Incoming HTTP request.
 * @param {import("express").Response} res HTTP response.
 * @returns {void}
 *
 * @example
 * GET /health
 */

/**
 * Port on which the HTTP server listens.
 * Defaults to 4000 when the `PORT` environment variable is not set.
 *
 * @constant {number}
 */
const port = Number(process.env.PORT ?? 4000);

/** Mounts all version 1 API routes under `/api/v1`. */
app.use("/api/v1", v1Router);

app.use("/server", healthRouter);

/**
 * Converts requests that did not match a route into a 404 HTTP error.
 * This middleware must run after all registered routes.
 *
 * @param {import("express").Request} _req Incoming HTTP request.
 * @param {import("express").Response} _res HTTP response.
 * @param {import("express").NextFunction} next Passes the error onward.
 * @returns {void}
 */
app.use((_req, _res, next) => next(HttpError.notFound()));

/**
 * Handles all remaining errors and optionally records failure audit entries.
 * This middleware must be registered after routes and the 404 middleware.
 */
app.use(createErrorHandler({ onFailure: recordFailure }));

/**
 * Starts the API server and logs the local listening address.
 *
 * @returns {void}
 */
app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
});
