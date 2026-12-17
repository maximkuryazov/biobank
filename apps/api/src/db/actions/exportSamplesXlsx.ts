import { eq, inArray } from "drizzle-orm";
import * as XLSX from "xlsx";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { BiobankStorage } from "../schemas/BiobankStorage.js";
import { BiomaterialType } from "../schemas/BiomaterialType.js";
import { Location } from "../schemas/Location.js";
import { Project } from "../schemas/Project.js";
import { Sample } from "../schemas/Sample.js";
import { Stand } from "../schemas/Stand.js";
import { logAction } from "./logAction.js";
import { sampleSelectFieldsWithNames } from "./sampleSelectFields.js";

export type ExportSamplesXlsxInput = {
  sample_ids: string[];
  sheet_name: string;
  username: string;
  role: string;
};

function toRow(row: {
  aliquot_number: string;
  patient_number: string | null;
  biomaterial_type_name: string | null;
  project_name: string | null;
  location_name: string | null;
  biobank_storage_name: string | null;
  rack: string | null;
  shelf: string | null;
  cell: string | null;
  stand_barcode: string | null;
  rack_position: string | null;
  lvl: string | null;
}): Record<string, string> {
  return {
    ШК: row.aliquot_number,
    Пациент: row.patient_number ?? "",
    Тип: row.biomaterial_type_name ?? "",
    Проект: row.project_name ?? "",
    Лаборатория: row.location_name ?? "",
    Морозильник: row.biobank_storage_name ?? "",
    Рэк: row.rack ?? "",
    Полка: row.shelf ?? "",
    Ячейка: row.cell ?? "",
    Штатив: row.stand_barcode ?? "",
    Позиция: row.rack_position ?? "",
    "LV-код": row.lvl ?? "",
  };
}

export async function exportSamplesXlsx(
  deps: DbActionDeps,
  input: ExportSamplesXlsxInput,
): Promise<Buffer> {
  const rows =
    input.sample_ids.length > 0
      ? await deps.db
          .select(sampleSelectFieldsWithNames)
          .from(Sample)
          .leftJoin(Project, eq(Sample.project_id, Project.id))
          .leftJoin(
            BiomaterialType,
            eq(Sample.biomaterial_type_id, BiomaterialType.id),
          )
          .leftJoin(Location, eq(Sample.location_id, Location.id))
          .leftJoin(Stand, eq(Sample.stand_id, Stand.id))
          .leftJoin(
            BiobankStorage,
            eq(Sample.biobank_storage_id, BiobankStorage.id),
          )
          .where(inArray(Sample.id, input.sample_ids))
      : [];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows.map(toRow));
  XLSX.utils.book_append_sheet(wb, ws, input.sheet_name);
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  await logAction(deps, {
    entity_type: "sample",
    entity_id: null,
    action: "samples_exported",
    username: input.username,
    role: input.role,
    details: { row_count: rows.length, sample_ids_count: input.sample_ids.length },
  });

  return buffer;
}
