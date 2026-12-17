import { and, eq, isNull } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { Sample, type SampleInsert } from "../schemas/Sample.js";
import { logAction } from "./logAction.js";
import { mapVolumeFields } from "./mapVolumeFields.js";
import { recalcStandCurrentCount } from "./recalcStandCurrentCount.js";
import { sampleSelectFields } from "./sampleSelectFields.js";

type SampleWriteInput = Partial<
  Omit<SampleInsert, "volume_initial" | "volume_remaining">
> & {
  volume_initial?: number;
  volume_remaining?: number;
};

export type UpdateSampleWithLogInput = {
  sample_id: string;
  data: SampleWriteInput;
  previous_stand_id?: string | null;
  username: string;
  role: string;
};

export type UpdateSamplesBulkWithLogInput = {
  samples: Array<{
    id: string;
    data: SampleWriteInput;
    previous_stand_id?: string | null;
  }>;
  username: string;
  role: string;
};

export async function updateSampleWithLog(
  deps: DbActionDeps,
  input: UpdateSampleWithLogInput,
) {
  return deps.db.transaction(async (tx: DbActionDeps["db"]) => {
    const [row] = await tx
      .update(Sample)
      .set({ ...mapVolumeFields(input.data), updated_at: new Date() })
      .where(and(eq(Sample.id, input.sample_id), isNull(Sample.deleted_at)))
      .returning();

    if (!row) return null;

    await logAction(
      { db: tx, logger: deps.logger },
      {
        entity_type: "sample",
        entity_id: row.id,
        action: "sample_updated",
        username: input.username,
        role: input.role,
      },
    );

    await recalcStandCurrentCount(tx, [input.previous_stand_id, row.stand_id]);

    const [enriched] = await tx
      .select(sampleSelectFields)
      .from(Sample)
      .where(eq(Sample.id, row.id))
      .limit(1);

    return enriched;
  });
}

export async function updateSamplesBulkWithLog(
  deps: DbActionDeps,
  input: UpdateSamplesBulkWithLogInput,
): Promise<number> {
  return deps.db.transaction(async (tx: DbActionDeps["db"]) => {
    let count = 0;
    const standIdsToRecalc: (string | null | undefined)[] = [];

    for (const item of input.samples) {
      const [row] = await tx
        .update(Sample)
        .set({ ...mapVolumeFields(item.data), updated_at: new Date() })
        .where(eq(Sample.id, item.id))
        .returning();

      if (!row) continue;

      count += 1;
      standIdsToRecalc.push(item.previous_stand_id, row.stand_id);
      await logAction(
        { db: tx, logger: deps.logger },
        {
          entity_type: "sample",
          entity_id: row.id,
          action: "sample_updated",
          username: input.username,
          role: input.role,
        },
      );
    }

    await recalcStandCurrentCount(tx, standIdsToRecalc);

    return count;
  });
}
