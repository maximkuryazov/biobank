import { and, desc, eq, isNull } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { logAction } from "../../db/actions/logAction.js";
import { StandType } from "../../db/schemas/StandType.js";
import { uuidSchema } from "../../shared/schemas/common.js";
import { requireRole } from "../plugins/requireRole.js";

const responseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  manufacturer: z.string().nullable(),
  rows: z.number(),
  columns: z.number(),
  notes: z.string().nullable(),
  deleted_at: z.coerce.string().nullable(),
  created_at: z.coerce.string(),
  updated_at: z.coerce.string(),
});

const createSchema = z.object({
  name: z.string().min(1),
  manufacturer: z.string().optional(),
  rows: z.number().int().positive(),
  columns: z.number().int().positive(),
  notes: z.string().optional(),
});

const updateSchema = createSchema
  .extend({
    manufacturer: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
  })
  .partial();

const paramsSchema = z.object({ id: uuidSchema });

const listQuerySchema = z.object({
  include_deleted: z
    .string()
    .optional()
    .transform((v) => v === "true"),
});

export const standTypesRoute: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", fastify.authenticate);
  const db = fastify.db;

  fastify.get(
    "/stand-types",
    {
      schema: {
        tags: ["stand-types"],
        querystring: listQuerySchema,
        response: { 200: z.array(responseSchema) },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const q = request.query as z.infer<typeof listQuerySchema>;
      return db
        .select()
        .from(StandType)
        .where(q.include_deleted ? undefined : isNull(StandType.deleted_at))
        .orderBy(desc(StandType.created_at));
    },
  );

  fastify.get(
    "/stand-types/:id",
    {
      schema: {
        tags: ["stand-types"],
        params: paramsSchema,
        response: {
          200: responseSchema,
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const rows = await db
        .select()
        .from(StandType)
        .where(and(eq(StandType.id, id), isNull(StandType.deleted_at)))
        .limit(1);
      if (!rows.length)
        return reply
          .code(404)
          .send({ error: "Stand type not found or deleted" });
      return rows[0];
    },
  );

  fastify.post(
    "/stand-types",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["stand-types"],
        body: createSchema,
        response: { 201: responseSchema },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const body = request.body as z.infer<typeof createSchema>;
      const [row] = await db.insert(StandType).values(body).returning();
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "stand_type",
          entity_id: row.id,
          action: "dictionary_created",
          username: request.user.username,
          role: request.user.role,
          details: { name: row.name },
        },
      );
      reply.code(201).send(row);
    },
  );

  fastify.patch(
    "/stand-types/:id",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["stand-types"],
        params: paramsSchema,
        body: updateSchema,
        response: {
          200: responseSchema,
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const body = request.body as z.infer<typeof updateSchema>;
      const [row] = await db
        .update(StandType)
        .set({ ...body, updated_at: new Date() })
        .where(and(eq(StandType.id, id), isNull(StandType.deleted_at)))
        .returning();
      if (!row)
        return reply
          .code(404)
          .send({ error: "Stand type not found or deleted" });
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "stand_type",
          entity_id: row.id,
          action: "dictionary_updated",
          username: request.user.username,
          role: request.user.role,
          details: { name: row.name },
        },
      );
      return row;
    },
  );

  fastify.delete(
    "/stand-types/:id",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["stand-types"],
        params: paramsSchema,
        response: {
          204: z.null(),
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const [row] = await db
        .update(StandType)
        .set({ deleted_at: new Date() })
        .where(and(eq(StandType.id, id), isNull(StandType.deleted_at)))
        .returning();
      if (!row)
        return reply
          .code(404)
          .send({ error: "Stand type not found or already deleted" });
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "stand_type",
          entity_id: row.id,
          action: "dictionary_deleted",
          username: request.user.username,
          role: request.user.role,
          details: { name: row.name },
        },
      );
      return reply.code(204).send();
    },
  );
};
