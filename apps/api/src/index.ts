import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { hello } from "@apps/packages";
import {prisma} from "./lib/prisma"

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", message: hello() });
});

const port = Number(process.env.PORT ?? 4000);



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

app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
});