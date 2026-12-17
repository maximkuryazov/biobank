import { and, eq, inArray, isNull } from "drizzle-orm";
import type { getSamples } from "./getSamples.js";
import { Sample } from "../schemas/Sample.js";

export type CellConflictError = {
  row_index: number;
  errors: Array<{
    field: string;
    id: string;
    reason: string;
  }>;
};

export type CellCandidate = {
  row_index: number;
  sample_id?: string;
  stand_id?: string | null;
  rack_position?: string | null;
};

export type ExistingSampleCandidate = {
  row_index: number;
  project_id: string;
  aliquot_number?: string | null;
  lvl?: string | null;
  is_reserved?: boolean;
};

export type ExistingSampleConflict = {
  row_index: number;
  reason: "already_exists_in_db" | "lvl_already_exists";
};

export function hasStandNotAccepting(
  errors: Array<{ reason: string }>,
): boolean {
  return errors.some((error) => error.reason === "stand_not_accepting");
}

type ActiveCellCandidate = {
  row_index: number;
  sample_id?: string;
  stand_id: string;
  rack_position: string;
};

export function normalizeRackPosition(value?: string | null): string | null {
  const normalized = value?.trim().toUpperCase();
  return normalized || null;
}

export async function findExistingSampleConflicts(
  db: Parameters<typeof getSamples>[0]["db"],
  candidates: ExistingSampleCandidate[],
): Promise<ExistingSampleConflict[]> {
  const active = candidates.filter((candidate) => !candidate.is_reserved);
  const projectIds = [
    ...new Set(active.map((candidate) => candidate.project_id)),
  ];
  const aliquotNumbers = [
    ...new Set(
      active.flatMap((candidate) =>
        candidate.aliquot_number ? [candidate.aliquot_number] : [],
      ),
    ),
  ];
  const lvlValues = [
    ...new Set(
      active.flatMap((candidate) => (candidate.lvl ? [candidate.lvl] : [])),
    ),
  ];

  const [existingAliquots, existingLvls] = await Promise.all([
    projectIds.length > 0 && aliquotNumbers.length > 0
      ? db
          .select({
            project_id: Sample.project_id,
            aliquot_number: Sample.aliquot_number,
          })
          .from(Sample)
          .where(
            and(
              inArray(Sample.project_id, projectIds),
              inArray(Sample.aliquot_number, aliquotNumbers),
              eq(Sample.is_reserved, false),
              isNull(Sample.deleted_at),
            ),
          )
      : Promise.resolve([]),
    lvlValues.length > 0
      ? db
          .select({ lvl: Sample.lvl })
          .from(Sample)
          .where(
            and(inArray(Sample.lvl, lvlValues), isNull(Sample.deleted_at)),
          )
      : Promise.resolve([]),
  ]);

  const aliquotKeys = new Set(
    existingAliquots.map(
      (sample) => `${sample.project_id}::${sample.aliquot_number}`,
    ),
  );
  const existingLvlValues = new Set(existingLvls.map((sample) => sample.lvl));
  const conflicts: ExistingSampleConflict[] = [];

  for (const candidate of active) {
    if (
      candidate.aliquot_number &&
      aliquotKeys.has(`${candidate.project_id}::${candidate.aliquot_number}`)
    ) {
      conflicts.push({
        row_index: candidate.row_index,
        reason: "already_exists_in_db",
      });
    } else if (candidate.lvl && existingLvlValues.has(candidate.lvl)) {
      conflicts.push({
        row_index: candidate.row_index,
        reason: "lvl_already_exists",
      });
    }
  }

  return conflicts;
}

function cellKey(standId: string, rackPosition: string): string {
  return `${standId}::${rackPosition}`;
}

function addCellConflict(
  conflicts: CellConflictError[],
  conflictedRows: Set<number>,
  candidate: ActiveCellCandidate,
  reason: string,
) {
  if (conflictedRows.has(candidate.row_index)) return;
  conflictedRows.add(candidate.row_index);

  conflicts.push({
    row_index: candidate.row_index,
    errors: [
      {
        field: "rack_position",
        id: candidate.stand_id,
        reason,
      },
    ],
  });
}

export function cellConflictMessage(reason: string): string {
  const [, rackPosition] = reason.split(":");
  if (reason.startsWith("duplicate_in_request:")) {
    return `Ячейка ${rackPosition} в штативе уже указана в этом файле`;
  }
  if (reason.startsWith("cell_occupied:")) {
    return `Ячейка ${rackPosition} в штативе уже занята`;
  }
  return "Ячейка в штативе недоступна";
}

export async function findCellConflicts(
  db: Parameters<typeof getSamples>[0]["db"],
  candidates: CellCandidate[],
): Promise<CellConflictError[]> {
  const active: ActiveCellCandidate[] = [];
  const conflicts: CellConflictError[] = [];
  const conflictedRows = new Set<number>();

  for (const candidate of candidates) {
    const rackPosition = normalizeRackPosition(candidate.rack_position);
    if (!candidate.stand_id || !rackPosition) continue;
    active.push({
      row_index: candidate.row_index,
      sample_id: candidate.sample_id,
      stand_id: candidate.stand_id,
      rack_position: rackPosition,
    });
  }

  const seen = new Map<string, ActiveCellCandidate>();

  for (const candidate of active) {
    const key = cellKey(candidate.stand_id, candidate.rack_position);
    const previous = seen.get(key);
    if (previous) {
      addCellConflict(
        conflicts,
        conflictedRows,
        previous,
        `duplicate_in_request:${previous.rack_position}`,
      );
      addCellConflict(
        conflicts,
        conflictedRows,
        candidate,
        `duplicate_in_request:${candidate.rack_position}`,
      );
      continue;
    }
    seen.set(key, candidate);
  }

  const standIds = [...new Set(active.map((candidate) => candidate.stand_id))];
  const rackPositions = [
    ...new Set(active.map((candidate) => candidate.rack_position)),
  ];

  if (standIds.length === 0 || rackPositions.length === 0) {
    return conflicts;
  }

  const existing = await db
    .select({
      id: Sample.id,
      stand_id: Sample.stand_id,
      rack_position: Sample.rack_position,
    })
    .from(Sample)
    .where(
      and(
        inArray(Sample.stand_id, standIds),
        inArray(Sample.rack_position, rackPositions),
        isNull(Sample.deleted_at),
      ),
    );

  const occupied = new Map(
    (existing as Array<{ id: string; stand_id: string | null; rack_position: string | null }>)
      .filter((row) => row.stand_id && row.rack_position)
      .map((row) => [
        cellKey(
          row.stand_id as string,
          normalizeRackPosition(row.rack_position) as string,
        ),
        row.id,
      ]),
  );

  for (const candidate of active) {
    const occupiedBy = occupied.get(
      cellKey(candidate.stand_id, candidate.rack_position),
    );
    if (occupiedBy && occupiedBy !== candidate.sample_id) {
      addCellConflict(
        conflicts,
        conflictedRows,
        candidate,
        `cell_occupied:${candidate.rack_position}`,
      );
    }
  }

  return conflicts;
}
