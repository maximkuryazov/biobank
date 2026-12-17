import { z } from "zod";
import { uuidSchema } from "./common.js";

export const usageStatusEnum = z.enum([
  "full",
  "partial",
  "depleted",
  "unknown",
]);

const MAX_BATCH_FILTER_VALUES = 500;

const commaSeparatedList = z
  .string()
  .optional()
  .transform((v) =>
    v
      ? v
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined,
  )
  .refine((values) => !values || values.length <= MAX_BATCH_FILTER_VALUES, {
    message: `Максимум ${MAX_BATCH_FILTER_VALUES} значений в списке`,
  });

export const samplesQuerySchema = z.object({
  project_id: uuidSchema.optional(),
  biomaterial_type_id: uuidSchema.optional(),
  status_id: uuidSchema.optional(),
  location_id: uuidSchema.optional(),
  stand_id: uuidSchema.optional(),
  biobank_storage_id: uuidSchema.optional(),
  aliquot_number: z.string().optional(),
  aliquot_numbers: commaSeparatedList,
  patient_number: z.string().optional(),
  patient_numbers: commaSeparatedList,
  lvl: z.string().optional(),
  lvls: commaSeparatedList,
  search: z.string().optional(),
  visit_number: z.string().optional(),
  created_after: z.string().datetime().optional(),
  created_before: z.string().datetime().optional(),
  volume_min: z.coerce.number().min(0).optional(),
  volume_max: z.coerce.number().min(0).optional(),
  usage_status: z.union([usageStatusEnum, z.array(usageStatusEnum)]).optional(),
  is_locked: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
  include_reserved: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  include_deleted: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  sort_by: z
    .enum(["created_at", "updated_at", "aliquot_number"])
    .optional()
    .default("created_at"),
  sort_dir: z.enum(["asc", "desc"]).optional().default("desc"),
  limit: z.coerce.number().int().min(1).max(1000).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

export const samplesExportQuerySchema = samplesQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(50000).optional().default(10000),
});

export type SamplesQuery = z.infer<typeof samplesQuerySchema>;
export type SamplesExportQuery = z.infer<typeof samplesExportQuerySchema>;
