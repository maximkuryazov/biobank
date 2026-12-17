import type { DbActionDeps } from "../../types/DbActionDeps.js";
import {
  Sample,
  type SampleInsert,
  type SampleSelect,
} from "../schemas/Sample.js";

export async function insertSample(
  deps: DbActionDeps,
  values: SampleInsert,
): Promise<SampleSelect> {
  const [row] = await deps.db.insert(Sample).values(values).returning();
  return row;
}
