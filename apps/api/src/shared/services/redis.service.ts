import { createClient, type RedisClientType } from "redis";

/**
 * Shared Redis client for session and cache operations.
 *
 * The client is created lazily so the application does not connect during
 * unit tests or when Redis is not configured.
 */
let client: RedisClientType | null = null;

/**
 * Returns the shared Redis client.
 *
 * @returns A connected Redis client.
 * @throws {Error} When `REDIS_URL` is not configured.
 */
export async function getRedisClient(): Promise<RedisClientType> {
  if (client) {
    return client;
  }

  const redisUrl = process.env.REDIS_URL;

  if (!redisUrl) {
    throw new Error("REDIS_URL is not configured");
  }

  client = createClient({ url: redisUrl });
  client.on("error", (error) => {
    console.error("Redis client error", error);
  });

  await client.connect();
  return client;
}

/**
 * Closes the shared Redis connection.
 * Useful for graceful shutdown and integration tests.
 */
export async function closeRedisConnection(): Promise<void> {
  if (!client) return;

  await client.quit();
  client = null;
}
