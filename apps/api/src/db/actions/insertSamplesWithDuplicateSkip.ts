import { and, inArray, isNull, sql } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { Sample, type SampleInsert, type SampleSelect } from "../schemas/Sample.js";
import { logAction } from "./logAction.js";
import { mapVolumeFields } from "./mapVolumeFields.js";
import { sampleSelectFields } from "./sampleSelectFields.js";

export type SkippedSampleEntry = {
  aliquot_number: string;
  project_id: string;
  reason: string;
};

type SampleWriteInput = Omit<
  SampleInsert,
  "volume_initial" | "volume_remaining"
> & {
  volume_initial?: number;
  volume_remaining?: number;
};

export type InsertSamplesWithDuplicateSkipInput = {
  samples: SampleWriteInput[];
  username: string;
  role: string;
};

export async function insertSamplesWithDuplicateSkip(
  deps: DbActionDeps,
  input: InsertSamplesWithDuplicateSkipInput,
) {
  return deps.db.transaction(async (tx: DbActionDeps["db"]) => {
    const nonReserved = input.samples.filter((sample) => !sample.is_reserved);
    const reserved = input.samples.filter((sample) => sample.is_reserved);

    const dbSkipped: SkippedSampleEntry[] = [];
    let toInsert = input.samples.map(mapVolumeFields);

    if (nonReserved.length > 0) {
      const withBarcode = nonReserved.filter(
        (sample) => sample.aliquot_number != null,
      );
      const aliquotNumbers = withBarcode.map(
        (sample) => sample.aliquot_number as string,
      );
      const projectIds = [
        ...new Set(nonReserved.map((sample) => sample.project_id)),
      ];

      if (aliquotNumbers.length > 0) {
        const existing = await tx
          .select({
            project_id: Sample.project_id,
            aliquot_number: Sample.aliquot_number,
          })
          .from(Sample)
          .where(
            and(
              inArray(Sample.project_id, projectIds),
              inArray(Sample.aliquot_number, aliquotNumbers),
              sql`${Sample.is_reserved} = false`,
              isNull(Sample.deleted_at),
            ),
          );

        const existingPairs = new Set(
          existing.map(
            (row: { project_id: string; aliquot_number: string | null }) =>
              `${row.project_id}::${row.aliquot_number}`,
          ),
        );

        for (const sample of withBarcode) {
          if (existingPairs.has(`${sample.project_id}::${sample.aliquot_number}`)) {
            dbSkipped.push({
              aliquot_number: sample.aliquot_number as string,
              project_id: sample.project_id,
              reason: "already_exists_in_db",
            });
          }
        }
      }

      const skippedPairs = new Set(
        dbSkipped.map((sample) => `${sample.project_id}::${sample.aliquot_number}`),
      );
      toInsert = [
        ...nonReserved
          .filter(
            (sample) =>
              sample.aliquot_number == null ||
              !skippedPairs.has(`${sample.project_id}::${sample.aliquot_number}`),
          )
          .map(mapVolumeFields),
        ...reserved.map(mapVolumeFields),
      ];
    }

    const raceSkipped: SkippedSampleEntry[] = [];
    let insertedRows: SampleSelect[] = [];

    if (toInsert.length > 0) {
      const returning = await tx
        .insert(Sample)
        .values(toInsert)
        .onConflictDoNothing()
        .returning();

      if (returning.length < toInsert.length) {
        const returnedPairs = new Set(
          returning
            .filter((row: SampleSelect) => row.aliquot_number != null)
            .map((row: SampleSelect) => `${row.project_id}::${row.aliquot_number}`),
        );

        for (const sample of toInsert.filter((sample) => !sample.is_reserved)) {
          if (
            sample.aliquot_number != null &&
            !returnedPairs.has(`${sample.project_id}::${sample.aliquot_number}`)
          ) {
            raceSkipped.push({
              aliquot_number: sample.aliquot_number as string,
              project_id: sample.project_id as string,
              reason: "race_condition",
            });
          }
        }
      }

      insertedRows = returning;
    }

    for (const row of insertedRows) {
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
    }

    const ids = insertedRows.map((row) => row.id);
    const enriched =
      ids.length > 0
        ? await tx.select(sampleSelectFields).from(Sample).where(inArray(Sample.id, ids))
        : [];

    const order = new Map(ids.map((id, index) => [id, index]));
    enriched.sort(
      (a: { id: string }, b: { id: string }) =>
        (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
    );

    return {
      inserted: enriched,
      skipped: [...dbSkipped, ...raceSkipped],
    };
  });
}
