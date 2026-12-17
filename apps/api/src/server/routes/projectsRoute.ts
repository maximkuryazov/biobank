import { and, desc, eq, sql } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { logAction } from "../../db/actions/logAction.js";
import { Project } from "../../db/schemas/Project.js";
import { Sample } from "../../db/schemas/Sample.js";
import { uuidSchema } from "../../shared/schemas/common.js";
import { requireRole } from "../plugins/requireRole.js";

const projectSchema = z.object({
  id: z.string().uuid(),
  campaign: z.string(),
  description: z.string().nullable(),
  author: z.string().nullable(),
  is_archived: z.boolean(),
  created_at: z.coerce.string(),
  updated_at: z.coerce.string(),
});

const createSchema = z.object({
  campaign: z.string().min(1),
  description: z.string().optional(),
  author: z.string().optional(),
});

const updateSchema = createSchema
  .extend({
    description: z.string().nullable().optional(),
    author: z.string().nullable().optional(),
  })
  .partial();

const paramsSchema = z.object({ id: uuidSchema });

const listQuerySchema = z.object({
  include_archived: z
    .string()
    .optional()
    .transform((v) => v === "true"),
});

export const projectsRoute: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", fastify.authenticate);
  const db = fastify.db;

  fastify.get(
    "/projects",
    {
      schema: {
        tags: ["projects"],
        querystring: listQuerySchema,
        response: { 200: z.array(projectSchema) },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const { include_archived } = request.query as z.infer<
        typeof listQuerySchema
      >;
      const query = db.select().from(Project);
      const filtered = include_archived
        ? query
        : query.where(eq(Project.is_archived, false));
      return filtered.orderBy(desc(Project.created_at));
    },
  );

  fastify.get(
    "/projects/:id",
    {
      schema: {
        tags: ["projects"],
        params: paramsSchema,
        response: {
          200: projectSchema,
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const rows = await db
        .select()
        .from(Project)
        .where(eq(Project.id, id))
        .limit(1);
      if (!rows.length)
        return reply.code(404).send({ error: "Project not found" });
      return rows[0];
    },
  );

  fastify.get(
    "/projects/:id/samples",
    {
      schema: {
        tags: ["projects"],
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
        .select({ id: Project.id })
        .from(Project)
        .where(eq(Project.id, id))
        .limit(1);
      if (!exists.length)
        return reply.code(404).send({ error: "Project not found" });
      const r = await db
        .select({ count: sql<number>`count(*)` })
        .from(Sample)
        .where(eq(Sample.project_id, id));
      return { count: Number(r[0]?.count ?? 0) };
    },
  );

  fastify.post(
    "/projects",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["projects"],
        body: createSchema,
        response: { 201: projectSchema },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const body = request.body as z.infer<typeof createSchema>;
      const [row] = await db.insert(Project).values(body).returning();
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "project",
          entity_id: row.id,
          action: "project_created",
          username: request.user.username,
          role: request.user.role,
          details: { campaign: row.campaign },
        },
      );
      reply.code(201).send(row);
    },
  );

  fastify.patch(
    "/projects/:id",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["projects"],
        params: paramsSchema,
        body: updateSchema,
        response: {
          200: projectSchema,
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const body = request.body as z.infer<typeof updateSchema>;
      const [row] = await db
        .update(Project)
        .set({ ...body, updated_at: new Date() })
        .where(and(eq(Project.id, id), eq(Project.is_archived, false)))
        .returning();
      if (!row)
        return reply.code(404).send({ error: "Project not found or archived" });
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "project",
          entity_id: row.id,
          action: "project_updated",
          username: request.user.username,
          role: request.user.role,
        },
      );
      return row;
    },
  );

  fastify.delete(
    "/projects/:id",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["projects"],
        params: paramsSchema,
        response: { 204: z.null(), 404: z.object({ error: z.string() }) },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const [row] = await db
        .update(Project)
        .set({ is_archived: true, updated_at: new Date() })
        .where(and(eq(Project.id, id), eq(Project.is_archived, false)))
        .returning();
      if (!row)
        return reply
          .code(404)
          .send({ error: "Project not found or already archived" });
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "project",
          entity_id: row.id,
          action: "project_archived",
          username: request.user.username,
          role: request.user.role,
          details: { campaign: row.campaign },
        },
      );
      return reply.code(204).send();
    },
  );
};
