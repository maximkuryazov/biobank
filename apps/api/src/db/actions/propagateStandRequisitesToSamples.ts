import { and, eq, isNull } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { Sample } from "../schemas/Sample.js";
import type { StandRequisites } from "./getStandRequisites.js";

export async function propagateStandRequisitesToSamples(
  deps: DbActionDeps,
  standId: string,
  requisites: StandRequisites,
): Promise<{ count: number }> {
  const rows = await deps.db
    .update(Sample)
    .set({
      rack: requisites.rack,
      shelf: requisites.shelf,
      cell: requisites.cell,
      location_id: requisites.location_id,
      biobank_storage_id: requisites.biobank_storage_id,
      updated_at: new Date(),
    })
    .where(and(eq(Sample.stand_id, standId), isNull(Sample.deleted_at)))
    .returning({ id: Sample.id });

  return { count: rows.length };
}
