// Postgres connection pool + idempotent schema bootstrap / demo seed.
// Works with any Postgres (Neon on Vercel). DATABASE_URL is read from the env.

import pg from "pg";
import type { PoolClient, QueryResult, QueryResultRow } from "pg";
import { initAndSeed } from "./seed";

declare global {
  // eslint-disable-next-line no-var
  var __atithiPool: pg.Pool | undefined;
  // eslint-disable-next-line no-var
  var __atithiDbReady: Promise<void> | undefined;
}

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function getPool(): pg.Pool {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured. Add your Postgres connection string to the environment.");
  }
  if (!global.__atithiPool) {
    global.__atithiPool = new pg.Pool({
      connectionString: url,
      max: 6,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      // Never let a lock wait or slow query hang a serverless invocation forever.
      statement_timeout: 20_000,
      query_timeout: 25_000,
    });
    // A dropped idle client should not crash the serverless function.
    global.__atithiPool.on("error", (err) => {
      console.error("[db] idle client error:", err.message);
    });
  }
  return global.__atithiPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params as never[] | undefined);
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      /* ignore */
    }
    throw err;
  } finally {
    client.release();
  }
}

/** Ensures tables exist and the demo property is seeded. Cached per process. */
export function ensureDb(): Promise<void> {
  if (!global.__atithiDbReady) {
    global.__atithiDbReady = initAndSeed(getPool()).catch((err) => {
      global.__atithiDbReady = undefined;
      throw err;
    });
  }
  return global.__atithiDbReady;
}
