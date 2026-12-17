import type { AliquotEntry, Stand } from "@/hooks/useAliquotForm";
import { ApiError } from "@/lib/api/client";
import type {
  CommitSample,
  CommitStand,
} from "@/lib/api/drafts";
import type { CreateSample } from "@/lib/api/samples";
import type { SaveSummaryChangedAliquot } from "../components/SaveSummaryDialog";
import { isReservedAliquot } from "./reservedCell";

interface BuildCommitPayloadOptions {
  selectedProject: string;
  defaultStatusId: string;
  registryBarcodes: Set<string>;
}

export function buildCommitPayload(
  stands: Stand[],
  { selectedProject, defaultStatusId, registryBarcodes }: BuildCommitPayloadOptions,
): { standsToCreate: CommitStand[]; samplesToSave: CommitSample[] } {
  const standsToCreate: CommitStand[] = stands
    .filter((s) => !registryBarcodes.has(s.barcode))
    .filter(
      (s): s is Stand & { standTypeId: string } => s.standTypeId !== null,
    )
    .map((s) => ({
      barcode: s.barcode,
      stand_type_id: s.standTypeId,
      capacity: s.rows * s.columns,
      rows: s.rows,
      columns: s.columns,
    }));

  const samplesToSave: CommitSample[] = stands.flatMap((stand) =>
    stand.aliquots
      .filter(
        (a) =>
          a.placed &&
          !a.existing &&
          (isReservedAliquot(a.manufacturer_code) ||
            !!a.manufacturer_code.trim() ||
            !!a.lvl.trim()),
      )
      .filter(
        (a) => !isReservedAliquot(a.manufacturer_code) || !!a.coordinate,
      )
      .map<CommitSample>((aliquot) => {
        const reserved = isReservedAliquot(aliquot.manufacturer_code);
        const standBatch = stand.batch;
        return {
          project_id: selectedProject,
          status_id: defaultStatusId,
          biomaterial_type_id: reserved
            ? undefined
            : aliquot.biomaterial_type_id ||
              standBatch.biomaterial_type_id,
          stand_barcode: stand.barcode,
          location_id:
            aliquot.location_id || standBatch.location_id || undefined,
          biobank_storage_id:
            aliquot.biobank_storage_id ||
            standBatch.biobank_storage_id ||
            undefined,
          aliquot_number: aliquot.manufacturer_code || undefined,
          lvl: aliquot.lvl || undefined,
          rack_position: aliquot.coordinate || undefined,
          cell: aliquot.cell || standBatch.cell || undefined,
          shelf: aliquot.shelf || standBatch.shelf || undefined,
          rack: aliquot.rack || standBatch.rack || undefined,
          temperature:
            aliquot.temperature != null
              ? aliquot.temperature
              : standBatch.temperature
                ? Number(standBatch.temperature)
                : undefined,
          purpose: stand.purpose || undefined,
          comment: aliquot.comment || undefined,
          is_reserved: reserved,
        };
      }),
  );

  return { standsToCreate, samplesToSave };
}

export function buildChangedAliquots(
  stand: Stand,
  biomaterialNameById: Map<string, string>,
): SaveSummaryChangedAliquot[] {
  const result: SaveSummaryChangedAliquot[] = [];
  for (const a of stand.aliquots) {
    if (!a.existing || !a.modified || !a.original) continue;
    const changes: SaveSummaryChangedAliquot["changes"] = [];
    if (a.lvl !== a.original.lvl) {
      changes.push({ fieldLabel: "ЛВЛ", before: a.original.lvl || "—", after: a.lvl || "—" });
    }
    if (a.manufacturer_code !== a.original.manufacturer_code) {
      changes.push({
        fieldLabel: "ЦСП",
        before: a.original.manufacturer_code || "—",
        after: a.manufacturer_code || "—",
      });
    }
    if (a.biomaterial_type_id !== a.original.biomaterial_type_id) {
      changes.push({
        fieldLabel: "Биоматериал",
        before: biomaterialNameById.get(a.original.biomaterial_type_id) || "—",
        after: biomaterialNameById.get(a.biomaterial_type_id) || "—",
      });
    }
    if ((a.comment ?? "") !== a.original.comment) {
      changes.push({
        fieldLabel: "Комментарий",
        before: a.original.comment || "—",
        after: a.comment || "—",
      });
    }
    if (changes.length > 0) {
      result.push({ coordinate: a.coordinate, changes });
    }
  }
  return result;
}

export function buildChangedSamplePatches(
  stands: Stand[],
): Array<{ id: string; data: Partial<CreateSample> }> {
  const result: Array<{ id: string; data: Partial<CreateSample> }> = [];
  for (const stand of stands) {
    const purposeChanged =
      (stand.purpose ?? "") !== (stand.originalPurpose ?? "");
    for (const a of stand.aliquots) {
      if (!a.existing || !a.modified || !a.original || !a.dbId) continue;
      const data = buildPatchData(a);
      if (purposeChanged) {
        data.purpose = stand.purpose ?? "";
      }
      if (Object.keys(data).length > 0) {
        result.push({ id: a.dbId, data });
      }
    }
  }
  return result;
}

function buildPatchData(a: AliquotEntry): Partial<CreateSample> {
  if (!a.original) return {};
  const data: Partial<CreateSample> = {};
  if (a.lvl !== a.original.lvl && a.lvl) data.lvl = a.lvl;
  if (a.manufacturer_code !== a.original.manufacturer_code && a.manufacturer_code) {
    data.aliquot_number = a.manufacturer_code;
  }
  if (a.biomaterial_type_id !== a.original.biomaterial_type_id && a.biomaterial_type_id) {
    data.biomaterial_type_id = a.biomaterial_type_id;
  }
  if ((a.comment ?? "") !== a.original.comment) {
    data.comment = a.comment ?? "";
  }
  return data;
}

export interface CommitCellConflict {
  row_index: number;
  errors: Array<{ field: string; id: string; reason: string }>;
}

export interface CommitErrorInfo {
  code:
    | "version_conflict"
    | "stand_barcode_conflict"
    | "cell_occupied"
    | "fk_validation_failed"
    | "other";
  message: string;
  barcodes?: string[];
  cellConflicts?: CommitCellConflict[];
}

export function parseCommitError(error: unknown): CommitErrorInfo {
  if (!(error instanceof ApiError)) {
    return {
      code: "other",
      message: error instanceof Error ? error.message : "Ошибка при сохранении",
    };
  }

  if (error.status === 422) {
    return { code: "fk_validation_failed", message: error.message };
  }

  const body = error.body;
  const code =
    body && typeof body === "object" && "error" in body
      ? (body as { error: unknown }).error
      : undefined;

  if (code === "version_conflict" || code === "draft_not_found") {
    return {
      code: "version_conflict",
      message: "Черновик изменён в другом месте — обновите страницу",
    };
  }

  if (code === "stand_barcode_conflict") {
    const barcodes = (body as { barcodes?: string[] }).barcodes;
    return {
      code: "stand_barcode_conflict",
      message: "Один из штативов уже зарегистрирован под этим штрихкодом",
      barcodes,
    };
  }

  if (code === "cell_occupied") {
    const cellConflicts = (body as { details?: CommitCellConflict[] }).details;
    return {
      code: "cell_occupied",
      message: "Одна из ячеек уже занята в базе",
      cellConflicts,
    };
  }

  return { code: "other", message: error.message || "Не удалось сохранить" };
}
