import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import * as XLSX from "xlsx";
import { z } from "zod";
import { createSampleWithLog } from "../../db/actions/createSampleWithLog.js";
import { dispenseSample } from "../../db/actions/dispenseSample.js";
import { exportSamplesXlsx } from "../../db/actions/exportSamplesXlsx.js";
import { buildSamplesWhere, getSamples } from "../../db/actions/getSamples.js";
import { getStandRequisiteSuggestions } from "../../db/actions/getStandRequisiteSuggestions.js";
import {
  type BulkSkippedEntry,
  insertSamplesBulk,
  uniqueViolation,
} from "../../db/actions/insertSamplesBulk.js";
import { logAction } from "../../db/actions/logAction.js";
import { recalcStandCurrentCount } from "../../db/actions/recalcStandCurrentCount.js";
import {
  findCellConflicts,
  findExistingSampleConflicts,
  hasStandNotAccepting,
} from "../../db/actions/sampleBulkHelpers.js";
import {
  sampleSelectFields,
  sampleSelectFieldsWithNames,
} from "../../db/actions/sampleSelectFields.js";
import {
  updateSamplesBulkWithLog,
  updateSampleWithLog,
} from "../../db/actions/updateSamplesWithLog.js";
import {
  type FKValidationInput,
  validateSampleFKs,
  validateSampleFKsBulk,
} from "../../db/actions/validateSampleFKs.js";
import { BiobankStorage } from "../../db/schemas/BiobankStorage.js";
import { BiomaterialType } from "../../db/schemas/BiomaterialType.js";
import { Location } from "../../db/schemas/Location.js";
import { Project } from "../../db/schemas/Project.js";
import { AliquotLock } from "../../db/schemas/Locks.js";
import { Sample } from "../../db/schemas/Sample.js";
import { checkSampleLock } from "../../services/lockService.js";
import { Stand } from "../../db/schemas/Stand.js";
import { Status } from "../../db/schemas/Status.js";
import { Transfer } from "../../db/schemas/Transfer.js";
import { uuidSchema } from "../../shared/schemas/common.js";
import {
  type SamplesExportQuery,
  samplesExportQuerySchema,
  samplesQuerySchema,
} from "../../shared/schemas/samplesQuery.js";
import {
  bulkFkValidationErrorBody,
  fkValidationErrorBody,
  skipReasonMessage,
  validationErrorResponse,
} from "../../shared/schemas/validationError.js";
import { requireRole } from "../plugins/requireRole.js";

const usageStatusSchema = z.enum(["full", "partial", "depleted", "unknown"]);

const sampleSchema = z.object({
  id: z.string().uuid(),
  project_id: z.string().uuid(),
  biomaterial_type_id: z.string().uuid(),
  status_id: z.string().uuid(),
  location_id: z.string().uuid().nullable(),
  stand_id: z.string().uuid().nullable(),
  biobank_storage_id: z.string().uuid().nullable(),
  aliquot_number: z.string().nullable(),
  patient_number: z.string().nullable(),
  visit_number: z.string().nullable(),
  lvl: z.string().nullable(),
  rack_position: z.string().nullable(),
  cell: z.string().nullable(),
  shelf: z.string().nullable(),
  rack: z.string().nullable(),
  temperature: z.number().nullable(),
  stand_status: z.string().nullable(),
  purpose: z.string().nullable(),
  comment: z.string().nullable(),
  volume_initial: z.string().nullable(),
  volume_remaining: z.string().nullable(),
  is_reserved: z.boolean(),
  created_at: z.coerce.string(),
  updated_at: z.coerce.string(),
});

const sampleLockInfoSchema = z.object({
  is_locked: z.boolean(),
  lock_reason: z.string().nullable(),
  locked_by: z.string().nullable(),
});

export const sampleWithComputedSchema = sampleSchema.extend({
  usage_status: usageStatusSchema,
  is_locked: z.boolean().optional(),
  lock_reason: z.string().nullable().optional(),
  locked_by: z.string().nullable().optional(),
});

const sampleWithNamesSchema = sampleWithComputedSchema.merge(sampleLockInfoSchema).extend({
  project_name: z.string().nullable(),
  biomaterial_type_name: z.string().nullable(),
  status_name: z.string().nullable(),
  location_name: z.string().nullable(),
  stand_barcode: z.string().nullable(),
  stand_rows: z.number().nullable(),
  stand_columns: z.number().nullable(),
  stand_capacity: z.number().nullable(),
  biobank_storage_name: z.string().nullable(),
});

const sampleWithIdLockSchema = sampleWithComputedSchema.merge(sampleLockInfoSchema);

const createBodySchema = z.object({
  project_id: uuidSchema,
  biomaterial_type_id: uuidSchema,
  status_id: uuidSchema,
  location_id: uuidSchema.optional(),
  stand_id: uuidSchema.optional(),
  biobank_storage_id: uuidSchema.optional(),
  aliquot_number: z.string().min(1).optional(),
  patient_number: z.string().optional(),
  visit_number: z.string().optional(),
  lvl: z.string().optional(),
  rack_position: z.string().optional(),
  cell: z.string().optional(),
  shelf: z.string().optional(),
  rack: z.string().optional(),
  temperature: z.number().int().optional(),
  stand_status: z.string().optional(),
  purpose: z.string().optional(),
  comment: z.string().optional(),
  volume_initial: z.number().positive().optional(),
  volume_remaining: z.number().min(0).optional(),
  is_reserved: z.boolean().optional().default(false),
});

const createSchema = createBodySchema.refine(
  (data) => data.aliquot_number || data.lvl,
  { message: "aliquot_number or lvl required" },
);

const updateSchema = createBodySchema.partial();

const singleUpdateSchema = updateSchema.omit({
  rack: true,
  shelf: true,
  cell: true,
  location_id: true,
  biobank_storage_id: true,
});

const dispenseBodySchema = z.object({
  volume_taken: z.coerce.number().positive().optional(),
  recipient: z.string().min(1).optional(),
  notes: z.string().optional(),
});

const errorResponseSchema = z.object({
  error: z.string(),
  message: z.string(),
});

const querySchema = samplesQuerySchema;

const paramsSchema = z.object({ id: uuidSchema });

const aliquotNumbersQuerySchema = z.object({ project_id: uuidSchema });

const exportTooManyRowsResponse = validationErrorResponse.extend({
  count: z.number().optional(),
});

const exportSearchBodySchema = z.object({
  sample_ids: z.array(z.string().uuid()).max(5000),
  sheet_name: z.string().min(1).max(31).optional(),
});

const standConflictResponse = z.object({
  error: z.string(),
  message: z.string(),
  field: z.string().optional(),
  details: z
    .array(
      z.object({
        field: z.string(),
        id: z.string().uuid(),
        reason: z.string(),
      }),
    )
    .optional(),
});

function pickFkInput(
  body: Partial<z.infer<typeof createSchema>>,
): FKValidationInput {
  return {
    project_id: body.project_id,
    biomaterial_type_id: body.biomaterial_type_id,
    status_id: body.status_id,
    location_id: body.location_id ?? null,
    stand_id: body.stand_id ?? null,
    biobank_storage_id: body.biobank_storage_id ?? null,
  };
}

type ExportRow = {
  id: string;
  project_name: string | null;
  biomaterial_type_name: string | null;
  status_name: string | null;
  location_name: string | null;
  biobank_storage_name: string | null;
  stand_barcode: string | null;
  aliquot_number: string;
  patient_number: string | null;
  visit_number: string | null;
  lvl: string | null;
  rack_position: string | null;
  cell: string | null;
  shelf: string | null;
  rack: string | null;
  temperature: number | null;
  purpose: string | null;
  volume_initial: string | null;
  volume_remaining: string | null;
  usage_status: "full" | "partial" | "depleted" | "unknown";
  stand_status: string | null;
  created_at: Date;
  updated_at: Date;
};

function toExportRow(r: ExportRow): Record<string, string | number> {
  return {
    ID: r.id,
    Проект: r.project_name ?? "",
    "Тип образца": r.biomaterial_type_name ?? "",
    Статус: r.status_name ?? "",
    Локация: r.location_name ?? "",
    "Биобанк (хранилище)": r.biobank_storage_name ?? "",
    "№ штатива": r.stand_barcode ?? "",
    "№ аликвоты": r.aliquot_number,
    "Номер пациента": r.patient_number ?? "",
    "Номер визита": r.visit_number ?? "",
    "lv-код": r.lvl ?? "",
    Позиция: r.rack_position ?? "",
    Ячейка: r.cell ?? "",
    Полка: r.shelf ?? "",
    Рэк: r.rack ?? "",
    "T°": r.temperature ?? "",
    Назначение: r.purpose ?? "",
    "Объём (нач.)": r.volume_initial ?? "",
    "Объём (ост.)": r.volume_remaining ?? "",
    "Статус по объёму": r.usage_status,
    "Статус штатива": r.stand_status ?? "",
    Создан: r.created_at.toISOString(),
    Обновлён: r.updated_at.toISOString(),
  };
}

function formatTimestamp(d: Date): string {
  return d.toISOString().replace(/[:.]/g, "-").slice(0, 19);
}

export const samplesRoute: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", fastify.authenticate);
  const db = fastify.db;

  fastify.get(
    "/samples",
    {
      schema: {
        tags: ["samples"],
        querystring: querySchema,
        response: {
          200: z.object({
            data: z.array(sampleWithNamesSchema),
            total: z.number(),
            limit: z.number(),
            offset: z.number(),
          }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const q = request.query as z.infer<typeof querySchema>;
      const result = await getSamples({ db, logger: request.log }, q);
      return result;
    },
  );

  fastify.get(
    "/samples/export.xlsx",
    {
      schema: {
        tags: ["samples"],
        querystring: samplesExportQuerySchema,
        response: {
          422: exportTooManyRowsResponse,
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const q = request.query as SamplesExportQuery;
      const whereClause = buildSamplesWhere(q);

      const totalRow = await db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(Sample)
        .where(whereClause);
      const cnt = Number(totalRow[0]?.cnt ?? 0);

      if (cnt > 50000) {
        const text = `Слишком много строк для выгрузки: ${cnt}. Максимум — 50000, уточните фильтры.`;
        return reply.code(422).send({
          error: text,
          message: text,
          count: cnt,
        });
      }

      const dir = q.sort_dir ?? "desc";
      const sortBy = q.sort_by ?? "created_at";
      const orderCol =
        sortBy === "aliquot_number"
          ? Sample.aliquot_number
          : sortBy === "updated_at"
            ? Sample.updated_at
            : Sample.created_at;
      const orderSql =
        dir === "asc" ? sql`${orderCol} ASC` : sql`${orderCol} DESC`;

      const rows: ExportRow[] = [];
      const chunkSize = 5000;
      let offset = 0;
      while (true) {
        const chunk = await db
          .select(sampleSelectFieldsWithNames)
          .from(Sample)
          .leftJoin(Project, eq(Sample.project_id, Project.id))
          .leftJoin(
            BiomaterialType,
            eq(Sample.biomaterial_type_id, BiomaterialType.id),
          )
          .leftJoin(Status, eq(Sample.status_id, Status.id))
          .leftJoin(Location, eq(Sample.location_id, Location.id))
          .leftJoin(Stand, eq(Sample.stand_id, Stand.id))
          .leftJoin(
            BiobankStorage,
            eq(Sample.biobank_storage_id, BiobankStorage.id),
          )
          .where(whereClause)
          .orderBy(orderSql)
          .limit(chunkSize)
          .offset(offset);
        if (chunk.length === 0) break;
        for (const row of chunk) rows.push(row as ExportRow);
        offset += chunkSize;
        if (chunk.length < chunkSize) break;
        if (rows.length >= q.limit) break;
      }

      const limited = rows.slice(0, q.limit);
      const data = limited.map(toExportRow);

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(data);
      XLSX.utils.book_append_sheet(wb, ws, "Samples");
      const buffer = XLSX.write(wb, {
        type: "buffer",
        bookType: "xlsx",
      }) as Buffer;

      await logAction(
        { db, logger: request.log },
        {
          entity_type: "sample",
          entity_id: null,
          action: "samples_exported",
          username: request.user.username,
          role: request.user.role,
          details: { row_count: limited.length, filters: q },
        },
      );

      const ts = formatTimestamp(new Date());
      return reply
        .header(
          "Content-Disposition",
          `attachment; filename="samples_${ts}.xlsx"`,
        )
        .type(
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        .send(buffer);
    },
  );

  fastify.post(
    "/samples/export-search.xlsx",
    {
      schema: {
        tags: ["samples"],
        body: exportSearchBodySchema,
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const body = request.body as z.infer<typeof exportSearchBodySchema>;
      const buffer = await exportSamplesXlsx(
        { db, logger: request.log },
        {
          sample_ids: body.sample_ids,
          sheet_name: body.sheet_name ?? "Поиск",
          username: request.user.username,
          role: request.user.role,
        },
      );

      const ts = formatTimestamp(new Date());
      return reply
        .header(
          "Content-Disposition",
          `attachment; filename="smart-search_${ts}.xlsx"`,
        )
        .type(
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        .send(buffer);
    },
  );

  fastify.get(
    "/samples/aliquot-numbers",
    {
      schema: {
        tags: ["samples"],
        querystring: aliquotNumbersQuerySchema,
        response: {
          200: z.object({ aliquot_numbers: z.array(z.string()) }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const q = request.query as z.infer<typeof aliquotNumbersQuerySchema>;
      const rows = await db
        .select({ aliquot_number: Sample.aliquot_number })
        .from(Sample)
        .where(
          and(
            eq(Sample.project_id, q.project_id),
            eq(Sample.is_reserved, false),
            isNull(Sample.deleted_at),
          ),
        );
      return { aliquot_numbers: rows.map((r) => r.aliquot_number) };
    },
  );

  fastify.get(
    "/samples/requisite-suggestions",
    {
      schema: {
        tags: ["samples"],
        response: {
          200: z.object({
            racks: z.array(z.string()),
            shelves: z.array(z.string()),
            cells: z.array(z.string()),
          }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      return getStandRequisiteSuggestions({ db, logger: request.log });
    },
  );

  fastify.get(
    "/samples/:id",
    {
      schema: {
        tags: ["samples"],
        params: paramsSchema,
        response: {
          200: sampleWithIdLockSchema,
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;

      const rows = await db
        .select({
          ...sampleSelectFields,
          is_locked: sql<boolean>`(${AliquotLock.sample_id} IS NOT NULL)`.as("is_locked"),
          lock_reason: AliquotLock.reason,
          locked_by: AliquotLock.locked_by,
        })
        .from(Sample)
        .leftJoin(
          AliquotLock,
          and(eq(AliquotLock.sample_id, Sample.id), isNotNull(AliquotLock.sample_id)),
        )
        .where(and(eq(Sample.id, id), isNull(Sample.deleted_at)))
        .limit(1);

      if (!rows.length)
        return reply.code(404).send({ error: "Sample not found" });

      return rows[0];
    },
  );

  fastify.post(
    "/samples",
    {
      schema: {
        tags: ["samples"],
        body: createSchema,
        response: {
          201: sampleWithComputedSchema,
          409: standConflictResponse,
          422: validationErrorResponse,
        },
        security: [{ bearerAuth: [] }],
      },
      preHandler: [requireRole("admin", "laborant")],
    },
    async (request, reply) => {
      const body = request.body as z.infer<typeof createSchema>;
      const fkErrors = await validateSampleFKs(
        { db, logger: request.log },
        pickFkInput(body),
      );
      if (fkErrors.length > 0) {
        if (hasStandNotAccepting(fkErrors)) {
          return reply.code(409).send({
            error: "Conflict",
            message: "Stand is not accepting new samples",
            details: fkErrors,
          });
        }
        return reply.code(422).send(fkValidationErrorBody(fkErrors));
      }
      const cellConflicts = await findCellConflicts(db, [
        {
          row_index: 0,
          stand_id: body.stand_id,
          rack_position: body.rack_position,
        },
      ]);
      if (cellConflicts.length > 0) {
        return reply.code(409).send({
          error: "Conflict",
          message: "Cell is already occupied",
          field: "rack_position",
          details: cellConflicts[0].errors,
        });
      }
      let inserted: Awaited<ReturnType<typeof createSampleWithLog>>;
      try {
        inserted = await createSampleWithLog(
          { db, logger: request.log },
          {
            sample: body,
            username: request.user.username,
            role: request.user.role,
          },
        );
      } catch (err) {
        const violation = uniqueViolation(err);
        if (violation === null) throw err;
        return reply.code(409).send({
          error: "Conflict",
          message: skipReasonMessage(violation.field, violation.reason),
          field: violation.field,
        });
      }
      reply.code(201).send(inserted);
    },
  );

  fastify.post(
    "/samples/bulk",
    {
      schema: {
        tags: ["samples"],
        body: z.object({
          samples: z.array(createSchema).min(1).max(1000),
        }),
        response: {
          201: z.object({
            created: z.number(),
            samples: z.array(sampleWithComputedSchema),
            skipped: z.array(
              z.object({
                aliquot_number: z.string().nullable(),
                lvl: z.string().nullable(),
                project_id: z.string().uuid(),
                reason: z.string(),
                message: z.string(),
              }),
            ),
          }),
          409: z.object({
            error: z.string(),
            message: z.string(),
            field: z.string().optional(),
            details: z
              .array(
                z.object({
                  row_index: z.number(),
                  errors: z.array(
                    z.object({
                      field: z.string(),
                      id: z.string().uuid(),
                      reason: z.string(),
                    }),
                  ),
                }),
              )
              .optional(),
          }),
          422: validationErrorResponse,
        },
        security: [{ bearerAuth: [] }],
      },
      preHandler: [requireRole("admin", "laborant")],
    },
    async (request, reply) => {
      const { samples } = request.body as {
        samples: z.infer<typeof createSchema>[];
      };
      const fkErrors = await validateSampleFKsBulk(
        { db, logger: request.log },
        samples.map(pickFkInput),
      );
      const fkSkipped: BulkSkippedEntry[] = [];
      const fkSkippedIdx = new Set<number>();
      if (fkErrors.length > 0) {
        const anyStandConflict = fkErrors.some((row) =>
          hasStandNotAccepting(row.errors),
        );
        if (anyStandConflict) {
          return reply.code(409).send({
            error: "Conflict",
            message: "Stand is not accepting new samples",
            details: fkErrors,
          });
        }
        for (const row of fkErrors) {
          const s = samples[row.row_index];
          const reason = row.errors
            .map((e) => `${e.field}_${e.reason}:${e.id}`)
            .join("; ");
          fkSkipped.push({
            aliquot_number: s.aliquot_number ?? null,
            lvl: s.lvl ?? null,
            project_id: s.project_id,
            reason,
            message: row.errors
              .map((e) => skipReasonMessage(e.field, e.reason))
              .join("; "),
          });
          fkSkippedIdx.add(row.row_index);
        }
      }

      const existingConflicts = await findExistingSampleConflicts(
        db,
        samples.flatMap((sample, row_index) =>
          fkSkippedIdx.has(row_index) ? [] : [{ row_index, ...sample }],
        ),
      );
      const existingSkipped: BulkSkippedEntry[] = [];
      const existingSkippedIdx = new Set<number>();
      for (const conflict of existingConflicts) {
        const sample = samples[conflict.row_index];
        if (!sample) continue;
        const field =
          conflict.reason === "already_exists_in_db"
            ? "aliquot_number"
            : "lvl";
        existingSkipped.push({
          aliquot_number: sample.aliquot_number ?? null,
          lvl: sample.lvl ?? null,
          project_id: sample.project_id,
          reason: conflict.reason,
          message: skipReasonMessage(field, conflict.reason),
        });
        existingSkippedIdx.add(conflict.row_index);
      }

      const samplesForInsert = samples.filter(
        (_, index) =>
          !fkSkippedIdx.has(index) && !existingSkippedIdx.has(index),
      );
      const cellConflicts = await findCellConflicts(
        db,
        samples.flatMap((sample, index) =>
          fkSkippedIdx.has(index) || existingSkippedIdx.has(index)
            ? []
            : [
                {
                  row_index: index,
                  stand_id: sample.stand_id,
                  rack_position: sample.rack_position,
                },
              ],
        ),
      );
      if (cellConflicts.length > 0) {
        return reply.code(409).send({
          error: "Conflict",
          message: "Cell is already occupied",
          field: "rack_position",
          details: cellConflicts,
        });
      }

      const { inserted, skipped } = await db.transaction(async (tx) => {
        const result = await insertSamplesBulk(tx, request.log, {
          samples: samplesForInsert,
          actor: { username: request.user.username, role: request.user.role },
        });
        await recalcStandCurrentCount(
          tx,
          result.inserted.map((s) => s.stand_id),
        );
        return result;
      });

      reply.code(201).send({
        created: inserted.length,
        samples: inserted,
        skipped: [...fkSkipped, ...existingSkipped, ...skipped],
      });
    },
  );

  fastify.get(
    "/samples/check-lvl",
    {
      schema: {
        tags: ["samples"],
        querystring: z.object({ lvl: z.string().min(1).max(255) }),
        response: {
          200: z.object({ exists: z.boolean() }),
          400: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { lvl } = request.query as { lvl: string };
      const [existing] = await db
        .select({ id: Sample.id })
        .from(Sample)
        .where(and(eq(Sample.lvl, lvl), isNull(Sample.deleted_at)))
        .limit(1);
      return reply.send({ exists: !!existing });
    },
  );

  fastify.patch(
    "/samples/bulk",
    {
      schema: {
        tags: ["samples"],
        body: z.object({
          samples: z
            .array(z.object({ id: uuidSchema, data: singleUpdateSchema }))
            .min(1)
            .max(1000),
        }),
        response: {
          200: z.object({ updated: z.number() }),
          409: z.object({
            error: z.string(),
            message: z.string(),
            field: z.string().optional(),
            details: z
              .array(
                z.object({
                  row_index: z.number(),
                  errors: z.array(
                    z.object({
                      field: z.string(),
                      id: z.string().uuid(),
                      reason: z.string(),
                    }),
                  ),
                }),
              )
              .optional(),
          }),
          422: validationErrorResponse,
        },
        security: [{ bearerAuth: [] }],
      },
      preHandler: [requireRole("admin", "laborant")],
    },
    async (request, reply) => {
      const { samples } = request.body as {
        samples: { id: string; data: z.infer<typeof singleUpdateSchema> }[];
      };
      const fkErrors = await validateSampleFKsBulk(
        { db, logger: request.log },
        samples.map((s) => pickFkInput(s.data)),
      );
      if (fkErrors.length > 0) {
        const anyStandConflict = fkErrors.some((row) =>
          hasStandNotAccepting(row.errors),
        );
        if (anyStandConflict) {
          return reply.code(409).send({
            error: "Conflict",
            message: "Stand is not accepting new samples",
            details: fkErrors,
          });
        }
        return reply.code(422).send(bulkFkValidationErrorBody(fkErrors));
      }
      const currentRows = await db
        .select({
          id: Sample.id,
          stand_id: Sample.stand_id,
          rack_position: Sample.rack_position,
        })
        .from(Sample)
        .where(
          inArray(
            Sample.id,
            samples.map((sample) => sample.id),
          ),
        );
      const currentById = new Map(currentRows.map((row) => [row.id, row]));
      const cellConflicts = await findCellConflicts(
        db,
        samples.map((sample, index) => {
          const current = currentById.get(sample.id);
          return {
            row_index: index,
            sample_id: sample.id,
            stand_id: sample.data.stand_id ?? current?.stand_id,
            rack_position: sample.data.rack_position ?? current?.rack_position,
          };
        }),
      );
      if (cellConflicts.length > 0) {
        return reply.code(409).send({
          error: "Conflict",
          message: "Cell is already occupied",
          field: "rack_position",
          details: cellConflicts,
        });
      }
      const sampleIds = samples.map((s) => s.id);
      const lockRows = await db
        .select({
          id: Sample.id,
          project_id: Sample.project_id,
          patient_number: Sample.patient_number,
          biomaterial_type_id: Sample.biomaterial_type_id,
        })
        .from(Sample)
        .where(and(inArray(Sample.id, sampleIds), isNull(Sample.deleted_at)));
      for (const row of lockRows) {
        const lockStatus = await checkSampleLock(
          { db },
          {
            id: row.id,
            project_id: row.project_id,
            patient_number: row.patient_number,
            biomaterial_type_id: row.biomaterial_type_id,
          },
        );
        if (lockStatus.isLocked) {
          return reply.code(409).send({
            error: "Locked",
            message: `Образец ${row.id} заблокирован: ${lockStatus.reason}`,
          });
        }
      }
      const updated = await updateSamplesBulkWithLog(
        { db, logger: request.log },
        {
          samples: samples.map((sample) => ({
            ...sample,
            previous_stand_id: currentById.get(sample.id)?.stand_id,
          })),
          username: request.user.username,
          role: request.user.role,
        },
      );
      reply.code(200).send({ updated });
    },
  );

  fastify.patch(
    "/samples/:id",
    {
      schema: {
        tags: ["samples"],
        params: paramsSchema,
        body: singleUpdateSchema,
        response: {
          200: sampleWithComputedSchema,
          404: z.object({ error: z.string() }),
          409: standConflictResponse,
          422: validationErrorResponse,
        },
        security: [{ bearerAuth: [] }],
      },
      preHandler: [requireRole("admin", "laborant")],
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const body = request.body as z.infer<typeof singleUpdateSchema>;
      const fkErrors = await validateSampleFKs(
        { db, logger: request.log },
        pickFkInput(body),
      );
      if (fkErrors.length > 0) {
        if (hasStandNotAccepting(fkErrors)) {
          return reply.code(409).send({
            error: "Conflict",
            message: "Stand is not accepting new samples",
            details: fkErrors,
          });
        }
        return reply.code(422).send(fkValidationErrorBody(fkErrors));
      }
      const [current] = await db
        .select({
          id: Sample.id,
          project_id: Sample.project_id,
          patient_number: Sample.patient_number,
          biomaterial_type_id: Sample.biomaterial_type_id,
          stand_id: Sample.stand_id,
          rack_position: Sample.rack_position,
          aliquot_number: Sample.aliquot_number,
          lvl: Sample.lvl,
          is_reserved: Sample.is_reserved,
        })
        .from(Sample)
        .where(and(eq(Sample.id, id), isNull(Sample.deleted_at)))
        .limit(1);
      if (!current)
        return reply.code(404).send({ error: "Sample not found" });
      const lockStatus = await checkSampleLock(
        { db },
        {
          id: current.id,
          project_id: current.project_id,
          patient_number: current.patient_number,
          biomaterial_type_id: current.biomaterial_type_id,
        },
      );
      if (lockStatus.isLocked) {
        return reply.code(409).send({
          error: "Locked",
          message: `Образец заблокирован: ${lockStatus.reason}`,
        });
      }
      const aliquotChanged =
        body.aliquot_number !== undefined &&
        body.aliquot_number !== current.aliquot_number;
      const lvlChanged = body.lvl !== undefined && body.lvl !== current.lvl;
      if (aliquotChanged || lvlChanged) {
        const existingConflicts = await findExistingSampleConflicts(db, [
          {
            row_index: 0,
            project_id: body.project_id ?? current.project_id,
            aliquot_number: aliquotChanged ? body.aliquot_number : undefined,
            lvl: lvlChanged ? body.lvl : undefined,
            is_reserved: body.is_reserved ?? current.is_reserved,
          },
        ]);
        if (existingConflicts.length > 0) {
          const conflict = existingConflicts[0];
          const field =
            conflict.reason === "already_exists_in_db"
              ? "aliquot_number"
              : "lvl";
          return reply.code(409).send({
            error: "Conflict",
            message: skipReasonMessage(field, conflict.reason),
            field,
          });
        }
      }
      const cellConflicts = await findCellConflicts(db, [
        {
          row_index: 0,
          sample_id: id,
          stand_id: body.stand_id ?? current.stand_id,
          rack_position: body.rack_position ?? current.rack_position,
        },
      ]);
      if (cellConflicts.length > 0) {
        return reply.code(409).send({
          error: "Conflict",
          message: "Cell is already occupied",
          field: "rack_position",
          details: cellConflicts[0].errors,
        });
      }
      let updated: Awaited<ReturnType<typeof updateSampleWithLog>>;
      try {
        updated = await updateSampleWithLog(
          { db, logger: request.log },
          {
            sample_id: id,
            data: body,
            previous_stand_id: current.stand_id,
            username: request.user.username,
            role: request.user.role,
          },
        );
      } catch (err) {
        const violation = uniqueViolation(err);
        if (violation === null) throw err;
        return reply.code(409).send({
          error: "Conflict",
          message: skipReasonMessage(violation.field, violation.reason),
          field: violation.field,
        });
      }
      if (!updated) return reply.code(404).send({ error: "Sample not found" });
      return updated;
    },
  );

  fastify.post(
    "/samples/:id/dispense",
    {
      schema: {
        tags: ["samples"],
        params: paramsSchema,
        body: dispenseBodySchema,
        response: {
          200: sampleWithComputedSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
        },
        security: [{ bearerAuth: [] }],
      },
      preHandler: [requireRole("admin", "laborant")],
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;
      const body = request.body as z.infer<typeof dispenseBodySchema>;
      const result = await dispenseSample(
        { db, logger: request.log },
        {
          sample_id: id,
          volume_taken: body.volume_taken,
          recipient: body.recipient,
          notes: body.notes,
          username: request.user.username,
          role: request.user.role,
        },
      );
      if (!result.ok) {
        if (result.error.kind === "not_found") {
          return reply
            .code(404)
            .send({ error: "NotFound", message: "Sample not found" });
        }
        return reply
          .code(409)
          .send({ error: "Conflict", message: result.error.message });
      }
      return result.sample;
    },
  );

  fastify.delete(
    "/samples/:id",
    {
      schema: {
        tags: ["samples"],
        params: paramsSchema,
        response: {
          204: z.null(),
          404: z.object({ error: z.string() }),
          409: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
      preHandler: [requireRole("admin", "laborant")],
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;

      const openTransfers = await db
        .select({ id: Transfer.id })
        .from(Transfer)
        .where(
          and(
            //eq(Transfer.sample_id, id),
            //inArray(Transfer.status, ["pending", "in_transit"]),
          ),
        )
        .limit(1);
      if (openTransfers.length > 0) {
        return reply.code(409).send({ error: "has_open_transfers" });
      }

      const [sampleForLockCheck] = await db
        .select({
          id: Sample.id,
          project_id: Sample.project_id,
          patient_number: Sample.patient_number,
          biomaterial_type_id: Sample.biomaterial_type_id,
        })
        .from(Sample)
        .where(and(eq(Sample.id, id), isNull(Sample.deleted_at)))
        .limit(1);
      if (!sampleForLockCheck) {
        return reply.code(404).send({ error: "not_found" });
      }
      const deleteLockStatus = await checkSampleLock(
        { db },
        {
          id: sampleForLockCheck.id,
          project_id: sampleForLockCheck.project_id,
          patient_number: sampleForLockCheck.patient_number,
          biomaterial_type_id: sampleForLockCheck.biomaterial_type_id,
        },
      );
      if (deleteLockStatus.isLocked) {
        return reply.code(409).send({
          error: `Образец заблокирован: ${deleteLockStatus.reason}`,
        });
      }

      const result = await db.transaction(async (tx) => {
        const rows = await tx
          .update(Sample)
          .set({ deleted_at: new Date(), updated_at: new Date() })
          .where(and(eq(Sample.id, id), isNull(Sample.deleted_at)))
          .returning({
            id: Sample.id,
            aliquot_number: Sample.aliquot_number,
            stand_id: Sample.stand_id,
          });
        if (rows.length > 0) {
          await recalcStandCurrentCount(tx, [rows[0].stand_id]);
        }
        return rows;
      });
      if (result.length === 0) {
        return reply.code(404).send({ error: "not_found" });
      }
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "sample",
          entity_id: result[0].id,
          action: "sample_soft_deleted",
          username: request.user.username,
          role: request.user.role,
          details: { aliquot_number: result[0].aliquot_number },
        },
      );
      return reply.code(204).send();
    },
  );

  fastify.post(
    "/samples/:id/restore",
    {
      schema: {
        tags: ["samples"],
        params: paramsSchema,
        response: {
          200: z.object({ id: z.string().uuid() }),
          404: z.object({ error: z.string() }),
          409: standConflictResponse,
        },
        security: [{ bearerAuth: [] }],
      },
      preHandler: [requireRole("admin", "laborant")],
    },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof paramsSchema>;

      const [existing] = await db
        .select({
          id: Sample.id,
          stand_id: Sample.stand_id,
          rack_position: Sample.rack_position,
        })
        .from(Sample)
        .where(and(eq(Sample.id, id), isNotNull(Sample.deleted_at)))
        .limit(1);
      if (!existing) {
        return reply.code(404).send({ error: "not_found" });
      }

      const cellConflicts = await findCellConflicts(db, [
        {
          row_index: 0,
          sample_id: id,
          stand_id: existing.stand_id,
          rack_position: existing.rack_position,
        },
      ]);
      if (cellConflicts.length > 0) {
        return reply.code(409).send({
          error: "Conflict",
          message: "Cell is already occupied",
          field: "rack_position",
          details: cellConflicts[0].errors,
        });
      }

      let result: { id: string; stand_id: string | null }[];
      try {
        result = await db.transaction(async (tx) => {
          const rows = await tx
            .update(Sample)
            .set({ deleted_at: null, updated_at: new Date() })
            .where(and(eq(Sample.id, id), isNotNull(Sample.deleted_at)))
            .returning({ id: Sample.id, stand_id: Sample.stand_id });
          if (rows.length > 0) {
            await recalcStandCurrentCount(tx, [rows[0].stand_id]);
          }
          return rows;
        });
      } catch (err) {
        const violation = uniqueViolation(err);
        if (violation === null) throw err;
        return reply.code(409).send({
          error: "Conflict",
          message: skipReasonMessage(violation.field, violation.reason),
          field: violation.field,
        });
      }
      if (result.length === 0) {
        return reply.code(404).send({ error: "not_found" });
      }
      await logAction(
        { db, logger: request.log },
        {
          entity_type: "sample",
          entity_id: id,
          action: "sample_restored",
          username: request.user.username,
          role: request.user.role,
        },
      );
      return { id: result[0].id };
    },
  );
};
