import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

const isLocalDb = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL);

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: isLocalDb ? undefined : { rejectUnauthorized: false },
  // Serverless functions run one request per instance; a small pool avoids
  // exhausting Supabase's connection pooler under concurrent invocations.
  max: process.env.VERCEL ? 1 : 10,
});
export const db = drizzle(pool, { schema });

export * from "./schema";
