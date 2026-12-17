import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { Transfer, type TransferInsert } from "../schemas/Transfer.js";
import { logAction } from "./logAction.js";

export type CreateTransferWithLogInput = {
  transfer: Omit<TransferInsert, "initiated_by">;
  username: string;
  role: string;
};

export type CreateTransfersBulkWithLogInput = {
  transfers: Array<Omit<TransferInsert, "initiated_by">>;
  username: string;
  role: string;
};

function mapTransferInput(
  input: Omit<TransferInsert, "initiated_by">,
  username: string,
): TransferInsert {
  return {
    sample_id: input.sample_id,
    from_location_id: input.from_location_id,
    to_location_id: input.to_location_id,
    transfer_date: input.transfer_date ?? new Date(),
    status: input.status,
    notes: input.notes ?? null,
    initiated_by: username,
  };
}

export async function createTransferWithLog(
  deps: DbActionDeps,
  input: CreateTransferWithLogInput,
) {
  return deps.db.transaction(async (tx: DbActionDeps["db"]) => {
    const [row] = await tx
      .insert(Transfer)
      .values(mapTransferInput(input.transfer, input.username))
      .returning();

    await logAction(
      { db: tx, logger: deps.logger },
      {
        entity_type: "transfer",
        entity_id: row.id,
        action: "sample_transferred",
        username: input.username,
        role: input.role,
        details: { sample_id: row.sample_id },
      },
    );

    return row;
  });
}

export async function createTransfersBulkWithLog(
  deps: DbActionDeps,
  input: CreateTransfersBulkWithLogInput,
) {
  return deps.db.transaction(async (tx: DbActionDeps["db"]) => {
    const rows = await tx
      .insert(Transfer)
      .values(
        input.transfers.map((transfer) =>
          mapTransferInput(transfer, input.username),
        ),
      )
      .returning();

    for (const row of rows) {
      await logAction(
        { db: tx, logger: deps.logger },
        {
          entity_type: "transfer",
          entity_id: row.id,
          action: "sample_transferred",
          username: input.username,
          role: input.role,
          details: { sample_id: row.sample_id },
        },
      );
    }

    return rows;
  });
}
