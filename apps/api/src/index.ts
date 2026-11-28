import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { hello } from "@apps/packages";
import { prisma } from "./lib/prisma";
import v1Router from "./v1/routes/all.routes.index";
import cookieParser from "cookie-parser";
import {
  createErrorHandler,
  errorHandler,
} from "./shared/middleware/error.handler";
import { requestId } from "./shared/audit/audit.context";
import { HttpError } from "./shared/errors/http.errors";
import { recordFailure } from "./shared/audit/audit.service";

const app = express();

app.set("trust proxy", 1);

app.use(requestId());

app.use(helmet());
app.use(
  cors({
    origin: "http:localhost:5173",
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", message: hello() });
});

const port = Number(process.env.PORT ?? 4000);

//all v1 routes
app.use("/api/v1", v1Router);

// db health check
app.get("/health/db", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.json({
      status: "ok",
      database: "connected",
    });
  } catch (error) {
    console.error("Database health check failed:", error);

    res.status(503).json({
      status: "error",
      database: "unavailable",
    });
  }
});

// Catch-all 404 (after all routes)
app.use((_req, _res, next) => next(HttpError.notFound()));

// global error handles
app.use(createErrorHandler({ onFailure: recordFailure }));

app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
});
