import { inArray } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { Stand } from "../schemas/Stand.js";
import type { StandRequisites } from "./getStandRequisites.js";

export async function getStandRequisitesByIds(
  deps: DbActionDeps,
  standIds: string[],
): Promise<Map<string, StandRequisites>> {
  if (standIds.length === 0) return new Map();

  const rows = await deps.db
    .select({
      id: Stand.id,
      rack: Stand.rack,
      shelf: Stand.shelf,
      cell: Stand.cell,
      location_id: Stand.location_id,
      biobank_storage_id: Stand.biobank_storage_id,
    })
    .from(Stand)
    .where(inArray(Stand.id, standIds));

  return new Map(
    rows.map((row: StandRequisites & { id: string }) => [
      row.id,
      {
        rack: row.rack,
        shelf: row.shelf,
        cell: row.cell,
        location_id: row.location_id,
        biobank_storage_id: row.biobank_storage_id,
      },
    ]),
  );
}
