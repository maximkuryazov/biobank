import { and, desc, eq, isNull } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { logAction } from "../../db/actions/logAction.js";
import { BiomaterialType } from "../../db/schemas/BiomaterialType.js";
import { uuidSchema } from "../../shared/schemas/common.js";
import { requireRole } from "../plugins/requireRole.js";

const responseSchema = z.object({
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

type RouteOptions = { basePath: string; deprecated: boolean; tag: string };

function buildRoute(opts: RouteOptions): FastifyPluginAsync {
  return async (fastify) => {
    fastify.addHook("onRequest", fastify.authenticate);
    const db = fastify.db;
    const { basePath, deprecated, tag } = opts;

    fastify.get(
      basePath,
      {
        schema: {
          tags: [tag],
          deprecated,
          querystring: listQuerySchema,
          response: { 200: z.array(responseSchema) },
          security: [{ bearerAuth: [] }],
        },
      },
      async (request) => {
        const q = request.query as z.infer<typeof listQuerySchema>;
        return db
          .select()
          .from(BiomaterialType)
          .where(
            q.include_deleted ? undefined : isNull(BiomaterialType.deleted_at),
          )
          .orderBy(desc(BiomaterialType.created_at));
      },
    );

    fastify.get(
      `${basePath}/:id`,
      {
        schema: {
          tags: [tag],
          deprecated,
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
          .from(BiomaterialType)
          .where(
            and(eq(BiomaterialType.id, id), isNull(BiomaterialType.deleted_at)),
          )
          .limit(1);
        if (!rows.length)
          return reply
            .code(404)
            .send({ error: "Biomaterial type not found or deleted" });
        return rows[0];
      },
    );

    fastify.post(
      basePath,
      {
        preHandler: [requireRole("admin")],
        schema: {
          tags: [tag],
          deprecated,
          body: createSchema,
          response: { 201: responseSchema },
          security: [{ bearerAuth: [] }],
        },
      },
      async (request, reply) => {
        const body = request.body as z.infer<typeof createSchema>;
        const [row] = await db.insert(BiomaterialType).values(body).returning();
        await logAction(
          { db, logger: request.log },
          {
            entity_type: "biomaterial_type",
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
      `${basePath}/:id`,
      {
        preHandler: [requireRole("admin")],
        schema: {
          tags: [tag],
          deprecated,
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
          .update(BiomaterialType)
          .set({ ...body, updated_at: new Date() })
          .where(
            and(eq(BiomaterialType.id, id), isNull(BiomaterialType.deleted_at)),
          )
          .returning();
        if (!row)
          return reply
            .code(404)
            .send({ error: "Biomaterial type not found or deleted" });
        await logAction(
          { db, logger: request.log },
          {
            entity_type: "biomaterial_type",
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
      `${basePath}/:id`,
      {
        preHandler: [requireRole("admin")],
        schema: {
          tags: [tag],
          deprecated,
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
          .update(BiomaterialType)
          .set({ deleted_at: new Date() })
          .where(
            and(eq(BiomaterialType.id, id), isNull(BiomaterialType.deleted_at)),
          )
          .returning();
        if (!row)
          return reply
            .code(404)
            .send({ error: "Biomaterial type not found or already deleted" });
        await logAction(
          { db, logger: request.log },
          {
            entity_type: "biomaterial_type",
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
}

export const biomaterialTypesRoute: FastifyPluginAsync = buildRoute({
  basePath: "/biomaterial-types",
  deprecated: false,
  tag: "biomaterial-types",
});
