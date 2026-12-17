import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { logAction } from "./logAction.js";
import { propagateStandRequisitesToSamples } from "./propagateStandRequisitesToSamples.js";
import {
  updateStandRequisites,
  type UpdateStandRequisitesInput,
} from "./updateStandRequisites.js";

export type SaveStandRequisitesInput = UpdateStandRequisitesInput & {
  username: string;
  role: string;
};

export async function saveStandRequisites(
  deps: DbActionDeps,
  input: SaveStandRequisitesInput,
) {
  return deps.db.transaction(async (tx: DbActionDeps["db"]) => {
    const requisites = await updateStandRequisites({ db: tx, logger: deps.logger }, {
      stand_id: input.stand_id,
      rack: input.rack,
      shelf: input.shelf,
      cell: input.cell,
      location_id: input.location_id,
      biobank_storage_id: input.biobank_storage_id,
    });

    const { count } = await propagateStandRequisitesToSamples(
      { db: tx, logger: deps.logger },
      input.stand_id,
      requisites,
    );

    await logAction(
      { db: tx, logger: deps.logger },
      {
        entity_type: "stand",
        entity_id: input.stand_id,
        action: "stand_requisites_updated",
        username: input.username,
        role: input.role,
        details: { ...requisites, samples_updated: count },
      },
    );

    return { ...requisites, samples_updated: count };
  });
}
