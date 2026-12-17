import { eq, isNull } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Database } from "../Database.js";
import { BiobankStorage } from "../schemas/BiobankStorage.js";
import { BiomaterialType } from "../schemas/BiomaterialType.js";
import { Location } from "../schemas/Location.js";
import { Project } from "../schemas/Project.js";
import { Stand } from "../schemas/Stand.js";
import { Status } from "../schemas/Status.js";

type Db = NodePgDatabase<typeof Database>;

export async function getSampleImportReferences(db: Db) {
  const [projects, biomaterials, locations, storages, stands, statuses] =
    await Promise.all([
      db
        .select({ id: Project.id, campaign: Project.campaign })
        .from(Project)
        .where(eq(Project.is_archived, false)),
      db
        .select({ id: BiomaterialType.id, name: BiomaterialType.name })
        .from(BiomaterialType)
        .where(isNull(BiomaterialType.deleted_at)),
      db
        .select({ id: Location.id, name: Location.name })
        .from(Location)
        .where(isNull(Location.deleted_at)),
      db
        .select({ id: BiobankStorage.id, name: BiobankStorage.name })
        .from(BiobankStorage)
        .where(isNull(BiobankStorage.deleted_at)),
      db
        .select({
          id: Stand.id,
          barcode: Stand.barcode,
          location_id: Stand.location_id,
          biobank_storage_id: Stand.biobank_storage_id,
          stand_status: Stand.stand_status,
        })
        .from(Stand)
        .where(isNull(Stand.deleted_at)),
      db
        .select({
          id: Status.id,
          name: Status.name,
          is_terminal: Status.is_terminal,
        })
        .from(Status)
        .where(isNull(Status.deleted_at)),
    ]);

  return { projects, biomaterials, locations, storages, stands, statuses };
}
