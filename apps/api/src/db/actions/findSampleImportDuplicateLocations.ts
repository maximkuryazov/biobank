import { and, eq, inArray, isNull } from "drizzle-orm";
import { Sample } from "../schemas/Sample.js";
import { Stand } from "../schemas/Stand.js";
import type { BulkTx } from "./insertSamplesBulk.js";

export type DuplicateLocation = {
  stand_barcode: string | null;
  rack_position: string | null;
};

export type DuplicateLocationLookupInput = {
  aliquotKeys: { project_id: string; aliquot_number: string }[];
  lvlValues: string[];
};

export type DuplicateLocationLookupResult = {
  byAliquot: Map<string, DuplicateLocation>;
  byLvl: Map<string, DuplicateLocation>;
};

export async function findSampleImportDuplicateLocations(
  tx: BulkTx,
  { aliquotKeys, lvlValues }: DuplicateLocationLookupInput,
): Promise<DuplicateLocationLookupResult> {
  const projectIds = [...new Set(aliquotKeys.map((key) => key.project_id))];
  const aliquotNumbers = [
    ...new Set(aliquotKeys.map((key) => key.aliquot_number)),
  ];
  const uniqueLvlValues = [...new Set(lvlValues)];

  const [aliquotRows, lvlRows] = await Promise.all([
    projectIds.length > 0 && aliquotNumbers.length > 0
      ? tx
          .select({
            project_id: Sample.project_id,
            aliquot_number: Sample.aliquot_number,
            rack_position: Sample.rack_position,
            stand_barcode: Stand.barcode,
          })
          .from(Sample)
          .leftJoin(Stand, eq(Sample.stand_id, Stand.id))
          .where(
            and(
              inArray(Sample.project_id, projectIds),
              inArray(Sample.aliquot_number, aliquotNumbers),
              eq(Sample.is_reserved, false),
              isNull(Sample.deleted_at),
            ),
          )
      : Promise.resolve([]),
    uniqueLvlValues.length > 0
      ? tx
          .select({
            lvl: Sample.lvl,
            rack_position: Sample.rack_position,
            stand_barcode: Stand.barcode,
          })
          .from(Sample)
          .leftJoin(Stand, eq(Sample.stand_id, Stand.id))
          .where(
            and(
              inArray(Sample.lvl, uniqueLvlValues),
              eq(Sample.is_reserved, false),
              isNull(Sample.deleted_at),
            ),
          )
      : Promise.resolve([]),
  ]);

  const byAliquot = new Map<string, DuplicateLocation>();
  for (const row of aliquotRows) {
    byAliquot.set(`${row.project_id}::${row.aliquot_number}`, {
      stand_barcode: row.stand_barcode,
      rack_position: row.rack_position,
    });
  }

  const byLvl = new Map<string, DuplicateLocation>();
  for (const row of lvlRows) {
    if (!row.lvl) continue;
    byLvl.set(row.lvl, {
      stand_barcode: row.stand_barcode,
      rack_position: row.rack_position,
    });
  }

  return { byAliquot, byLvl };
}
