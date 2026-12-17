import { and, eq, inArray, desc, sql } from "drizzle-orm";
import { Transfer } from "../schemas/Transfer.js";
import { Sample } from "../schemas/Sample.js";
import { Status } from "../schemas/Status.js";
import { logAction } from "./logAction.js";

type DbClient = any;

interface ActionContext {
  db: DbClient;
  logger: any;
  user: { username: string; role: string };
}

export async function getTransfersListAction(
  ctx: Omit<ActionContext, "user">,
  filters: {
    status_id?: string;
    from_location_id?: string;
    to_location_id?: string;
    protocol_number?: string;
    institution_name?: string;
    limit: number;
    offset: number;
  },
  selectShape: Record<string, any>,
  fromLoc: any,
  toLoc: any
) {
  const conditions = [];
  if (filters.status_id) conditions.push(eq(Transfer.status_id, filters.status_id));
  if (filters.from_location_id) conditions.push(eq(Transfer.from_location_id, filters.from_location_id));
  if (filters.to_location_id) conditions.push(eq(Transfer.to_location_id, filters.to_location_id));
  if (filters.protocol_number) conditions.push(eq(Transfer.protocol_number, filters.protocol_number));
  if (filters.institution_name) conditions.push(eq(Transfer.institution_name, filters.institution_name));

  const where = conditions.length ? and(...conditions) : undefined;

  const [rows, total] = await Promise.all([
    ctx.db
      .select(selectShape)
      .from(Transfer)
      .leftJoin(Status, eq(Transfer.status_id, Status.id))
      .leftJoin(fromLoc, eq(Transfer.from_location_id, fromLoc.id))
      .leftJoin(toLoc, eq(Transfer.to_location_id, toLoc.id))
      .where(where)
      .limit(filters.limit)
      .offset(filters.offset)
      .orderBy(desc(Transfer.transfer_date)),
    ctx.db.select({ count: sql<number>`count(*)` }).from(Transfer).where(where),
  ]);

  return {
    rows,
    total: Number(total?.count ?? 0),
  };
}

export async function getTransferByIdAction(
  ctx: Omit<ActionContext, "user">,
  id: string,
  selectShape: Record<string, any>,
  fromLoc: any,
  toLoc: any
) {
  const rows = await ctx.db
    .select(selectShape)
    .from(Transfer)
    .leftJoin(Status, eq(Transfer.status_id, Status.id))
    .leftJoin(fromLoc, eq(Transfer.from_location_id, fromLoc.id))
    .leftJoin(toLoc, eq(Transfer.to_location_id, toLoc.id))
    .where(eq(Transfer.id, id))
    .limit(1);

  return rows || null;
}

export async function createTransferAction(ctx: ActionContext, data: any) {
  return await ctx.db.transaction(async (tx: any) => {
    const [row] = await tx
      .insert(Transfer)
      .values({
        status_id: data.status_id,
        from_location_id: data.from_location_id,
        to_location_id: data.to_location_id,
        institution_name: data.institution_name,
        protocol_number: data.protocol_number,
        delivery_type: data.delivery_type,
        temperature_condition: data.temperature_condition,
        estimated_arrival_time: data.estimated_arrival_time ?? null,
        bulk_file_url: data.bulk_file_url ?? null,
        diagnosis: data.diagnosis ?? null,
        general_comment: data.general_comment ?? null,
        pbmc_count: data.pbmc_count ?? 0,
        serum_count: data.serum_count ?? 0,
        blood_count: data.blood_count ?? 0,
        initiated_by: ctx.user.username,
        patient_number: data.patient_number ?? null,
        aliquot_number: data.aliquot_number ?? null,
        container_type: data.container_type ?? null,
        sample_volume: data.sample_volume ?? null,
        biomaterial_type_id: data.biomaterial_type_id ?? null,
      })
      .returning();

    if (data.sample_ids && data.sample_ids.length > 0) {
      await tx
        .update(Sample)
        .set({ transfer_id: row.id })
        .where(inArray(Sample.id, data.sample_ids));
    }

    await logAction(
      { db: tx, logger: ctx.logger },
      {
        entity_type: "transfer",
        entity_id: row.id,
        action: "transfer_initiated",
        username: ctx.user.username,
        role: ctx.user.role,
        details: {
          delivery_type: row.delivery_type,
          institution: row.institution_name,
          file: row.bulk_file_url ?? null,
        },
      },
    );

    return row;
  });
}

export async function acceptTransferInLabAction(
  ctx: ActionContext,
  id: string,
  data: { status_id: string; investigator_confirmed: boolean; lab_notes?: string | null }
) {
  return await ctx.db.transaction(async (tx: any) => {
    const [existing] = await tx
      .select()
      .from(Transfer)
      .where(eq(Transfer.id, id))
      .for("update");

    if (!existing) return null;

    const [row] = await tx
      .update(Transfer)
      .set({
        status_id: data.status_id,
        receive_date: new Date(),
        investigator_confirmed: data.investigator_confirmed,
        lab_notes: data.lab_notes ?? null,
        received_by: ctx.user.username,
        updated_at: new Date(),
      })
      .where(eq(Transfer.id, id))
      .returning();

    await logAction(
      { db: tx, logger: ctx.logger },
      {
        entity_type: "transfer",
        entity_id: row.id,
        action: "transfer_lab_accepted",
        username: ctx.user.username,
        role: ctx.user.role,
        details: { investigator_confirmed: row.investigator_confirmed },
      },
    );
    return row;
  });
}

export async function closeTransferByMonitorAction(
  ctx: ActionContext,
  id: string,
  data: { status_id: string; monitor_checked: boolean }
) {
  return await ctx.db.transaction(async (tx: any) => {
    const [existing] = await tx
      .select()
      .from(Transfer)
      .where(eq(Transfer.id, id))
      .for("update");

    if (!existing) return null;

    const [row] = await tx
      .update(Transfer)
      .set({
        status_id: data.status_id,
        monitor_checked: data.monitor_checked,
        reviewed_by: ctx.user.username,
        updated_at: new Date(),
      })
      .where(eq(Transfer.id, id))
      .returning();

    await logAction(
      { db: tx, logger: ctx.logger },
      {
        entity_type: "transfer",
        entity_id: row.id,
        action: "transfer_monitor_closed",
        username: ctx.user.username,
        role: ctx.user.role,
        details: { monitor_checked: row.monitor_checked },
      },
    );
    return row;
  });
}