import { and, desc, eq, isNull } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { logAction } from "../../db/actions/logAction.js";
import { BiobankStorage } from "../../db/schemas/BiobankStorage.js";
import { Location } from "../../db/schemas/Location.js";
import { uuidSchema } from "../../shared/schemas/common.js";
import { requireRole } from "../plugins/requireRole.js";

const responseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  location_id: z.string().uuid().nullable(),
  location_name: z.string().nullable(),
  temperature: z.number().nullable(),
  deleted_at: z.coerce.string().nullable(),
  created_at: z.coerce.string(),
  updated_at: z.coerce.string(),
});

const createSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  location_id: uuidSchema.optional(),
  temperature: z.number().int().optional(),
});

const updateSchema = createSchema
  .extend({
    description: z.string().nullable().optional(),
    location_id: uuidSchema.nullable().optional(),
    temperature: z.number().int().nullable().optional(),
  })
  .partial();

const paramsSchema = z.object({ id: uuidSchema });

const listQuerySchema = z.object({
  include_deleted: z
    .string()
    .optional()
    .transform((v) => v === "true"),
});

const selectShape = {
  id: BiobankStorage.id,
  name: BiobankStorage.name,
  description: BiobankStorage.description,
  location_id: BiobankStorage.location_id,
  location_name: Location.name,
  temperature: BiobankStorage.temperature,
  deleted_at: BiobankStorage.deleted_at,
  created_at: BiobankStorage.created_at,
  updated_at: BiobankStorage.updated_at,
};

export const biobankStoragesRoute: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", fastify.authenticate);
  const db = fastify.db;

  fastify.get(
    "/biobank-storages",
    {
      schema: {
        tags: ["biobank-storages"],
        querystring: listQuerySchema,
        response: { 200: z.array(responseSchema) },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const q = request.query as z.infer<typeof listQuerySchema>;
      return db
        .select(selectShape)
        .from(BiobankStorage)
        .leftJoin(Location, eq(BiobankStorage.location_id, Location.id))
        .where(
          q.include_deleted ? undefined : isNull(BiobankStorage.deleted_at),
        )
        .orderBy(desc(BiobankStorage.created_at));
    },
  );

  fastify.get(
    "/biobank-storages/:id",
    {
      schema: {
        tags: ["biobank-storages"],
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
        .select(selectShape)
        .from(BiobankStorage)
        .leftJoin(Location, eq(BiobankStorage.location_id, Location.id))
        .where(
          and(eq(BiobankStorage.id, id), isNull(BiobankStorage.deleted_at)),
        )
        .limit(1);
      if (!rows.length)
        return reply
          .code(404)
          .send({ error: "Biobank storage not found or deleted" });
      return rows[0];
    },
  );

  fastify.post(
    "/biobank-storages",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["biobank-storages"],
        body: createSchema,
        response: { 201: responseSchema },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const body = request.body as z.infer<typeof createSchema>;
      const [inserted] = await db
        .insert(BiobankStorage)
        .values(body)
        .returning();
      const [row] = await db
        .select(selectShape)
        .from(BiobankStorage)
        .leftJoin(Location, eq(BiobankStorage.location_id, Location.id))
        .where(eq(BiobankStorage.id, inserted.id))
        .limit(1);
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "biobank_storage",
          entity_id: inserted.id,
          action: "dictionary_created",
          username: request.user.username,
          role: request.user.role,
          details: { name: inserted.name },
        },
      );
      reply.code(201).send(row);
    },
  );

  fastify.patch(
    "/biobank-storages/:id",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["biobank-storages"],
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
      const [updated] = await db
        .update(BiobankStorage)
        .set({ ...body, updated_at: new Date() })
        .where(
          and(eq(BiobankStorage.id, id), isNull(BiobankStorage.deleted_at)),
        )
        .returning();
      if (!updated)
        return reply
          .code(404)
          .send({ error: "Biobank storage not found or deleted" });
      const [row] = await db
        .select(selectShape)
        .from(BiobankStorage)
        .leftJoin(Location, eq(BiobankStorage.location_id, Location.id))
        .where(eq(BiobankStorage.id, id))
        .limit(1);
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "biobank_storage",
          entity_id: updated.id,
          action: "dictionary_updated",
          username: request.user.username,
          role: request.user.role,
        },
      );
      return row;
    },
  );

  fastify.delete(
    "/biobank-storages/:id",
    {
      preHandler: [requireRole("admin")],
      schema: {
        tags: ["biobank-storages"],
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
        .update(BiobankStorage)
        .set({ deleted_at: new Date() })
        .where(
          and(eq(BiobankStorage.id, id), isNull(BiobankStorage.deleted_at)),
        )
        .returning();
      if (!row)
        return reply
          .code(404)
          .send({ error: "Biobank storage not found or already deleted" });
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "biobank_storage",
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
