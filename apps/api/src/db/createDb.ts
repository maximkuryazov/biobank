import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDrizzle } from "./libs/drizzle.js";

export function createDb(connectionString: string) {
  const { db, pool } = createDrizzle(connectionString);

  async function runMigrations() {
    await migrate(db, { migrationsFolder: "./drizzle" });
  }

  async function destroy() {
    await pool.end();
  }

  return {
    instance: db,
    migrate: runMigrations,
    destroy,
  };
}
