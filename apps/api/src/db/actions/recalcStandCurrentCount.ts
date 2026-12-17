import { eq, sql } from "drizzle-orm";
import { Sample } from "../schemas/Sample.js";
import { Stand } from "../schemas/Stand.js";
import type { BulkTx } from "./insertSamplesBulk.js";

export async function recalcStandCurrentCount(
  tx: BulkTx,
  standIds: (string | null | undefined)[],
): Promise<void> {
  const uniqueIds = [...new Set(standIds.filter((id): id is string => !!id))];
  for (const standId of uniqueIds) {
    await tx
      .update(Stand)
      .set({
        current_count: sql`(
          SELECT COUNT(*)::int FROM ${Sample}
          WHERE ${Sample.stand_id} = ${standId} AND ${Sample.deleted_at} IS NULL
        )`,
        updated_at: new Date(),
      })
      .where(eq(Stand.id, standId));
  }
}
