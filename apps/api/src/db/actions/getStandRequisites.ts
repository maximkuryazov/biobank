import { eq } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { Stand } from "../schemas/Stand.js";

export type StandRequisites = {
  rack: string | null;
  shelf: string | null;
  cell: string | null;
  location_id: string | null;
  biobank_storage_id: string | null;
};

export async function getStandRequisites(
  deps: DbActionDeps,
  standId: string,
): Promise<StandRequisites> {
  const [row] = await deps.db
    .select({
      rack: Stand.rack,
      shelf: Stand.shelf,
      cell: Stand.cell,
      location_id: Stand.location_id,
      biobank_storage_id: Stand.biobank_storage_id,
    })
    .from(Stand)
    .where(eq(Stand.id, standId))
    .limit(1);

  return (
    row ?? {
      rack: null,
      shelf: null,
      cell: null,
      location_id: null,
      biobank_storage_id: null,
    }
  );
}
