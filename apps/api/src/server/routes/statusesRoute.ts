import { and, desc, eq, isNull } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { logAction } from "../../db/actions/logAction.js";
import { Status } from "../../db/schemas/Status.js";
import { uuidSchema } from "../../shared/schemas/common.js";
import { requireRole } from "../plugins/requireRole.js";

const statusSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  is_terminal: z.boolean(),
  deleted_at: z.coerce.string().nullable(),
  created_at: z.coerce.string(),
  updated_at: z.coerce.string(),
});

const createSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  is_terminal: z.boolean().optional(),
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

export const statusesRoute: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", fastify.authenticate);
  const db = fastify.db;

  fastify.get(
    "/statuses",
    {
      schema: {
        tags: ["statuses"],
        querystring: listQuerySchema,
        response: { 200: z.array(statusSchema) },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const q = request.query as z.infer<typeof listQuerySchema>;
      return db
        .select()
        .from(Status)
        .where(q.include_deleted ? undefined : isNull(Status.deleted_at))
        .orderBy(desc(Status.created_at));
    },
  );

  fastify.get(
    "/statuses/:id",
    {
      schema: {
        tags: ["statuses"],
        params: paramsSchema,
        response: {
          200: statusSchema,
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const rows = await db
        .select()
        .from(Status)
        .where(and(eq(Status.id, id), isNull(Status.deleted_at)))
        .limit(1);
      if (!rows.length)
        return reply.code(404).send({ error: "Status not found or deleted" });
      return rows[0];
    },
  );

  fastify.post(
    "/statuses",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["statuses"],
        body: createSchema,
        response: { 201: statusSchema },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const body = request.body as z.infer<typeof createSchema>;
      const [row] = await db.insert(Status).values(body).returning();
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "status",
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
    "/statuses/:id",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["statuses"],
        params: paramsSchema,
        body: updateSchema,
        response: {
          200: statusSchema,
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const body = request.body as z.infer<typeof updateSchema>;
      const [row] = await db
        .update(Status)
        .set({ ...body, updated_at: new Date() })
        .where(and(eq(Status.id, id), isNull(Status.deleted_at)))
        .returning();
      if (!row)
        return reply.code(404).send({ error: "Status not found or deleted" });
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "status",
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
    "/statuses/:id",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["statuses"],
        params: paramsSchema,
        response: { 204: z.null(), 404: z.object({ error: z.string() }) },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const [row] = await db
        .update(Status)
        .set({ deleted_at: new Date() })
        .where(and(eq(Status.id, id), isNull(Status.deleted_at)))
        .returning();
      if (!row)
        return reply
          .code(404)
          .send({ error: "Status not found or already deleted" });
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "status",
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
