import {
  and,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  type SQL,
  sql,
} from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { deleteReservedByStand } from "../../db/actions/deleteReservedByStand.js";
import { deleteStand } from "../../db/actions/deleteStand.js";
import { getStandRequisites } from "../../db/actions/getStandRequisites.js";
import { getStandsWithOccupancy } from "../../db/actions/getStandsWithOccupancy.js";
import { logAction } from "../../db/actions/logAction.js";
import { saveStandRequisites } from "../../db/actions/saveStandRequisites.js";
import { usageStatusSql } from "../../db/actions/sampleSelectFields.js";
import { StandNotFoundError } from "../../db/actions/updateStandRequisites.js";
import {
  pickStandSearchMatches,
  type StandSearchSampleMatch,
} from "../../db/actions/standSearch.js";
import { BiomaterialType } from "../../db/schemas/BiomaterialType.js";
import { Project } from "../../db/schemas/Project.js";
import { Sample } from "../../db/schemas/Sample.js";
import { Stand } from "../../db/schemas/Stand.js";
import { uuidSchema } from "../../shared/schemas/common.js";
import { usageStatusEnum } from "../../shared/schemas/samplesQuery.js";
import { requireRole } from "../plugins/requireRole.js";

const standStatusSchema = z.enum(["filling", "full", "sealed"]);

const standSchema = z.object({
  id: z.string().uuid(),
  barcode: z.string(),
  location_id: z.string().uuid().nullable(),
  biobank_storage_id: z.string().uuid().nullable(),
  stand_type_id: z.string().uuid().nullable(),
  capacity: z.number(),
  current_count: z.number(),
  stand_status: standStatusSchema,
  rows: z.number().nullable(),
  columns: z.number().nullable(),
  notes: z.string().nullable(),
  rack: z.string().nullable(),
  shelf: z.string().nullable(),
  cell: z.string().nullable(),
  deleted_at: z.coerce.string().nullable(),
  created_at: z.coerce.string(),
  updated_at: z.coerce.string(),
});

const standListItemSchema = standSchema.extend({
  location_name: z.string().nullable(),
  biobank_storage_name: z.string().nullable(),
  stand_type_name: z.string().nullable(),
  purpose: z.string().nullable(),
  occupied: z.number(),
  reserved_count: z.number(),
  occupancy_pct: z.number(),
});

const standContentSampleSchema = z.object({
  id: z.string().uuid(),
  aliquot_number: z.string().nullable(),
  lvl: z.string().nullable(),
  patient_number: z.string().nullable(),
  rack_position: z.string().nullable(),
  biomaterial_type_id: z.string().uuid().nullable(),
  biomaterial_type_name: z.string().nullable(),
  project_name: z.string().nullable(),
  is_reserved: z.boolean(),
  usage_status: usageStatusEnum,
});

const standContentSchema = z.object({
  rows: z.number().nullable(),
  columns: z.number().nullable(),
  capacity: z.number(),
  occupied: z.number(),
  reserved: z.number(),
  samples: z.array(standContentSampleSchema),
});

const standContentQuerySchema = z.object({
  include_reserved: z
    .string()
    .optional()
    .transform((v) => v === "true"),
});

const standSearchQuerySchema = z.object({
  code: z.string().min(1).max(255),
});

const standSearchMatchSchema = z.object({
  match_type: z.enum(["lvl", "aliquot_number", "patient_number"]),
  stand: standListItemSchema,
  sample: z.object({
    id: z.string().uuid(),
    aliquot_number: z.string().nullable(),
    lvl: z.string().nullable(),
    patient_number: z.string().nullable(),
    rack_position: z.string().nullable(),
  }),
});

const createSchema = z.object({
  barcode: z.string().min(1),
  location_id: uuidSchema.optional(),
  biobank_storage_id: uuidSchema.optional(),
  stand_type_id: uuidSchema,
  capacity: z.number().int().positive(),
  current_count: z.number().int().min(0).optional(),
  rows: z.number().int().positive().optional(),
  columns: z.number().int().positive().optional(),
  notes: z.string().optional(),
});

const updateSchema = createSchema.partial().extend({
  location_id: uuidSchema.nullable().optional(),
  biobank_storage_id: uuidSchema.nullable().optional(),
});

const standRequisitesSchema = z.object({
  rack: z.string().nullable(),
  shelf: z.string().nullable(),
  cell: z.string().nullable(),
  location_id: z.string().uuid().nullable(),
  biobank_storage_id: z.string().uuid().nullable(),
});

const updateStandRequisitesBodySchema = z.object({
  rack: z.string().nullable().optional(),
  shelf: z.string().nullable().optional(),
  cell: z.string().nullable().optional(),
  location_id: uuidSchema.nullable().optional(),
  biobank_storage_id: uuidSchema.nullable().optional(),
});

const paramsSchema = z.object({ id: uuidSchema });

const listQuerySchema = z.object({
  barcode: z.string().optional(),
  location_id: uuidSchema.optional(),
  biobank_storage_id: uuidSchema.optional(),
  stand_status: standStatusSchema.optional(),
  include_deleted: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  unassigned: z
    .string()
    .optional()
    .transform((v) => v === "true"),
});

export const standsRoute: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", fastify.authenticate);
  const db = fastify.db;

  fastify.get(
    "/stands",
    {
      schema: {
        tags: ["stands"],
        querystring: listQuerySchema,
        response: { 200: z.array(standListItemSchema) },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const q = request.query as z.infer<typeof listQuerySchema>;
      const conditions: SQL[] = [];
      if (!q.include_deleted) conditions.push(isNull(Stand.deleted_at));
      if (q.barcode) conditions.push(ilike(Stand.barcode, `%${q.barcode}%`));
      if (q.unassigned) conditions.push(isNull(Stand.location_id));
      else if (q.location_id)
        conditions.push(eq(Stand.location_id, q.location_id));
      if (q.biobank_storage_id)
        conditions.push(eq(Stand.biobank_storage_id, q.biobank_storage_id));
      if (q.stand_status)
        conditions.push(eq(Stand.stand_status, q.stand_status));
      const where = conditions.length > 0 ? and(...conditions) : undefined;
      return getStandsWithOccupancy({ db, logger: request.log }, where);
    },
  );

  fastify.get(
    "/stands/:id",
    {
      schema: {
        tags: ["stands"],
        params: paramsSchema,
        response: { 200: standSchema, 404: z.object({ error: z.string() }) },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const rows = await db
        .select()
        .from(Stand)
        .where(and(eq(Stand.id, id), isNull(Stand.deleted_at)))
        .limit(1);
      if (!rows.length)
        return reply.code(404).send({ error: "Stand not found or deleted" });
      return rows[0];
    },
  );

  fastify.get(
    "/stands/:id/samples",
    {
      schema: {
        tags: ["stands"],
        params: paramsSchema,
        response: {
          200: z.object({ count: z.number() }),
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const exists = await db
        .select({ id: Stand.id })
        .from(Stand)
        .where(eq(Stand.id, id))
        .limit(1);
      if (!exists.length)
        return reply.code(404).send({ error: "Stand not found" });
      const r = await db
        .select({ count: sql<number>`count(*)` })
        .from(Sample)
        .where(eq(Sample.stand_id, id));
      return { count: Number(r[0]?.count ?? 0) };
    },
  );

  fastify.get(
    "/stands/:id/content",
    {
      schema: {
        tags: ["stands"],
        params: paramsSchema,
        querystring: standContentQuerySchema,
        response: {
          200: standContentSchema,
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const { include_reserved } = request.query as z.infer<
        typeof standContentQuerySchema
      >;

      const standRows = await db
        .select({
          rows: Stand.rows,
          columns: Stand.columns,
          capacity: Stand.capacity,
        })
        .from(Stand)
        .where(and(eq(Stand.id, id), isNull(Stand.deleted_at)))
        .limit(1);
      if (!standRows.length)
        return reply.code(404).send({ error: "Stand not found or deleted" });

      const activeStandSamples = and(
        eq(Sample.stand_id, id),
        isNull(Sample.deleted_at),
      );

      const [summary] = await db
        .select({
          occupied: sql<number>`count(*)::int`,
          reserved: sql<number>`count(*) filter (where ${Sample.is_reserved} = true)::int`,
        })
        .from(Sample)
        .where(activeStandSamples);

      const sampleConditions = include_reserved
        ? activeStandSamples
        : and(activeStandSamples, eq(Sample.is_reserved, false));

      const samples = await db
        .select({
          id: Sample.id,
          aliquot_number: Sample.aliquot_number,
          lvl: Sample.lvl,
          patient_number: Sample.patient_number,
          rack_position: Sample.rack_position,
          biomaterial_type_id: Sample.biomaterial_type_id,
          biomaterial_type_name: BiomaterialType.name,
          project_name: Project.campaign,
          is_reserved: Sample.is_reserved,
          usage_status: usageStatusSql,
        })
        .from(Sample)
        .leftJoin(
          BiomaterialType,
          eq(Sample.biomaterial_type_id, BiomaterialType.id),
        )
        .leftJoin(Project, eq(Sample.project_id, Project.id))
        .where(sampleConditions);

      return {
        rows: standRows[0].rows,
        columns: standRows[0].columns,
        capacity: standRows[0].capacity,
        occupied: Number(summary?.occupied ?? 0),
        reserved: Number(summary?.reserved ?? 0),
        samples,
      };
    },
  );

  fastify.get(
    "/stands/:id/requisites",
    {
      schema: {
        tags: ["stands"],
        params: paramsSchema,
        response: {
          200: standRequisitesSchema,
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const exists = await db
        .select({ id: Stand.id })
        .from(Stand)
        .where(and(eq(Stand.id, id), isNull(Stand.deleted_at)))
        .limit(1);
      if (!exists.length)
        return reply.code(404).send({ error: "Stand not found or deleted" });
      return getStandRequisites({ db, logger: request.log }, id);
    },
  );

  fastify.patch(
    "/stands/:id/requisites",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["stands"],
        params: paramsSchema,
        body: updateStandRequisitesBodySchema,
        response: {
          200: standRequisitesSchema.extend({ samples_updated: z.number() }),
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const body = request.body as z.infer<
        typeof updateStandRequisitesBodySchema
      >;
      const exists = await db
        .select({ id: Stand.id })
        .from(Stand)
        .where(and(eq(Stand.id, id), isNull(Stand.deleted_at)))
        .limit(1);
      if (!exists.length)
        return reply.code(404).send({ error: "Stand not found or deleted" });

      try {
        return await saveStandRequisites(
          { db, logger: request.log },
          {
            stand_id: id,
            rack: body.rack ?? null,
            shelf: body.shelf ?? null,
            cell: body.cell ?? null,
            location_id: body.location_id ?? null,
            biobank_storage_id: body.biobank_storage_id ?? null,
            username: request.user.username,
            role: request.user.role,
          },
        );
      } catch (err) {
        if (err instanceof StandNotFoundError) {
          return reply.code(404).send({ error: "Stand not found or deleted" });
        }
        throw err;
      }
    },
  );

  fastify.get(
    "/stands/search",
    {
      schema: {
        tags: ["stands"],
        querystring: standSearchQuerySchema,
        response: { 200: z.array(standSearchMatchSchema) },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const { code } = request.query as z.infer<typeof standSearchQuerySchema>;

      const searchSelect = {
        id: Sample.id,
        aliquot_number: Sample.aliquot_number,
        lvl: Sample.lvl,
        patient_number: Sample.patient_number,
        rack_position: Sample.rack_position,
        stand_id: Sample.stand_id,
      };
      const inStand = isNotNull(Sample.stand_id);
      const notDeleted = isNull(Sample.deleted_at);

      const [lvlRows, aliquotRows, patientRows] = await Promise.all([
        db
          .select(searchSelect)
          .from(Sample)
          .where(and(eq(Sample.lvl, code), notDeleted, inStand)),
        db
          .select(searchSelect)
          .from(Sample)
          .where(and(eq(Sample.aliquot_number, code), notDeleted, inStand)),
        db
          .select(searchSelect)
          .from(Sample)
          .where(and(eq(Sample.patient_number, code), notDeleted, inStand)),
      ]);

      const toMatches = (
        rows: (typeof lvlRows)[number][],
      ): StandSearchSampleMatch[] =>
        rows
          .filter(
            (r): r is typeof r & { stand_id: string } => r.stand_id !== null,
          )
          .map((r) => ({ ...r, stand_id: r.stand_id }));

      const { matches, matchType } = pickStandSearchMatches(
        toMatches(lvlRows),
        toMatches(aliquotRows),
        toMatches(patientRows),
      );
      if (!matchType) return [];

      const standIds = [...new Set(matches.map((m) => m.stand_id))];
      const stands = await getStandsWithOccupancy(
        { db, logger: request.log },
        and(inArray(Stand.id, standIds), isNull(Stand.deleted_at)),
      );
      const standById = new Map(stands.map((s) => [s.id, s]));

      const results = matches
        .map((m) => {
          const stand = standById.get(m.stand_id);
          if (!stand) return null;
          return {
            match_type: matchType,
            stand,
            sample: {
              id: m.id,
              aliquot_number: m.aliquot_number,
              lvl: m.lvl,
              patient_number: m.patient_number,
              rack_position: m.rack_position,
            },
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);

      return results;
    },
  );

  fastify.post(
    "/stands",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["stands"],
        body: createSchema,
        response: { 201: standSchema },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const body = request.body as z.infer<typeof createSchema>;
      const [row] = await db.insert(Stand).values(body).returning();
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "stand",
          entity_id: row.id,
          action: "dictionary_created",
          username: request.user.username,
          role: request.user.role,
          details: { barcode: row.barcode },
        },
      );
      reply.code(201).send(row);
    },
  );

  fastify.patch(
    "/stands/:id",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["stands"],
        params: paramsSchema,
        body: updateSchema,
        response: { 200: standSchema, 404: z.object({ error: z.string() }) },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const body = request.body as z.infer<typeof updateSchema>;
      const [row] = await db
        .update(Stand)
        .set({ ...body, updated_at: new Date() })
        .where(and(eq(Stand.id, id), isNull(Stand.deleted_at)))
        .returning();
      if (!row)
        return reply.code(404).send({ error: "Stand not found or deleted" });
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "stand",
          entity_id: row.id,
          action: "dictionary_updated",
          username: request.user.username,
          role: request.user.role,
        },
      );
      return row;
    },
  );

  fastify.delete(
    "/stands/:id",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["stands"],
        params: paramsSchema,
        response: {
          204: z.null(),
          404: z.object({ error: z.string() }),
          409: z.object({
            error: z.string(),
            message: z.string(),
            details: z.object({ count: z.number() }),
          }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const existing = await db
        .select({ barcode: Stand.barcode })
        .from(Stand)
        .where(and(eq(Stand.id, id), isNull(Stand.deleted_at)))
        .limit(1);
      if (!existing.length)
        return reply.code(404).send({ error: "Stand not found or deleted" });

      const realCount = await db
        .select({ c: sql<number>`count(*)::int` })
        .from(Sample)
        .where(
          and(
            eq(Sample.stand_id, id),
            eq(Sample.is_reserved, false),
            isNull(Sample.deleted_at),
          ),
        );

      if (realCount[0].c > 0) {
        return reply.code(409).send({
          error: "stand_not_empty",
          message: `В штативе ${realCount[0].c} аликвот, переместите их перед удалением`,
          details: { count: realCount[0].c },
        });
      }

      const row = await deleteStand(
        { db, logger: request.log },
        {
          stand_id: id,
          username: request.user.username,
          role: request.user.role,
        },
      );

      if (!row)
        return reply.code(404).send({ error: "Stand not found or deleted" });
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "stand",
          entity_id: row.id,
          action: "dictionary_deleted",
          username: request.user.username,
          role: request.user.role,
          details: { barcode: row.barcode },
        },
      );
      return reply.code(204).send();
    },
  );

  fastify.post(
    "/stands/:id/seal",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["stands"],
        params: paramsSchema,
        response: {
          200: standSchema,
          404: z.object({ error: z.string() }),
          409: z.object({ error: z.string(), message: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const current = await db
        .select({ stand_status: Stand.stand_status })
        .from(Stand)
        .where(and(eq(Stand.id, id), isNull(Stand.deleted_at)))
        .limit(1);
      if (!current.length)
        return reply.code(404).send({ error: "Stand not found or deleted" });
      if (current[0].stand_status === "sealed") {
        return reply.code(409).send({
          error: "Conflict",
          message: "Stand already sealed",
        });
      }
      const [row] = await db
        .update(Stand)
        .set({ stand_status: "sealed", updated_at: new Date() })
        .where(and(eq(Stand.id, id), isNull(Stand.deleted_at)))
        .returning();
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "stand",
          entity_id: row.id,
          action: "stand_sealed",
          username: request.user.username,
          role: request.user.role,
          details: { barcode: row.barcode },
        },
      );
      return row;
    },
  );

  fastify.delete(
    "/stands/:id/reserved",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["stands"],
        params: paramsSchema,
        response: {
          200: z.object({ deleted: z.number() }),
          404: z.object({ error: z.string() }),
          403: z.object({ error: z.string(), message: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const exists = await db
        .select({ id: Stand.id })
        .from(Stand)
        .where(and(eq(Stand.id, id), isNull(Stand.deleted_at)))
        .limit(1);
      if (!exists.length)
        return reply.code(404).send({ error: "Stand not found or deleted" });
      const { deletedIds } = await deleteReservedByStand(
        { db, logger: request.log },
        {
          stand_id: id,
          username: request.user.username,
          role: request.user.role,
        },
      );
      return { deleted: deletedIds.length };
    },
  );

  fastify.post(
    "/stands/:id/unseal",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["stands"],
        params: paramsSchema,
        response: {
          200: standSchema,
          404: z.object({ error: z.string() }),
          409: z.object({ error: z.string(), message: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const current = await db
        .select({
          stand_status: Stand.stand_status,
          capacity: Stand.capacity,
          current_count: Stand.current_count,
        })
        .from(Stand)
        .where(and(eq(Stand.id, id), isNull(Stand.deleted_at)))
        .limit(1);
      if (!current.length)
        return reply.code(404).send({ error: "Stand not found or deleted" });
      if (current[0].stand_status !== "sealed") {
        return reply.code(409).send({
          error: "Conflict",
          message: "Stand is not sealed",
        });
      }
      const newStatus =
        current[0].current_count >= current[0].capacity ? "full" : "filling";
      const [row] = await db
        .update(Stand)
        .set({ stand_status: newStatus, updated_at: new Date() })
        .where(and(eq(Stand.id, id), isNull(Stand.deleted_at)))
        .returning();
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "stand",
          entity_id: row.id,
          action: "stand_unsealed",
          username: request.user.username,
          role: request.user.role,
          details: { barcode: row.barcode, new_status: newStatus },
        },
      );
      return row;
    },
  );
};
