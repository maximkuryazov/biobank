import path from "node:path";
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

let container: StartedPostgreSqlContainer | null = null;
let pool: Pool | null = null;

const TEST_PASSWORD = "test-password";
const TEST_JWT_SECRET = "test-jwt-secret";

export async function setup() {
  container = await new PostgreSqlContainer("postgres:16-alpine").start();
  const databaseUrl = container.getConnectionUri();
  pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool);
  const migrationsFolder = path.resolve(process.cwd(), "drizzle");
  await migrate(db, { migrationsFolder });
  await pool.end();
  pool = null;

  const hash = await bcrypt.hash(TEST_PASSWORD, 4);
  const usersJson = JSON.stringify([
    { username: "test_admin", passwordHash: hash, role: "admin" },
    { username: "test_laborant", passwordHash: hash, role: "laborant" },
    { username: "test_monitor", passwordHash: hash, role: "monitor" },
  ]);

  process.env.DATABASE_URL = databaseUrl;
  process.env.JWT_SECRET = TEST_JWT_SECRET;
  process.env.JWT_EXPIRES_IN = "1h";
  process.env.API_SECRET_TOKEN = "test-secret";
  process.env.PORT = "0";
  process.env.HOST = "127.0.0.1";
  process.env.NODE_ENV = "development";
  process.env.USERS_JSON = usersJson;

  return {
    DATABASE_URL: databaseUrl,
    JWT_SECRET: TEST_JWT_SECRET,
    USERS_JSON: usersJson,
  };
}

export async function teardown() {
  if (pool) await pool.end();
  if (container) await container.stop();
}
