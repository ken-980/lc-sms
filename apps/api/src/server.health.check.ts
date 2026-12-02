import { Router } from "express";

import { getRedisClient } from "./shared/services/redis.service";
import { prisma } from "./lib/prisma";
import { hello } from "@apps/packages";

export const healthRouter = Router();

/**
 * Returns the operational status of the API and its infrastructure.
 *
 * Checks:
 * - PostgreSQL connectivity using a lightweight `SELECT 1` query.
 * - Redis connectivity using the Redis `PING` command.
 *
 * This endpoint is intended for local development checks, container
 * orchestration, load balancers, and operational monitoring. It does not
 * expose database details, Redis details, or internal error messages.
 *
 * @route GET /server/health
 * @returns 200 when both PostgreSQL and Redis are reachable.
 * @returns 503 when either PostgreSQL or Redis is unavailable.
 */
healthRouter.get("/health", async (_req, res) => {
  let databaseStatus = "unavailable";
  let redisStatus = "unavailable";

  try {
    await prisma.$queryRaw`SELECT 1`;
    databaseStatus = "connected";
  } catch (error) {
    console.error("Database health check failed:", error);
  }

  try {
    const redis = await getRedisClient();
    const reply = await redis.ping();

    if (reply === "PONG") {
      redisStatus = "connected";
    }
  } catch (error) {
    console.error("Redis health check failed:", error);
  }

  const isHealthy =
    databaseStatus === "connected" && redisStatus === "connected";

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "ok" : "error",
    database: databaseStatus,
    redis: redisStatus,
  });
});

healthRouter.get("/shared", (_req, res) => {
  res.json({ status: "ok", message: hello() });
});

export default healthRouter;
