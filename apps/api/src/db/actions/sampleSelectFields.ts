import { getTableColumns, sql } from "drizzle-orm";
import { BiobankStorage } from "../schemas/BiobankStorage.js";
import { BiomaterialType } from "../schemas/BiomaterialType.js";
import { Location } from "../schemas/Location.js";
import { Project } from "../schemas/Project.js";
import { Sample } from "../schemas/Sample.js";
import { Stand } from "../schemas/Stand.js";
import { Status } from "../schemas/Status.js";

export const usageStatusExpr = sql<"full" | "partial" | "depleted" | "unknown">`
  CASE
    WHEN ${Sample.volume_remaining} IS NULL OR ${Sample.volume_initial} IS NULL THEN 'unknown'
    WHEN ${Sample.volume_remaining}::numeric = 0 THEN 'depleted'
    WHEN ${Sample.volume_remaining}::numeric = ${Sample.volume_initial}::numeric THEN 'full'
    ELSE 'partial'
  END
`;

export const usageStatusSql = usageStatusExpr.as("usage_status");

const sampleColumns = getTableColumns(Sample);

export const sampleSelectFields = {
  ...sampleColumns,
  usage_status: usageStatusSql,
};

export const sampleSelectFieldsWithNames = {
  ...sampleColumns,
  project_name: Project.campaign,
  biomaterial_type_name: BiomaterialType.name,
  status_name: Status.name,
  location_name: Location.name,
  stand_barcode: Stand.barcode,
  stand_rows: Stand.rows,
  stand_columns: Stand.columns,
  stand_capacity: Stand.capacity,
  biobank_storage_name: BiobankStorage.name,
  usage_status: usageStatusSql,
};
