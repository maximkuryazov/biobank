import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { requireRole } from "../plugins/requireRole.js";
import { locksRepository } from "../../db/actions/locksRepository.js";

const actionLogSchema = z.object({
  id: z.string().uuid(),
  action: z.string(),
  entity_type: z.string(),
  entity_id: z.string().uuid(),
  details: z.record(z.unknown()),
  created_at: z.string(),
});

const actionLogQuerySchema = z.object({
  page: z.string().regex(/^\d+$/).optional().default("1"),
  limit: z.string().regex(/^\d+$/).optional().default("10"),
});

const lockSchema = z.object({
  id: z.string().uuid(),
  locked_by: z.string(),
  reason: z.string(),
  sample_id: z.string().uuid().nullable(),
  project_id: z.string().uuid().nullable(),
  patient_number: z.string().nullable(),
  sample_patient_number: z.string().nullable().optional(),
  biomaterial_type_id: z.string().uuid().nullable(),
  created_at: z.string(),
  aliquot_number: z.string().nullable().optional(), 
  project_name: z.string().nullable().optional(),
});

export const createLockSchema = z.object({
  reason: z.string().min(1, "Причина блокировки обязательна к заполнению"),
  biomaterial_type_id: z.string().uuid().nullable().optional(),
  sample_id: z.string().uuid().nullable().optional(),
  sample_ids: z.array(z.string().uuid()).max(5000).optional(),
  patient_number: z.string().nullable().optional(),
  patient_numbers: z.array(z.string()).max(5000).optional(),
  project_id: z.string().nullable().optional(),
  project_campaigns: z.array(z.string()).max(5000).optional(),
}).refine(
  (data) => {
    const hasSample = !!data.sample_id || (!!data.sample_ids && data.sample_ids.length > 0);
    const hasPatient = !!data.patient_number || (!!data.patient_numbers && data.patient_numbers.length > 0);
    const hasProject = !!data.project_id || (!!data.project_campaigns && data.project_campaigns.length > 0);
    return hasSample || hasPatient || hasProject;
  },
  {
    message: "Необходимо указать хотя бы одну цель блокировки: образцы, проект(ы) или номер(а) пациента(ов)",
    path: ["sample_id"],
  }
);

const querySchema = z.object({
  page: z.string().regex(/^\d+$/).optional().default("1"),
  limit: z.string().regex(/^\d+$/).optional().default("10"),
});

const checkBarcodeQuerySchema = z.object({
  aliquot_number: z.string().min(1, "Номер аликвоты не может быть пустым"),
});

interface DeleteLocksBody {
  ids?: string[];
  aliquot_numbers?: string[];
  patient_numbers?: string[];
  project_campaigns?: string[];
  reason: string;
}

interface CustomLockError extends Error {
  code?: string;
  statusCode?: number;
}

export const locksRoute: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", fastify.authenticate);
  const db = fastify.db;

  fastify.get(
    "/locks/logs",
    {
      schema: {
        tags: ["locks"],
        querystring: actionLogQuerySchema,
        response: { 
          200: z.array(actionLogSchema),
          500: z.object({ error: z.string() })
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const query = request.query as z.infer<typeof actionLogQuerySchema>;
      const page = Math.max(parseInt(query.page || "1", 10), 1);
      const limit = Math.max(parseInt(query.limit || "10", 10), 1);

      try {
        const { data, totalCount } = await locksRepository.getLogs(db, page, limit);
        reply.header("X-Total-Count", totalCount.toString());
        reply.header("Access-Control-Expose-Headers", "X-Total-Count");
        return data;
      } catch (error) {
        request.log.error(error);
        return reply.code(500).send({ error: "Internal Server Error" });
      }
    }
  );

   fastify.get(
    "/locks",
    {
      schema: {
        tags: ["locks"],
        querystring: querySchema,
        response: { 
          200: z.array(lockSchema),
          500: z.object({ error: z.string() })
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const query = request.query as z.infer<typeof querySchema>;
      const page = Math.max(parseInt(query.page || "1", 10), 1);
      const limit = Math.max(parseInt(query.limit || "10", 10), 1);

      try {
        const { data, totalCount } = await locksRepository.getActiveLocks(db, page, limit);
        reply.header("X-Total-Count", totalCount.toString());
        reply.header("Access-Control-Expose-Headers", "X-Total-Count");
        return data;
      } catch (error) {
        request.log.error(error);
        return reply.code(500).send({ error: "Internal Server Error" });
      }
    },
  );

  fastify.get(
    "/locks/check-barcodes",
    {
      schema: {
        tags: ["locks"],
        querystring: checkBarcodeQuerySchema,
        response: {
          200: z.array(z.unknown()),
          500: z.object({ error: z.string() })
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { aliquot_number } = request.query as z.infer<typeof checkBarcodeQuerySchema>;
      try {
        return await locksRepository.checkBarcodes(db, aliquot_number);
      } catch (error) {
        request.log.error(error);
        return reply.code(500).send({ error: "Internal Server Error" });
      }
    }
  );

  fastify.post(
    "/locks",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["locks"],
        body: createLockSchema,
        response: {
          201: z.object({
            total: z.number(),
            locked: z.number(),
            already: z.number(),
            not_found: z.object({
              count: z.number(),
              sample_ids: z.array(z.string())
            })
          }),
          400: z.object({ error: z.string() }),
          404: z.object({ error: z.string() }),
          409: z.object({ error: z.string() }),
          500: z.object({ error: z.string() })
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const body = request.body as z.infer<typeof createLockSchema> & { 
        patient_numbers?: string[]; 
        project_campaigns?: string[];
      };
      
      const hasProjects = (body.project_id) || (body.project_campaigns && body.project_campaigns.length > 0);
      const hasPatients = (body.patient_number) || (body.patient_numbers && body.patient_numbers.length > 0);
      const hasSamples = (body.sample_id) || (body.sample_ids && body.sample_ids.length > 0);

      if (!hasProjects && !hasPatients && !hasSamples) {
        return reply.code(400).send({ 
          error: "Необходимо указать цель блокировки: образцы, проект(ы) или номер(а) пациента(ов)" 
        });
      }

      try {
        const resultRows = await locksRepository.createLocksBulk(db, request.user, body, request.log);
        return reply.code(201).send(resultRows);
      } catch (error: unknown) {
        const err = error as CustomLockError;
        const isLockedError = err.code === "ALREADY_LOCKED" || err.statusCode === 409;
        
        if (isLockedError) {
          return reply.code(409).send({ error: "Данный объект или область уже заблокированы" });
        }
        if (err.message === "PATIENT_NOT_FOUND") {
          return reply.code(400).send({ error: "Указанный пациент не найден в системе" });
        }
        if (err.message === "SAMPLE_NOT_FOUND") {
          return reply.code(400).send({ error: "Указанный образец не найден в системе" });
        }
        
        const currentStatus = err.statusCode;
        if (currentStatus === 400) {
          return reply.code(400).send({ error: err.message });
        }
        if (currentStatus === 404) {
          return reply.code(404).send({ error: err.message });
        }
        
        request.log.error(err);
        return reply.code(500).send({ error: "Внутренняя ошибка сервера при создании блокировки" });
      }
    },
  );

  fastify.delete(
    "/locks",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["locks"],
        body: z.object({
          ids: z.array(z.string().uuid()).max(5000).optional(),
          aliquot_numbers: z.array(z.string()).max(5000).optional(),
          patient_numbers: z.array(z.string()).max(5000).optional(),
          project_campaigns: z.array(z.string()).max(5000).optional(),
          reason: z.string().min(1)
        }).refine(
          (data) => 
            !!data.ids?.length || 
            !!data.aliquot_numbers?.length || 
            !!data.patient_numbers?.length || 
            !!data.project_campaigns?.length,
          {
            path: ["ids"],
          }
        ),
        response: { 
          200: z.object({
            count: z.number()
          }),
          400: z.object({ error: z.string() }),
          403: z.object({ error: z.string() }),
          404: z.object({ error: z.string() }),
          500: z.object({ error: z.string() })
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const body = request.body as DeleteLocksBody;
      try {
        const result = await locksRepository.deleteLocks(db, request.user, body, request.log);
        if (result.error) {
          const currentStatus = result.status;
          if (currentStatus === 400) {
            return reply.code(400).send({ error: result.error });
          }
          if (currentStatus === 403) {
            return reply.code(403).send({ error: result.error });
          }
          if (currentStatus === 404) {
            return reply.code(404).send({ error: result.error });
          }
          return reply.code(500).send({ error: "Internal Server Error" });
        }
        return reply.code(200).send({ count: result.count });
      } catch (error) {
        request.log.error(error);
        return reply.code(500).send({ error: "Internal Server Error" });
      }
    },
  );
};