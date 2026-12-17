import { and, eq, isNull } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { Stand } from "../schemas/Stand.js";
import type { StandRequisites } from "./getStandRequisites.js";

export type UpdateStandRequisitesInput = {
  stand_id: string;
  rack: string | null;
  shelf: string | null;
  cell: string | null;
  location_id: string | null;
  biobank_storage_id: string | null;
};

export class StandNotFoundError extends Error {
  constructor() {
    super("stand_not_found");
    this.name = "StandNotFoundError";
  }
}

export async function updateStandRequisites(
  deps: DbActionDeps,
  input: UpdateStandRequisitesInput,
): Promise<StandRequisites> {
  const [row] = await deps.db
    .update(Stand)
    .set({
      rack: input.rack,
      shelf: input.shelf,
      cell: input.cell,
      location_id: input.location_id,
      biobank_storage_id: input.biobank_storage_id,
      updated_at: new Date(),
    })
    .where(and(eq(Stand.id, input.stand_id), isNull(Stand.deleted_at)))
    .returning({
      rack: Stand.rack,
      shelf: Stand.shelf,
      cell: Stand.cell,
      location_id: Stand.location_id,
      biobank_storage_id: Stand.biobank_storage_id,
    });

  if (!row) throw new StandNotFoundError();

  return row;
}
