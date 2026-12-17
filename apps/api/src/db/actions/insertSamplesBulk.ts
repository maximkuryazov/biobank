import { inArray } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { FastifyBaseLogger } from "fastify";
import type { Database } from "../Database.js";
import { derivePatientNumber } from "../../shared/derivePatientNumber.js";
import { skipReasonMessage } from "../../shared/schemas/validationError.js";
import { Sample, type SampleSelect } from "../schemas/Sample.js";
import { getStandRequisitesByIds } from "./getStandRequisitesByIds.js";
import { logActions } from "./logAction.js";
import {
  type CellConflictError,
  cellConflictMessage,
  findCellConflicts,
  findExistingSampleConflicts,
} from "./sampleBulkHelpers.js";
import { mapVolumeFields } from "./mapVolumeFields.js";
import { sampleSelectFields } from "./sampleSelectFields.js";

type Db = NodePgDatabase<typeof Database>;
export type BulkTx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type BulkSampleInput = {
  project_id: string;
  biomaterial_type_id?: string;
  status_id: string;
  location_id?: string | null;
  stand_id?: string;
  biobank_storage_id?: string | null;
  aliquot_number?: string;
  patient_number?: string;
  visit_number?: string;
  lvl?: string;
  rack_position?: string;
  cell?: string | null;
  shelf?: string | null;
  rack?: string | null;
  temperature?: number;
  stand_status?: string;
  purpose?: string;
  comment?: string;
  volume_initial?: number;
  volume_remaining?: number;
  is_reserved?: boolean;
};

export type BulkSkippedEntry = {
  row_index?: number;
  aliquot_number: string | null;
  lvl: string | null;
  project_id: string;
  reason: string;
  message: string;
};

export const CONSTRAINT_SKIP_REASONS: Record<
  string,
  { field: string; reason: string }
> = {
  samples_project_csp_active_uniq: {
    field: "aliquot_number",
    reason: "already_exists_in_db",
  },
  samples_lvl_active_uniq: { field: "lvl", reason: "lvl_already_exists" },
  samples_stand_position_active_uniq: {
    field: "rack_position",
    reason: "cell_occupied",
  },
  samples_stand_position_no_duplicates_tmp: {
    field: "rack_position",
    reason: "cell_occupied",
  },
  samples_stand_coord_reserved_uniq: {
    field: "rack_position",
    reason: "cell_reserved",
  },
};

export function uniqueViolation(
  error: unknown,
): { field: string; reason: string } | null {
  if (!error || typeof error !== "object") return null;
  const err = error as { code?: string; constraint?: string; cause?: unknown };
  if (err.code === "23505") {
    return (
      (err.constraint ? CONSTRAINT_SKIP_REASONS[err.constraint] : undefined) ?? {
        field: "aliquot_number",
        reason: "unique_violation",
      }
    );
  }
  return uniqueViolation(err.cause);
}

export class CellOccupiedError extends Error {
  conflicts: CellConflictError[];
  constructor(conflicts: CellConflictError[]) {
    super("cell_occupied");
    this.name = "CellOccupiedError";
    this.conflicts = conflicts;
  }
}

export type InsertSamplesBulkParams = {
  samples: BulkSampleInput[];
  actor: { username: string; role: string };
  skipCellConflicts?: boolean;
};

export async function insertSamplesBulk(
  tx: BulkTx,
  logger: FastifyBaseLogger,
  {
    samples: rawSamples,
    actor,
    skipCellConflicts = false,
  }: InsertSamplesBulkParams,
) {
  const standIds = [
    ...new Set(rawSamples.flatMap((s) => (s.stand_id ? [s.stand_id] : []))),
  ];
  const requisitesByStandId = await getStandRequisitesByIds(
    { db: tx, logger },
    standIds,
  );

  const samples = rawSamples.map((s) => {
    const requisites = s.stand_id
      ? requisitesByStandId.get(s.stand_id)
      : undefined;
    return {
      ...s,
      ...(requisites ?? {}),
      patient_number:
        s.patient_number ??
        derivePatientNumber(s.aliquot_number ?? null) ??
        undefined,
    };
  });
  const originalIndexes = new Map(
    samples.map((sample, row_index) => [sample, row_index]),
  );

  logger.debug(
    {
      stand_ids: [
        ...new Set(samples.flatMap((s) => (s.stand_id ? [s.stand_id] : []))),
      ],
      row_count: samples.length,
    },
    "insertSamplesBulk received rows",
  );

  const nonReserved = samples.filter((s) => !s.is_reserved);
  const reserved = samples.filter((s) => s.is_reserved);

  const dbSkipped: BulkSkippedEntry[] = [];
  const skippedSamples = new Set<(typeof samples)[number]>();

  if (nonReserved.length > 0) {
    const existingConflicts = await findExistingSampleConflicts(
      tx,
      nonReserved.map((sample) => ({
        row_index: originalIndexes.get(sample) as number,
        ...sample,
      })),
    );
    for (const conflict of existingConflicts) {
      const sample = samples[conflict.row_index];
      if (!sample) continue;
      const field =
        conflict.reason === "already_exists_in_db" ? "aliquot_number" : "lvl";
      dbSkipped.push({
        row_index: conflict.row_index,
        aliquot_number: sample.aliquot_number ?? null,
        lvl: sample.lvl ?? null,
        project_id: sample.project_id,
        reason: conflict.reason,
        message: skipReasonMessage(field, conflict.reason),
      });
      skippedSamples.add(sample);
    }

    const withLvl = nonReserved.filter((sample) => sample.lvl != null);
    const seenLvlInBatch = new Set<string>();
    for (const sample of withLvl) {
      if (skippedSamples.has(sample)) continue;
      const lvl = sample.lvl as string;
      if (seenLvlInBatch.has(lvl)) {
        dbSkipped.push({
          row_index: originalIndexes.get(sample),
          aliquot_number: sample.aliquot_number ?? null,
          lvl,
          project_id: sample.project_id,
          reason: "lvl_duplicate_in_request",
          message: skipReasonMessage("lvl", "lvl_duplicate_in_request"),
        });
        skippedSamples.add(sample);
      } else {
        seenLvlInBatch.add(lvl);
      }
    }
  }

  let samplesToInsert = [
    ...nonReserved.filter((sample) => !skippedSamples.has(sample)),
    ...reserved,
  ];
  const cellConflicts = await findCellConflicts(
    tx,
    samplesToInsert.map((sample) => ({
      row_index: originalIndexes.get(sample) as number,
      stand_id: sample.stand_id,
      rack_position: sample.rack_position,
    })),
  );
  const cellSkipped: BulkSkippedEntry[] = [];
  if (cellConflicts.length > 0) {
    if (!skipCellConflicts) throw new CellOccupiedError(cellConflicts);

    const conflictedIndexes = new Set<number>();
    for (const conflict of cellConflicts) {
      const sample = samples[conflict.row_index];
      const error = conflict.errors[0];
      if (!sample || !error) continue;
      conflictedIndexes.add(conflict.row_index);
      cellSkipped.push({
        row_index: conflict.row_index,
        aliquot_number: sample.aliquot_number ?? null,
        lvl: sample.lvl ?? null,
        project_id: sample.project_id,
        reason: error.reason.startsWith("duplicate_in_request:")
          ? "cell_duplicate_in_request"
          : "cell_occupied",
        message: cellConflictMessage(error.reason),
      });
    }
    samplesToInsert = samplesToInsert.filter(
      (sample) =>
        !conflictedIndexes.has(originalIndexes.get(sample) as number),
    );
  }

  const insertIndexes = samplesToInsert.map(
    (sample) => originalIndexes.get(sample) as number,
  );
  const toInsert = samplesToInsert.map(mapVolumeFields);

  const conflictSkipped: BulkSkippedEntry[] = [];
  let insertedRows: SampleSelect[] = [];

  if (toInsert.length > 0) {
    try {
      insertedRows = await tx.transaction((sp: BulkTx) =>
        sp.insert(Sample).values(toInsert).returning(),
      );
    } catch (batchError) {
      if (uniqueViolation(batchError) === null) throw batchError;

      for (const [index, s] of toInsert.entries()) {
        try {
          const inserted = await tx.transaction((sp: BulkTx) =>
            sp.insert(Sample).values(s).returning(),
          );
          insertedRows.push(...inserted);
        } catch (rowError) {
          const violation = uniqueViolation(rowError);
          if (violation === null) throw rowError;
          conflictSkipped.push({
            row_index: insertIndexes[index],
            aliquot_number: (s.aliquot_number as string | undefined) ?? null,
            lvl: (s.lvl as string | undefined) ?? null,
            project_id: s.project_id as string,
            reason: violation.reason,
            message: skipReasonMessage(violation.field, violation.reason),
          });
        }
      }
    }
  }

  await logActions(
    { db: tx, logger },
    insertedRows.map((row) => ({
      entity_type: "sample",
      entity_id: row.id,
      action: "sample_created",
      username: actor.username,
      role: actor.role,
      details: {
        aliquot_number: row.aliquot_number ?? null,
        lvl: row.lvl ?? null,
      },
    })),
  );

  const ids = insertedRows.map((r) => r.id);
  const enriched =
    ids.length > 0
      ? await tx
          .select(sampleSelectFields)
          .from(Sample)
          .where(inArray(Sample.id, ids))
      : [];

  const order = new Map(ids.map((id, idx) => [id, idx]));
  enriched.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

  return {
    inserted: enriched,
    skipped: [...dbSkipped, ...cellSkipped, ...conflictSkipped],
  };
}
