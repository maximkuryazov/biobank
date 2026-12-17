import "dotenv/config";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);

  const result = await db.execute(sql`
    UPDATE stands s
    SET rack = d.rack, shelf = d.shelf, cell = d.cell
    FROM (
      SELECT DISTINCT ON (stand_id) stand_id, rack, shelf, cell
      FROM samples
      WHERE deleted_at IS NULL
      ORDER BY stand_id, created_at DESC
    ) d
    WHERE s.id = d.stand_id
  `);

  console.log(`Backfilled stands: ${result.rowCount ?? 0}`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
