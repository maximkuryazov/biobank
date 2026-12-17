import { and, eq } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { Sample } from "../schemas/Sample.js";
import { logAction } from "./logAction.js";
import { recalcStandCurrentCount } from "./recalcStandCurrentCount.js";

export type DeleteReservedInput = {
  stand_id: string;
  username: string;
  role: string;
};

export type DeleteReservedResult = { deletedIds: string[] };

export async function deleteReservedByStand(
  deps: DbActionDeps,
  input: DeleteReservedInput,
): Promise<DeleteReservedResult> {
  return deps.db.transaction(async (tx: DbActionDeps["db"]) => {
    const deleted = await tx
      .delete(Sample)
      .where(
        and(eq(Sample.stand_id, input.stand_id), eq(Sample.is_reserved, true)),
      )
      .returning({ id: Sample.id });

    if (deleted.length > 0) {
      await recalcStandCurrentCount(tx, [input.stand_id]);
      await logAction(
        { db: tx, logger: deps.logger },
        {
          entity_type: "stand",
          entity_id: input.stand_id,
          action: "reserved_cleared",
          username: input.username,
          role: input.role,
          details: { count: deleted.length },
        },
      );
    }

    return { deletedIds: deleted.map((d: { id: string }) => d.id) };
  });
}
