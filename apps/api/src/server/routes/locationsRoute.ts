import { and, desc, eq, isNull } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { logAction } from "../../db/actions/logAction.js";
import { Location } from "../../db/schemas/Location.js";
import { uuidSchema } from "../../shared/schemas/common.js";
import { requireRole } from "../plugins/requireRole.js";

const locationSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  deleted_at: z.coerce.string().nullable(),
  created_at: z.coerce.string(),
  updated_at: z.coerce.string(),
});

const createSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
});

const updateSchema = createSchema
  .extend({ description: z.string().nullable().optional() })
  .partial();

const paramsSchema = z.object({ id: uuidSchema });

const listQuerySchema = z.object({
  include_deleted: z
    .string()
    .optional()
    .transform((v) => v === "true"),
});

export const locationsRoute: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", fastify.authenticate);
  const db = fastify.db;

  fastify.get(
    "/locations",
    {
      schema: {
        tags: ["locations"],
        description: "List active locations",
        querystring: listQuerySchema,
        response: { 200: z.array(locationSchema) },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const q = request.query as z.infer<typeof listQuerySchema>;
      return db
        .select()
        .from(Location)
        .where(q.include_deleted ? undefined : isNull(Location.deleted_at))
        .orderBy(desc(Location.created_at));
    },
  );

  fastify.get(
    "/locations/:id",
    {
      schema: {
        tags: ["locations"],
        params: paramsSchema,
        response: {
          200: locationSchema,
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const rows = await db
        .select()
        .from(Location)
        .where(and(eq(Location.id, id), isNull(Location.deleted_at)))
        .limit(1);
      if (!rows.length) {
        return reply.code(404).send({ error: "Location not found or deleted" });
      }
      return rows[0];
    },
  );

  fastify.post(
    "/locations",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["locations"],
        body: createSchema,
        response: {
          201: locationSchema,
          403: z.object({ error: z.string(), message: z.string() }),
          409: z.object({
            error: z.string(),
            message: z.string(),
            field: z.string(),
          }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const body = request.body as z.infer<typeof createSchema>;
      const [row] = await db.insert(Location).values(body).returning();
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "location",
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
    "/locations/:id",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["locations"],
        params: paramsSchema,
        body: updateSchema,
        response: {
          200: locationSchema,
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const body = request.body as z.infer<typeof updateSchema>;
      const [row] = await db
        .update(Location)
        .set({ ...body, updated_at: new Date() })
        .where(and(eq(Location.id, id), isNull(Location.deleted_at)))
        .returning();
      if (!row) {
        return reply.code(404).send({ error: "Location not found or deleted" });
      }
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "location",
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
    "/locations/:id",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["locations"],
        params: paramsSchema,
        response: { 204: z.null(), 404: z.object({ error: z.string() }) },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const [row] = await db
        .update(Location)
        .set({ deleted_at: new Date() })
        .where(and(eq(Location.id, id), isNull(Location.deleted_at)))
        .returning();
      if (!row) {
        return reply
          .code(404)
          .send({ error: "Location not found or already deleted" });
      }
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "location",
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
