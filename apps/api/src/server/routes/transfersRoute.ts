import { aliasedTable } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { Location } from "../../db/schemas/Location.js";
import { Status } from "../../db/schemas/Status.js";
import { Transfer } from "../../db/schemas/Transfer.js";
import { uuidSchema } from "../../shared/schemas/common.js";
import { requireRole } from "../plugins/requireRole.js";
import {
  getTransfersListAction,
  getTransferByIdAction,
  createTransferAction,
  acceptTransferInLabAction,
  closeTransferByMonitorAction,
} from "../../db/actions/transfers.js";

const deliveryTypeValues = ["single", "bulk"] as const;
const tempConditionValues = ["ambient", "minus_20", "frozen"] as const;

const transferSchema = z.object({
  id: z.string().uuid(),
  status_id: z.string().uuid(),
  status_name: z.string().nullable(),
  from_location_id: z.string().uuid(),
  to_location_id: z.string().uuid(),
  from_location_name: z.string().nullable(),
  to_location_name: z.string().nullable(),
  institution_name: z.string(),
  protocol_number: z.string(),
  delivery_type: z.enum(deliveryTypeValues),
  temperature_condition: z.enum(tempConditionValues),
  estimated_arrival_time: z.string().nullable(),
  bulk_file_url: z.string().nullable(),
  transfer_date: z.coerce.string(),
  initiated_by: z.string(),
  general_comment: z.string().nullable(),
  diagnosis: z.string().nullable(),
  pbmc_count: z.number(),
  serum_count: z.number(),
  blood_count: z.number(),
  receive_date: z.coerce.string().nullable(),
  investigator_confirmed: z.boolean(),
  lab_notes: z.string().nullable(),
  received_by: z.string().nullable(),
  monitor_checked: z.boolean(),
  reviewed_by: z.string().nullable(),
  created_at: z.coerce.string(),
  updated_at: z.coerce.string(),
  patient_number: z.string().nullable(),
  aliquot_number: z.string().nullable(),
  container_type: z.string().nullable(),
  sample_volume: z.string().nullable(),
  biomaterial_type_id: z.string().uuid().nullable(),
});

const transferRowSchema = transferSchema.omit({
  status_name: true,
  from_location_name: true,
  to_location_name: true,
});

const createBulkSchema = z.object({
  status_id: uuidSchema,
  from_location_id: uuidSchema,
  to_location_id: uuidSchema,
  institution_name: z.string().optional(),
  protocol_number: z.string().optional(),
  temperature_condition: z.enum(tempConditionValues).default("ambient"),
  estimated_arrival_time: z.string().optional().nullable(),
  bulk_file_url: z.string().optional().nullable(),
  diagnosis: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  general_comment: z.string().optional().nullable(),
  patient_number: z.string().optional().nullable(),
  aliquot_number: z.string().optional().nullable(),
  container_type: z.string().optional().nullable(),
  sample_volume: z.string().optional().nullable(),
  biomaterial_type_id: uuidSchema.optional().nullable(),
  pbmc_count: z.number().optional().default(0),
  serum_count: z.number().optional().default(0),
  blood_count: z.number().optional().default(0),
  sample_ids: z.array(uuidSchema).optional().default([]),
});

const createSchema = z.object({
  status_id: uuidSchema,
  from_location_id: uuidSchema,
  to_location_id: uuidSchema,
  institution_name: z.string().min(1),
  protocol_number: z.string().min(1),
  delivery_type: z.enum(deliveryTypeValues).default("single"),
  temperature_condition: z.enum(tempConditionValues).default("ambient"),
  estimated_arrival_time: z.string().optional().nullable(),
  bulk_file_url: z.string().url().optional().nullable(),
  diagnosis: z.string().optional().nullable(),
  general_comment: z.string().optional().nullable(),
  patient_number: z.string().optional().nullable(),
  aliquot_number: z.string().optional().nullable(),
  container_type: z.string().optional().nullable(),
  sample_volume: z.string().optional().nullable(),
  biomaterial_type_id: uuidSchema.optional().nullable(),
  pbmc_count: z.number().optional().default(0),
  serum_count: z.number().optional().default(0),
  blood_count: z.number().optional().default(0),
  sample_ids: z.array(uuidSchema).optional().default([]),
});

const labAcceptSchema = z.object({
  status_id: uuidSchema,
  investigator_confirmed: z.literal(true),
  lab_notes: z.string().optional().nullable(),
});

const monitorCloseSchema = z.object({
  status_id: uuidSchema,
  monitor_checked: z.literal(true),
});

const querySchema = z.object({
  status_id: uuidSchema.optional(),
  from_location_id: uuidSchema.optional(),
  to_location_id: uuidSchema.optional(),
  protocol_number: z.string().optional(),
  institution_name: z.string().optional(),
  limit: z.coerce.number().min(1).max(1000).default(100),
  offset: z.coerce.number().min(0).default(0),
});

const paramsSchema = z.object({ id: uuidSchema });

export const transfersRoute: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", fastify.authenticate);
  const db = fastify.db;

  const fromLoc = aliasedTable(Location, "from_loc");
  const toLoc = aliasedTable(Location, "to_loc");
  const selectShape = {
    id: Transfer.id,
    status_id: Transfer.status_id,
    status_name: Status.name,
    from_location_id: Transfer.from_location_id,
    to_location_id: Transfer.to_location_id,
    from_location_name: fromLoc.name,
    to_location_name: toLoc.name,
    institution_name: Transfer.institution_name,
    protocol_number: Transfer.protocol_number,
    delivery_type: Transfer.delivery_type,
    temperature_condition: Transfer.temperature_condition,
    estimated_arrival_time: Transfer.estimated_arrival_time,
    bulk_file_url: Transfer.bulk_file_url,
    transfer_date: Transfer.transfer_date,
    initiated_by: Transfer.initiated_by,
    general_comment: Transfer.general_comment,
    diagnosis: Transfer.diagnosis,
    pbmc_count: Transfer.pbmc_count,
    serum_count: Transfer.serum_count,
    blood_count: Transfer.blood_count,
    receive_date: Transfer.receive_date,
    investigator_confirmed: Transfer.investigator_confirmed,
    lab_notes: Transfer.lab_notes,
    received_by: Transfer.received_by,
    monitor_checked: Transfer.monitor_checked,
    reviewed_by: Transfer.reviewed_by,
    created_at: Transfer.created_at,
    updated_at: Transfer.updated_at,
    patient_number: Transfer.patient_number,
    aliquot_number: Transfer.aliquot_number,
    container_type: Transfer.container_type,
    sample_volume: Transfer.sample_volume,
    biomaterial_type_id: Transfer.biomaterial_type_id,
  };

  fastify.get(
    "/transfers",
    {
      schema: {
        tags: ["transfers"],
        querystring: querySchema,
        response: {
          200: z.object({
            data: z.array(transferSchema),
            total: z.number(),
            limit: z.number(),
            offset: z.number(),
          }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const q = request.query as z.infer<typeof querySchema>;
      const { rows, total } = await getTransfersListAction(
        { db, logger: request.log },
        q,
        selectShape,
        fromLoc,
        toLoc
      );

      return {
        data: rows,
        total,
        limit: q.limit,
        offset: q.offset,
      };
    },
  );

  fastify.get(
    "/transfers/:id",
    {
      schema: {
        tags: ["transfers"],
        params: paramsSchema,
        response: {
          200: transferSchema,
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const row = await getTransferByIdAction(
        { db, logger: request.log },
        id,
        selectShape,
        fromLoc,
        toLoc
      );

      if (!row) {
        reply.code(404);
        return { error: "Transfer not found" };
      }
      return row;
    },
  );

  fastify.post(
    "/transfers",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["transfers"],
        body: createSchema,
        response: { 201: transferRowSchema },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const body = request.body as z.infer<typeof createSchema>;
      const created = await createTransferAction(
        { db, logger: request.log, user: request.user },
        { ...body, delivery_type: "single" }
      );

      return reply.code(201).send(created);
    },
  );

  fastify.post(
    "/transfers/bulk",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["transfers"],
        body: createBulkSchema,
        response: { 201: transferRowSchema },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const body = request.body as z.infer<typeof createBulkSchema>;
      const created = await createTransferAction(
        { db, logger: request.log, user: request.user },
        {
          ...body,
          delivery_type: "bulk",
          institution_name: body.institution_name ?? "Unknown Institution",
          protocol_number: body.protocol_number ?? "N/A",
          general_comment: body.notes ?? body.general_comment ?? null,
        }
      );
      reply.code(201).send(created);
    },
  );

  fastify.patch(
    "/transfers/:id/lab-accept",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["transfers"],
        params: paramsSchema,
        body: labAcceptSchema,
        response: { 
          200: transferRowSchema,
          404: z.object({ error: z.string() })
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const body = request.body as z.infer<typeof labAcceptSchema>;

      const updated = await acceptTransferInLabAction(
        { db, logger: request.log, user: request.user },
        id,
        body
      );

      if (!updated) {
        reply.code(404);
        return { error: "Transfer not found" };
      }
      return updated;
    },
  );

  fastify.patch(
    "/transfers/:id/monitor-close",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["transfers"],
        params: paramsSchema,
        body: monitorCloseSchema,
        response: { 
          200: transferRowSchema,
          404: z.object({ error: z.string() })
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const body = request.body as z.infer<typeof monitorCloseSchema>;

      const updated = await closeTransferByMonitorAction(
        { db, logger: request.log, user: request.user },
        id,
        body
      );

      if (!updated) {
        reply.code(404);
        return { error: "Transfer not found" };
      }
      return updated;
    },
  );
};