import { eq } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { derivePatientNumber } from "../../shared/derivePatientNumber.js";
import { Sample, type SampleInsert } from "../schemas/Sample.js";
import type { StandRequisites } from "./getStandRequisites.js";
import { getStandRequisitesByIds } from "./getStandRequisitesByIds.js";
import { insertSample } from "./insertSample.js";
import { logAction } from "./logAction.js";
import { mapVolumeFields } from "./mapVolumeFields.js";
import { recalcStandCurrentCount } from "./recalcStandCurrentCount.js";
import { sampleSelectFields } from "./sampleSelectFields.js";

type SampleWriteInput = Omit<
  SampleInsert,
  "volume_initial" | "volume_remaining"
> & {
  volume_initial?: number;
  volume_remaining?: number;
};

export type CreateSampleWithLogInput = {
  sample: SampleWriteInput;
  username: string;
  role: string;
};

export async function createSampleWithLog(
  deps: DbActionDeps,
  input: CreateSampleWithLogInput,
) {
  deps.logger.debug(
    { stand_id: input.sample.stand_id ?? null, row_count: 1 },
    "createSampleWithLog received row",
  );
  return deps.db.transaction(async (tx: DbActionDeps["db"]) => {
    const standId = input.sample.stand_id ?? null;
    let requisites: StandRequisites | undefined;
    if (standId) {
      const requisitesByStandId = await getStandRequisitesByIds(
        { db: tx, logger: deps.logger },
        [standId],
      );
      requisites = requisitesByStandId.get(standId);
    }

    const row = await insertSample(
      { db: tx, logger: deps.logger },
      mapVolumeFields({
        ...input.sample,
        ...(requisites ?? {}),
        patient_number:
          derivePatientNumber(input.sample.aliquot_number ?? null) ?? undefined,
      }),
    );

    await logAction(
      { db: tx, logger: deps.logger },
      {
        entity_type: "sample",
        entity_id: row.id,
        action: "sample_created",
        username: input.username,
        role: input.role,
        details: { aliquot_number: row.aliquot_number },
      },
    );

    await recalcStandCurrentCount(tx, [row.stand_id]);

    const [enriched] = await tx
      .select(sampleSelectFields)
      .from(Sample)
      .where(eq(Sample.id, row.id))
      .limit(1);

    return enriched;
  });
}
