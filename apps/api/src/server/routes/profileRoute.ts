import { desc, eq, sql } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { ActionLog } from "../../db/schemas/ActionLog.js";

const paginationSchema = z.object({
  limit: z.coerce.number().min(1).max(100).default(20),
  offset: z.coerce.number().min(0).default(0),
});

const actionLogSchema = z.object({
  id: z.string(),
  username: z.string(),
  role: z.string(),
  action: z.string(),
  entity_type: z.string(),
  entity_id: z.string().nullable(),
  details: z.unknown().nullable(),
  created_at: z.string(),
});

export const profileRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    "/profile/actions",
    {
      schema: {
        tags: ["profile"],
        querystring: paginationSchema,
        response: {
          200: z.object({
            data: z.array(actionLogSchema),
            total: z.number(),
            limit: z.number(),
            offset: z.number(),
          }),
          401: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const { limit, offset } = request.query as z.infer<
        typeof paginationSchema
      >;
      const db = fastify.db;
      const username = request.user.username;
      const [logs, countResult] = await Promise.all([
        db
          .select()
          .from(ActionLog)
          .where(eq(ActionLog.username, username))
          .orderBy(desc(ActionLog.created_at))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: sql<number>`count(*)` })
          .from(ActionLog)
          .where(eq(ActionLog.username, username)),
      ]);
      const total = Number(countResult[0]?.count ?? 0);
      return {
        data: logs.map((log) => ({
          ...log,
          entity_id: log.entity_id ?? null,
          details: log.details ?? null,
          created_at: log.created_at.toISOString(),
        })),
        total,
        limit,
        offset,
      };
    },
  );
};
