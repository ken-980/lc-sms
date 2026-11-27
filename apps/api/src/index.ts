import "dotenv/config";
import express, { Router } from "express";
import cors from "cors";
import helmet from "helmet";
import { hello } from "@apps/packages";
import { prisma } from "./lib/prisma";
import v1Router from "./v1/routes";
import cookieParser from "cookie-parser";
import { errorHandler } from "./shared/middleware/error.handler";

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: "http:localhost:5173",
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", message: hello() });
});

const port = Number(process.env.PORT ?? 4000);

//all v1 routes

app.use("/api/v1", v1Router);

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

// global error handles
app.use(errorHandler);

app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
});
