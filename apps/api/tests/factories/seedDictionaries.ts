import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { BiobankStorage } from "../../src/db/schemas/BiobankStorage";
import { BiomaterialType } from "../../src/db/schemas/BiomaterialType";
import { Location } from "../../src/db/schemas/Location";
import { Project } from "../../src/db/schemas/Project";
import { Status } from "../../src/db/schemas/Status";

export type SeededIds = {
  project_id: string;
  biomaterial_type_id: string;
  status_id: string;
  location_id: string;
  location_id_2: string;
  biobank_storage_id: string;
};

export async function seedDictionaries(): Promise<SeededIds> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);
  try {
    const [proj] = await db
      .insert(Project)
      .values({ campaign: `TEST-${Date.now()}-${Math.random()}` })
      .returning();
    const [bm] = await db
      .insert(BiomaterialType)
      .values({ name: `BM-${Date.now()}-${Math.random()}` })
      .returning();
    const [st] = await db
      .insert(Status)
      .values({ name: `ST-${Date.now()}-${Math.random()}` })
      .returning();
    const [loc] = await db
      .insert(Location)
      .values({ name: `LOC-A-${Date.now()}-${Math.random()}` })
      .returning();
    const [loc2] = await db
      .insert(Location)
      .values({ name: `LOC-B-${Date.now()}-${Math.random()}` })
      .returning();
    const [storage] = await db
      .insert(BiobankStorage)
      .values({
        name: `STORAGE-${Date.now()}-${Math.random()}`,
        location_id: loc.id,
      })
      .returning();
    return {
      project_id: proj.id,
      biomaterial_type_id: bm.id,
      status_id: st.id,
      location_id: loc.id,
      location_id_2: loc2.id,
      biobank_storage_id: storage.id,
    };
  } finally {
    await pool.end();
  }
}
