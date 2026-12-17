import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import {
  createSampleImportJob,
  getSampleImportJob,
  getSampleImportResultFile,
} from "../../db/actions/sampleImportJobs.js";
import { uuidSchema } from "../../shared/schemas/common.js";
import { requireRole } from "../plugins/requireRole.js";

const EXCEL_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const MAX_IMPORT_FILE_BYTES = 100 * 1024 * 1024;

const jobParamsSchema = z.object({ id: uuidSchema });
const jobResponseSchema = z.object({
  id: uuidSchema,
  filename: z.string(),
  status: z.enum(["pending", "processing", "completed", "failed"]),
  total_rows: z.number(),
  processed_rows: z.number(),
  imported_rows: z.number(),
  failed_rows: z.number(),
  duplicate_rows: z.number(),
  error_message: z.string().nullable(),
  created_at: z.coerce.string(),
  started_at: z.coerce.string().nullable(),
  completed_at: z.coerce.string().nullable(),
});

function toJobResponse(
  job: NonNullable<Awaited<ReturnType<typeof getSampleImportJob>>>,
) {
  return {
    id: job.id,
    filename: job.filename,
    status: job.status,
    total_rows: job.total_rows,
    processed_rows: job.processed_rows,
    imported_rows: job.imported_rows,
    failed_rows: job.failed_rows,
    duplicate_rows: job.duplicate_rows,
    error_message: job.error_message,
    created_at: job.created_at.toISOString(),
    started_at: job.started_at?.toISOString() ?? null,
    completed_at: job.completed_at?.toISOString() ?? null,
  };
}

function decodeFilename(value: string | string[] | undefined): string {
  const encoded = Array.isArray(value) ? value[0] : value;
  if (!encoded) return "sample-import.xlsx";
  try {
    return decodeURIComponent(encoded);
  } catch {
    return "sample-import.xlsx";
  }
}

export const sampleImportJobsRoute: FastifyPluginAsync = async (fastify) => {
  fastify.addContentTypeParser(
    [
      EXCEL_CONTENT_TYPE,
      "application/vnd.ms-excel",
      "application/octet-stream",
    ],
    { parseAs: "buffer", bodyLimit: MAX_IMPORT_FILE_BYTES },
    (_request, body, done) => done(null, body),
  );
  fastify.addHook("onRequest", fastify.authenticate);

  fastify.post(
    "/sample-import-jobs",
    {
      schema: {
        tags: ["sample-imports"],
        response: {
          202: jobResponseSchema,
          400: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
      preHandler: [requireRole("admin", "laborant")],
    },
    async (request, reply) => {
      const sourceFile = request.body;
      if (!Buffer.isBuffer(sourceFile) || sourceFile.length === 0) {
        return reply.code(400).send({ error: "Excel file is required" });
      }

      const job = await createSampleImportJob(fastify.db, {
        owner_username: request.user.username,
        owner_role: request.user.role,
        filename: decodeFilename(request.headers["x-file-name"]),
        source_file: sourceFile,
      });

      return reply.code(202).send(toJobResponse(job));
    },
  );

  fastify.get(
    "/sample-import-jobs/:id",
    {
      schema: {
        tags: ["sample-imports"],
        params: jobParamsSchema,
        response: {
          200: jobResponseSchema,
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof jobParamsSchema>;
      const job = await getSampleImportJob(
        fastify.db,
        id,
        request.user.username,
      );
      if (!job) {
        return reply.code(404).send({ error: "Import job not found" });
      }
      return reply.send(toJobResponse(job));
    },
  );

  fastify.get(
    "/sample-import-jobs/:id/errors",
    {
      schema: {
        tags: ["sample-imports"],
        params: jobParamsSchema,
        response: {
          404: z.object({ error: z.string() }),
          409: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof jobParamsSchema>;
      const job = await getSampleImportJob(
        fastify.db,
        id,
        request.user.username,
      );
      if (!job) {
        return reply.code(404).send({ error: "Import job not found" });
      }
      if (job.status !== "completed") {
        return reply.code(409).send({ error: "Import job is not completed" });
      }

      const resultFile = await getSampleImportResultFile(
        fastify.db,
        id,
        request.user.username,
      );
      if (!resultFile) {
        return reply.code(404).send({ error: "Import result file not found" });
      }

      return reply
        .header(
          "Content-Disposition",
          `attachment; filename="sample_import_errors_${job.id}.xlsx"`,
        )
        .type(EXCEL_CONTENT_TYPE)
        .send(resultFile);
    },
  );
};
