import { and, eq, isNull } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { Stand } from "../schemas/Stand.js";
import { deleteReservedByStand } from "./deleteReservedByStand.js";

export type DeleteStandInput = {
  stand_id: string;
  username: string;
  role: string;
};

export async function deleteStand(deps: DbActionDeps, input: DeleteStandInput) {
  return deps.db.transaction(async (tx: DbActionDeps["db"]) => {
    await deleteReservedByStand(
      { db: tx, logger: deps.logger },
      {
        stand_id: input.stand_id,
        username: input.username,
        role: input.role,
      },
    );

    const [updated] = await tx
      .update(Stand)
      .set({ deleted_at: new Date() })
      .where(and(eq(Stand.id, input.stand_id), isNull(Stand.deleted_at)))
      .returning();

    return updated;
  });
}
