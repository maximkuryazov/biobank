import { isNotNull, sql } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { Sample } from "../schemas/Sample.js";

export type StandRequisiteSuggestions = {
  racks: string[];
  shelves: string[];
  cells: string[];
};

function toValues(rows: { value: string | null }[]): string[] {
  return rows
    .map((row) => row.value)
    .filter((value): value is string => !!value);
}

export async function getStandRequisiteSuggestions(
  deps: DbActionDeps,
): Promise<StandRequisiteSuggestions> {
  const [rackRows, shelfRows, cellRows] = await Promise.all([
    deps.db
      .selectDistinct({ value: Sample.rack })
      .from(Sample)
      .where(isNotNull(Sample.rack))
      .orderBy(sql`${Sample.rack} asc`)
      .limit(500),
    deps.db
      .selectDistinct({ value: Sample.shelf })
      .from(Sample)
      .where(isNotNull(Sample.shelf))
      .orderBy(sql`${Sample.shelf} asc`)
      .limit(500),
    deps.db
      .selectDistinct({ value: Sample.cell })
      .from(Sample)
      .where(isNotNull(Sample.cell))
      .orderBy(sql`${Sample.cell} asc`)
      .limit(500),
  ]);

  return {
    racks: toValues(rackRows),
    shelves: toValues(shelfRows),
    cells: toValues(cellRows),
  };
}
