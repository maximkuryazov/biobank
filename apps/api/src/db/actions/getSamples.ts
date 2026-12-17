import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  like,
  lte,
  not,
  or,
  count,
  type SQL,
  sql,
} from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { withLoggerAction } from "../libs/withLoggerAction.js";
import { BiobankStorage } from "../schemas/BiobankStorage.js";
import { BiomaterialType } from "../schemas/BiomaterialType.js";
import { Location } from "../schemas/Location.js";
import { AliquotLock } from "../schemas/Locks.js";
import { Project } from "../schemas/Project.js";
import { Sample } from "../schemas/Sample.js";
import { Stand } from "../schemas/Stand.js";
import { Status } from "../schemas/Status.js";
import {
  sampleSelectFieldsWithNames,
  usageStatusExpr,
} from "./sampleSelectFields.js";

export type UsageStatusValue = "full" | "partial" | "depleted" | "unknown";

export interface GetSamplesFilters {
  project_id?: string;
  biomaterial_type_id?: string;
  status_id?: string;
  location_id?: string;
  stand_id?: string;
  biobank_storage_id?: string;
  aliquot_number?: string;
  aliquot_numbers?: string[];
  patient_number?: string;
  patient_numbers?: string[];
  lvl?: string;
  lvls?: string[];
  search?: string;
  visit_number?: string;
  created_after?: string;
  created_before?: string;
  volume_min?: number;
  volume_max?: number;
  usage_status?: UsageStatusValue | UsageStatusValue[];
  is_locked?: boolean;
  include_reserved?: boolean;
  include_deleted?: boolean;
  sort_by?: "created_at" | "updated_at" | "aliquot_number";
  sort_dir?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

export type SampleRow = typeof Sample.$inferSelect & {
  project_name: string | null;
  biomaterial_type_name: string | null;
  status_name: string | null;
  location_name: string | null;
  stand_barcode: string | null;
  stand_rows: number | null;
  stand_columns: number | null;
  biobank_storage_name: string | null;
  usage_status: UsageStatusValue;
  is_locked: boolean;
  lock_reason: string | null;
  locked_by: string | null;
};

export interface GetSamplesResult {
  data: SampleRow[];
  total: number;
  limit: number;
  offset: number;
}

const isLockedExpr = sql<boolean>`EXISTS (
  SELECT 1 FROM ${AliquotLock}
  WHERE ${AliquotLock.sample_id} = ${Sample.id}
     OR (${AliquotLock.project_id} = ${Sample.project_id} AND ${AliquotLock.sample_id} IS NULL AND ${AliquotLock.patient_number} IS NULL AND ${AliquotLock.biomaterial_type_id} IS NULL)
     OR (${AliquotLock.project_id} = ${Sample.project_id} AND ${AliquotLock.patient_number} = ${Sample.patient_number} AND ${AliquotLock.biomaterial_type_id} IS NULL)
     OR (${AliquotLock.project_id} = ${Sample.project_id} AND (${AliquotLock.patient_number} = ${Sample.patient_number} OR ${AliquotLock.patient_number} IS NULL) AND ${AliquotLock.biomaterial_type_id} = ${Sample.biomaterial_type_id})
)`;

const selectShape = {
  ...sampleSelectFieldsWithNames,
  is_locked: isLockedExpr.as("is_locked"),
  lock_reason: sql<string | null>`(
    SELECT ${AliquotLock.reason} FROM ${AliquotLock}
    WHERE ${AliquotLock.sample_id} = ${Sample.id}
       OR (${AliquotLock.project_id} = ${Sample.project_id} AND ${AliquotLock.sample_id} IS NULL AND ${AliquotLock.patient_number} IS NULL AND ${AliquotLock.biomaterial_type_id} IS NULL)
       OR (${AliquotLock.project_id} = ${Sample.project_id} AND ${AliquotLock.patient_number} = ${Sample.patient_number} AND ${AliquotLock.biomaterial_type_id} IS NULL)
       OR (${AliquotLock.project_id} = ${Sample.project_id} AND (${AliquotLock.patient_number} = ${Sample.patient_number} OR ${AliquotLock.patient_number} IS NULL) AND ${AliquotLock.biomaterial_type_id} = ${Sample.biomaterial_type_id})
    ORDER BY ${AliquotLock.created_at} DESC
    LIMIT 1
  )`.as("lock_reason"),
  locked_by: sql<string | null>`(
    SELECT ${AliquotLock.locked_by} FROM ${AliquotLock}
    WHERE ${AliquotLock.sample_id} = ${Sample.id}
       OR (${AliquotLock.project_id} = ${Sample.project_id} AND ${AliquotLock.sample_id} IS NULL AND ${AliquotLock.patient_number} IS NULL AND ${AliquotLock.biomaterial_type_id} IS NULL)
       OR (${AliquotLock.project_id} = ${Sample.project_id} AND ${AliquotLock.patient_number} = ${Sample.patient_number} AND ${AliquotLock.biomaterial_type_id} IS NULL)
       OR (${AliquotLock.project_id} = ${Sample.project_id} AND (${AliquotLock.patient_number} = ${Sample.patient_number} OR ${AliquotLock.patient_number} IS NULL) AND ${AliquotLock.biomaterial_type_id} = ${Sample.biomaterial_type_id})
    ORDER BY ${AliquotLock.created_at} DESC
    LIMIT 1
  )`.as("locked_by"),
};

export function buildSamplesWhere(
  filters: GetSamplesFilters,
): SQL | undefined {
  const conditions: SQL[] = [];
  if (filters.project_id)
    conditions.push(eq(Sample.project_id, filters.project_id));
  if (filters.biomaterial_type_id)
    conditions.push(
      eq(Sample.biomaterial_type_id, filters.biomaterial_type_id),
    );
  if (filters.status_id)
    conditions.push(eq(Sample.status_id, filters.status_id));
  if (filters.location_id)
    conditions.push(eq(Sample.location_id, filters.location_id));
  if (filters.stand_id) conditions.push(eq(Sample.stand_id, filters.stand_id));
  if (filters.biobank_storage_id)
    conditions.push(
      eq(Sample.biobank_storage_id, filters.biobank_storage_id),
    );
  if (filters.aliquot_number)
    conditions.push(
      like(Sample.aliquot_number, `%${filters.aliquot_number}%`),
    );
  if (filters.aliquot_numbers && filters.aliquot_numbers.length > 0) {
    const likeConditions = filters.aliquot_numbers.map((value) =>
      like(Sample.aliquot_number, `%${value}%`),
    );
    conditions.push(or(...likeConditions) as SQL);
  }
  if (filters.patient_number)
    conditions.push(
      like(Sample.patient_number, `%${filters.patient_number}%`),
    );
  if (filters.patient_numbers && filters.patient_numbers.length > 0) {
    const likeConditions = filters.patient_numbers.map((value) =>
      like(Sample.patient_number, `%${value}%`),
    );
    conditions.push(or(...likeConditions) as SQL);
  }
  if (filters.lvl) conditions.push(eq(Sample.lvl, filters.lvl));
  if (filters.lvls && filters.lvls.length > 0)
    conditions.push(inArray(Sample.lvl, filters.lvls));
  if (filters.search) {
    const term = `%${filters.search}%`;
    conditions.push(
      or(
        like(Sample.aliquot_number, term),
        like(Sample.lvl, term),
      ) as SQL,
    );
  }
  if (filters.visit_number)
    conditions.push(eq(Sample.visit_number, filters.visit_number));
  if (filters.created_after)
    conditions.push(gte(Sample.created_at, new Date(filters.created_after)));
  if (filters.created_before)
    conditions.push(lte(Sample.created_at, new Date(filters.created_before)));

  if (filters.volume_min !== undefined)
    conditions.push(gte(Sample.volume_remaining, filters.volume_min as any));
  if (filters.volume_max !== undefined)
    conditions.push(lte(Sample.volume_remaining, filters.volume_max as any));
  
  if (filters.usage_status) {
    const arr = Array.isArray(filters.usage_status)
      ? filters.usage_status
      : [filters.usage_status];
    if (arr.length > 0) {
      const list = sql.join(
        arr.map((s) => sql`${s}`),
        sql`, `,
      );
      conditions.push(sql`(${usageStatusExpr}) IN (${list})`);
    }
  }
  if (filters.is_locked !== undefined) {
    conditions.push(filters.is_locked ? isLockedExpr : not(isLockedExpr));
  }
  if (!filters.include_reserved) {
    conditions.push(eq(Sample.is_reserved, false));
  }
  if (!filters.include_deleted) {
    conditions.push(isNull(Sample.deleted_at));
  }
  return conditions.length > 0 ? and(...conditions) : undefined;
}

function buildOrderBy(filters: GetSamplesFilters): SQL {
  const dir = filters.sort_dir ?? "desc";
  const by = filters.sort_by ?? "created_at";
  const col =
    by === "aliquot_number"
      ? Sample.aliquot_number
      : by === "updated_at"
        ? Sample.updated_at
        : Sample.created_at;
  return dir === "asc" ? asc(col) : desc(col);
}

export const getSamples = withLoggerAction(
  "getSamples",
  async function getSamples(
    { db, logger }: DbActionDeps,
    filters: GetSamplesFilters = {},
  ): Promise<GetSamplesResult> {
    const limit = filters.limit ?? 100;
    const offset = filters.offset ?? 0;

    const whereClause = buildSamplesWhere(filters);

    const [totalResult] = await db
      .select({ count: count() })
      .from(Sample)
      .where(whereClause);
    const total = totalResult?.count ?? 0;

    logger.info({ filters, total }, "Fetching samples");

    const data = await db
      .select(selectShape)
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
      .limit(limit)
      .offset(offset)
      .orderBy(buildOrderBy(filters));

    return { data: data as SampleRow[], total, limit, offset };
  },
);