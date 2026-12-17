import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { Database } from "../Database.js";

export function createDrizzle(connectionString: string) {
  const pool = new pg.Pool({
    connectionString,
  });

  const db = drizzle(pool, {
    schema: Database,
  });

  return { db, pool };
}
