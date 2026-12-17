import { eq, sql } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import {
  commitDraft,
  DraftFkValidationError,
  DraftNotFoundError,
  DraftVersionConflictError,
  StandBarcodeConflictError,
} from "../../db/actions/commitDraft.js";
import { CellOccupiedError } from "../../db/actions/insertSamplesBulk.js";
import { sampleWithComputedSchema } from "./samplesRoute.js";
import { AliquotDraft } from "../../db/schemas/AliquotDraft.js";
import { uuidSchema } from "../../shared/schemas/common.js";
import {
  bulkFkValidationErrorBody,
  validationErrorResponse,
} from "../../shared/schemas/validationError.js";
import { requireRole } from "../plugins/requireRole.js";

const draftAliquotOriginalSchema = z.object({
  lvl: z.string(),
  manufacturer_code: z.string(),
  biomaterial_type_id: z.string(),
  comment: z.string(),
});

const draftAliquotSchema = z.object({
  clientId: z.string(),
  manufacturer_code: z.string().optional(),
  lvl: z.string().optional(),
  biomaterial_type_id: z.string(),
  location_id: z.string(),
  biobank_storage_id: z.string(),
  temperature: z.number().nullable(),
  shelf: z.string(),
  rack: z.string(),
  cell: z.string(),
  coordinate: z.string(),
  placed: z.boolean(),
  reserved: z.boolean(),
  queued: z.boolean().optional(),
  comment: z.string().optional(),
  existing: z.boolean().optional(),
  dbId: z.string().optional(),
  modified: z.boolean().optional(),
  pendingDelete: z.boolean().optional(),
  original: draftAliquotOriginalSchema.optional(),
});

const draftBatchSchema = z.object({
  biomaterial_type_id: z.string(),
  location_id: z.string(),
  biobank_storage_id: z.string(),
  shelf: z.string(),
  rack: z.string(),
  temperature: z.string(),
});

const emptyBatch = {
  biomaterial_type_id: "",
  location_id: "",
  biobank_storage_id: "",
  shelf: "",
  rack: "",
  temperature: "",
};

const draftStandSchema = z.object({
  clientId: z.string(),
  barcode: z.string(),
  standTypeId: z.string().nullable(),
  rows: z.number(),
  columns: z.number(),
  batch: draftBatchSchema.default(emptyBatch),
  purpose: z.string().optional(),
  aliquots: z.array(draftAliquotSchema),
});

const draftBodySchema = z.object({
  project_id: z.string().nullable(),
  activeStandClientId: z.string().nullable(),
  batch: draftBatchSchema,
  stands: z.array(draftStandSchema),
  unplaced: z.array(draftAliquotSchema),
});

const putBodySchema = z.object({
  payload: draftBodySchema,
  version: z.number().int().min(1),
});

const commitStandSchema = z.object({
  barcode: z.string().min(1),
  stand_type_id: uuidSchema,
  capacity: z.number().int().positive(),
  rows: z.number().int().positive().optional(),
  columns: z.number().int().positive().optional(),
  location_id: uuidSchema.optional(),
  biobank_storage_id: uuidSchema.optional(),
});

const commitSampleSchema = z
  .object({
    project_id: uuidSchema,
    biomaterial_type_id: uuidSchema.optional(),
    status_id: uuidSchema,
    location_id: uuidSchema.optional(),
    stand_barcode: z.string().optional(),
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
    purpose: z.string().optional(),
    comment: z.string().optional(),
    is_reserved: z.boolean().optional().default(false),
  })
  .refine((data) => data.aliquot_number || data.lvl, {
    message: "aliquot_number or lvl required",
  });

const commitBodySchema = z.object({
  version: z.number().int().min(1),
  stands: z.array(commitStandSchema),
  samples: z.array(commitSampleSchema),
});

const rowErrorSchema = z.object({
  row_index: z.number(),
  errors: z.array(
    z.object({
      field: z.string(),
      id: z.string(),
      reason: z.string(),
    }),
  ),
});

export const draftsRoute: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", fastify.authenticate);
  const db = fastify.db;

  fastify.get(
    "/drafts/me",
    {
      schema: {
        tags: ["drafts"],
        response: {
          200: z.object({
            id: z.string(),
            owner_username: z.string(),
            payload: draftBodySchema,
            version: z.number(),
            updated_at: z.coerce.string(),
          }),
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const rows = await db
        .select()
        .from(AliquotDraft)
        .where(eq(AliquotDraft.owner_username, request.user.username))
        .limit(1);
      const draft = rows[0];
      if (!draft) {
        return reply.code(404).send({ error: "no_draft" });
      }
      return reply.code(200).send({
        id: draft.id,
        owner_username: draft.owner_username,
        payload: draft.payload as z.infer<typeof draftBodySchema>,
        version: draft.version,
        updated_at: draft.updated_at.toISOString(),
      });
    },
  );

  fastify.put(
    "/drafts/me",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["drafts"],
        body: putBodySchema,
        response: {
          200: z.object({
            id: z.string(),
            version: z.number(),
            updated_at: z.coerce.string(),
          }),
          409: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { payload, version } = request.body as z.infer<
        typeof putBodySchema
      >;
      const owner = request.user.username;

      const updated = await db
        .insert(AliquotDraft)
        .values({ owner_username: owner, payload, version: 1 })
        .onConflictDoUpdate({
          target: AliquotDraft.owner_username,
          set: {
            payload,
            version: sql`${AliquotDraft.version} + 1`,
            updated_at: new Date(),
          },
          setWhere: eq(AliquotDraft.version, version),
        })
        .returning({
          id: AliquotDraft.id,
          version: AliquotDraft.version,
          updated_at: AliquotDraft.updated_at,
        });

      const row = updated[0];
      if (!row) {
        return reply.code(409).send({ error: "version_conflict" });
      }
      return reply.code(200).send({
        id: row.id,
        version: row.version,
        updated_at: row.updated_at.toISOString(),
      });
    },
  );

  fastify.delete(
    "/drafts/me",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["drafts"],
        response: {
          204: z.null(),
          404: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const deleted = await db
        .delete(AliquotDraft)
        .where(eq(AliquotDraft.owner_username, request.user.username))
        .returning({ id: AliquotDraft.id });
      if (deleted.length === 0) {
        return reply.code(404).send({ error: "no_draft" });
      }
      return reply.code(204).send();
    },
  );

  fastify.post(
    "/drafts/me/commit",
    {
      preHandler: [requireRole("admin", "laborant")],
      schema: {
        tags: ["drafts"],
        body: commitBodySchema,
        response: {
          201: z.object({
            created: z.number(),
            stands_created: z.number(),
            samples: z.array(sampleWithComputedSchema),
            skipped: z.array(
              z.object({
                aliquot_number: z.string().nullable(),
                lvl: z.string().nullable(),
                project_id: z.string(),
                reason: z.string(),
                message: z.string(),
              }),
            ),
          }),
          404: z.object({ error: z.string() }),
          409: z.object({
            error: z.string(),
            barcodes: z.array(z.string()).optional(),
            details: z.array(rowErrorSchema).optional(),
          }),
          422: validationErrorResponse,
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const { version, stands, samples } = request.body as z.infer<
        typeof commitBodySchema
      >;
      try {
        const result = await commitDraft(db, request.log, {
          owner_username: request.user.username,
          version,
          stands,
          samples,
          actor: {
            username: request.user.username,
            role: request.user.role,
          },
        });
        return reply.code(201).send(result);
      } catch (err) {
        if (err instanceof DraftNotFoundError) {
          return reply.code(404).send({ error: "draft_not_found" });
        }
        if (err instanceof DraftVersionConflictError) {
          return reply.code(409).send({ error: "version_conflict" });
        }
        if (err instanceof StandBarcodeConflictError) {
          return reply
            .code(409)
            .send({ error: "stand_barcode_conflict", barcodes: err.barcodes });
        }
        if (err instanceof CellOccupiedError) {
          return reply
            .code(409)
            .send({ error: "cell_occupied", details: err.conflicts });
        }
        if (err instanceof DraftFkValidationError) {
          return reply.code(422).send(bulkFkValidationErrorBody(err.details));
        }
        throw err;
      }
    },
  );
};
