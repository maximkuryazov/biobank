import { Worker } from "node:worker_threads";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { CellValue, Row } from "exceljs";
import ExcelJS from "exceljs";
import type { FastifyBaseLogger } from "fastify";
import {
  type DuplicateLocation,
  type DuplicateLocationLookupResult,
  findSampleImportDuplicateLocations,
} from "../db/actions/findSampleImportDuplicateLocations.js";
import { getSampleImportReferences } from "../db/actions/getSampleImportReferences.js";
import {
  type BulkSampleInput,
  type BulkSkippedEntry,
  type BulkTx,
  insertSamplesBulk,
} from "../db/actions/insertSamplesBulk.js";
import { recalcStandCurrentCount } from "../db/actions/recalcStandCurrentCount.js";
import {
  appendSampleImportErrors,
  claimNextSampleImportJob,
  completeSampleImportJob,
  failSampleImportJob,
  getSampleImportErrors,
  requeueInterruptedSampleImports,
  setSampleImportJobTotal,
  updateSampleImportJobProgress,
} from "../db/actions/sampleImportJobs.js";
import type { Database } from "../db/Database.js";
import type { SampleImportErrorInsert } from "../db/schemas/SampleImportJob.js";

type Db = NodePgDatabase<typeof Database>;

const BATCH_SIZE = 500;
const POLL_INTERVAL_MS = 1000;
const MAX_IMPORT_ROWS = 250_000;
const THREAD_MAX_OLD_GENERATION_SIZE_MB = 1024;
const THREAD_TASK_TIMEOUT_MS = 300_000;

export const SAMPLE_IMPORT_COLUMNS = [
  { key: "project", label: "Проект" },
  {
    key: "biomaterial_type",
    label: "Тип образца",
  },
  {
    key: "patient_number",
    label:
      "Номер пациента",
  },
  {
    key: "visit_number",
    label:
      "Номер визита",
  },
  {
    key: "lvl",
    label:
      "lv-код криопробирки",
  },
  {
    key: "aliquot_number",
    label: "№ аликвоты",
  },
  {
    key: "rack_position",
    label:
      "Позиция в штативе",
  },
  { key: "stand", label: "№ штатива" },
  {
    key: "stand_status",
    label:
      "Статус штатива",
  },
  { key: "cell", label: "Ячейка" },
  { key: "shelf", label: "Полка" },
  { key: "rack", label: "Рэк" },
  {
    key: "biobank_storage",
    label:
      "Биобанк (хранилище)",
  },
  {
    key: "temperature",
    label:
      "Температурный режим",
  },
  { key: "location", label: "Локация" },
  {
    key: "purpose",
    label: "Назначение",
  },
  {
    key: "comment",
    label: "Комментарий",
  },
] as const;

export const SAMPLE_IMPORT_ERROR_COLUMN =
  "Причина ошибки";

export type SampleImportRow = {
  rowNumber: number;
  data: Record<string, string>;
};

type PreparedRow = {
  source: SampleImportRow;
  sample: BulkSampleInput;
};

function normalize(value: string | null | undefined): string {
  return value?.trim().toLocaleLowerCase() ?? "";
}

function stringifyCell(value: CellValue): string {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    return value.toLocaleString("en-US", {
      useGrouping: false,
      maximumSignificantDigits: 21,
    });
  }
  if (value && typeof value === "object") {
    if ("richText" in value) {
      return value.richText
        .map((part) => part.text)
        .join("")
        .trim();
    }
    if ("formula" in value || "sharedFormula" in value) {
      return stringifyCell(value.result ?? "");
    }
    if ("text" in value) {
      return value.text.trim();
    }
    if ("error" in value) return "";
  }
  return value?.toString().trim() ?? "";
}

function cellText(row: Row, column: number | undefined): string {
  if (column === undefined) return "";
  return stringifyCell(row.getCell(column).value);
}

function asExceljsBuffer(source: Buffer): ArrayBuffer {
  return source as unknown as ArrayBuffer;
}

export async function parseSampleImportWorkbook(
  source: Buffer,
): Promise<SampleImportRow[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(asExceljsBuffer(source));
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new Error("Excel workbook has no sheets");

  const indexes = new Map<string, number>();
  worksheet.getRow(1).eachCell({ includeEmpty: true }, (cell, colNumber) => {
    const header = stringifyCell(cell.value);
    if (header) indexes.set(header, colNumber);
  });

  const rows: SampleImportRow[] = [];
  worksheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const data = Object.fromEntries(
      SAMPLE_IMPORT_COLUMNS.map((column) => [
        column.key,
        cellText(row, indexes.get(column.label)),
      ]),
    );
    if (Object.values(data).some(Boolean)) rows.push({ rowNumber, data });
  });

  return rows.sort((a, b) => a.rowNumber - b.rowNumber);
}

export async function buildSampleImportResultWorkbook(
  source: Buffer,
  statusByRow: ReadonlyMap<number, string>,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(asExceljsBuffer(source));
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new Error("Excel workbook has no sheets");

  let existingErrorColumn: number | undefined;
  let lastHeaderColumn = 0;
  worksheet.getRow(1).eachCell({ includeEmpty: true }, (cell, colNumber) => {
    const value = stringifyCell(cell.value);
    if (!value) return;
    if (value === SAMPLE_IMPORT_ERROR_COLUMN) {
      existingErrorColumn = colNumber;
      return;
    }
    lastHeaderColumn = colNumber;
  });

  const resultColumn = lastHeaderColumn + 1;
  if (
    existingErrorColumn !== undefined &&
    existingErrorColumn !== resultColumn
  ) {
    worksheet.eachRow({ includeEmpty: true }, (row) => {
      row.getCell(existingErrorColumn as number).value = null;
    });
  }

  worksheet.getRow(1).getCell(resultColumn).value = SAMPLE_IMPORT_ERROR_COLUMN;
  worksheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    row.getCell(resultColumn).value = statusByRow.get(rowNumber) ?? "";
  });

  worksheet.getColumn(resultColumn).width = 60;

  const buffer = await workbook.xlsx.writeBuffer();
  return buffer as unknown as Buffer;
}

function addReason(
  reasonsByRow: Map<number, Set<string>>,
  rowNumber: number,
  reason: string,
) {
  const reasons = reasonsByRow.get(rowNumber) ?? new Set<string>();
  reasons.add(reason);
  reasonsByRow.set(rowNumber, reasons);
}

function addGlobalDuplicateErrors(
  rows: SampleImportRow[],
  duplicateReasonsByRow: Map<number, Set<string>>,
) {
  const aliquots = new Map<string, SampleImportRow[]>();
  const cells = new Map<string, SampleImportRow[]>();
  const lvls = new Map<string, SampleImportRow[]>();

  for (const row of rows) {
    const project = normalize(row.data.project);
    const aliquot = normalize(row.data.aliquot_number);
    if (project && aliquot) {
      const key = `${project}::${aliquot}`;
      const duplicates = aliquots.get(key);
      if (duplicates) duplicates.push(row);
      else aliquots.set(key, [row]);
    }

    const stand = normalize(row.data.stand);
    const position = normalize(row.data.rack_position);
    if (stand && position) {
      const key = `${stand}::${position}`;
      const duplicates = cells.get(key);
      if (duplicates) duplicates.push(row);
      else cells.set(key, [row]);
    }

    const lvl = normalize(row.data.lvl);
    if (lvl) {
      const duplicates = lvls.get(lvl);
      if (duplicates) duplicates.push(row);
      else lvls.set(lvl, [row]);
    }
  }

  for (const duplicates of aliquots.values()) {
    if (duplicates.length < 2) continue;
    for (const row of duplicates) {
      addReason(
        duplicateReasonsByRow,
        row.rowNumber,
        "Номер аликвоты уже встречается в этом файле для этого проекта",
      );
    }
  }

  for (const duplicates of cells.values()) {
    if (duplicates.length < 2) continue;
    for (const row of duplicates) {
      addReason(
        duplicateReasonsByRow,
        row.rowNumber,
        "Ячейка штатива уже используется в этом файле",
      );
    }
  }

  for (const duplicates of lvls.values()) {
    if (duplicates.length < 2) continue;
    for (const row of duplicates) {
      addReason(
        duplicateReasonsByRow,
        row.rowNumber,
        "lv-код повторяется в этом файле",
      );
    }
  }
}

function formatSkipReason(skipped: BulkSkippedEntry): string {
  switch (skipped.reason) {
    case "already_exists_in_db":
      return "Образец с таким номером аликвоты уже существует в проекте";
    case "lvl_duplicate_in_request":
      return "lv-код повторяется в импортируемом файле";
    case "lvl_already_exists":
      return "Образец с таким lv-кодом уже существует";
    case "race_condition":
      return "Данные были изменены другим пользователем во время импорта";
    default:
      return skipped.message;
  }
}

const DUPLICATE_SKIP_REASONS = new Set([
  "already_exists_in_db",
  "lvl_already_exists",
  "lvl_duplicate_in_request",
  "unique_violation",
]);

function formatDuplicateLocation(
  location: DuplicateLocation | undefined,
): string {
  if (!location?.stand_barcode) return "";
  if (!location.rack_position) return ` (штатив ${location.stand_barcode})`;
  return ` (штатив ${location.stand_barcode}, ячейка ${location.rack_position})`;
}

function formatDuplicateSkipReason(
  skipped: BulkSkippedEntry,
  locations: DuplicateLocationLookupResult,
): string {
  const base = formatSkipReason(skipped);
  if (skipped.reason === "already_exists_in_db" && skipped.aliquot_number) {
    const location = locations.byAliquot.get(
      `${skipped.project_id}::${skipped.aliquot_number}`,
    );
    return `${base}${formatDuplicateLocation(location)}`;
  }
  if (skipped.reason === "lvl_already_exists" && skipped.lvl) {
    const location = locations.byLvl.get(skipped.lvl);
    return `${base}${formatDuplicateLocation(location)}`;
  }
  return base;
}

function classifySkipped(
  skipped: BulkSkippedEntry[],
  prepared: PreparedRow[],
  locations: DuplicateLocationLookupResult,
  duplicateReasonsByRow: Map<number, Set<string>>,
  errorReasonsByRow: Map<number, Set<string>>,
) {
  for (const entry of skipped) {
    if (entry.row_index === undefined) continue;
    const source = prepared[entry.row_index]?.source;
    if (!source) continue;
    if (DUPLICATE_SKIP_REASONS.has(entry.reason)) {
      addReason(
        duplicateReasonsByRow,
        source.rowNumber,
        formatDuplicateSkipReason(entry, locations),
      );
    } else {
      addReason(errorReasonsByRow, source.rowNumber, formatSkipReason(entry));
    }
  }
}

function buildDuplicateLocationLookupInput(skipped: BulkSkippedEntry[]) {
  return {
    aliquotKeys: skipped
      .filter(
        (entry) =>
          entry.reason === "already_exists_in_db" && entry.aliquot_number,
      )
      .map((entry) => ({
        project_id: entry.project_id,
        aliquot_number: entry.aliquot_number as string,
      })),
    lvlValues: skipped
      .filter((entry) => entry.reason === "lvl_already_exists" && entry.lvl)
      .map((entry) => entry.lvl as string),
  };
}

function buildErrorRows(
  batch: SampleImportRow[],
  jobId: string,
  errorReasonsByRow: Map<number, Set<string>>,
  duplicateReasonsByRow: Map<number, Set<string>>,
): SampleImportErrorInsert[] {
  const rows: SampleImportErrorInsert[] = [];
  for (const source of batch) {
    const errorReasons = errorReasonsByRow.get(source.rowNumber);
    if (errorReasons && errorReasons.size > 0) {
      rows.push({
        job_id: jobId,
        row_number: source.rowNumber,
        row_data: source.data,
        reason: [...errorReasons].join("; "),
        kind: "error",
      });
      continue;
    }
    const duplicateReasons = duplicateReasonsByRow.get(source.rowNumber);
    if (duplicateReasons && duplicateReasons.size > 0) {
      rows.push({
        job_id: jobId,
        row_number: source.rowNumber,
        row_data: source.data,
        reason: [...duplicateReasons].join("; "),
        kind: "duplicate",
      });
    }
  }
  return rows;
}

type BatchCounters = {
  processedRows: number;
  importedRows: number;
  duplicateRows: number;
  failedRows: number;
};

async function persistBatchOutcome(
  tx: BulkTx,
  jobId: string,
  batch: SampleImportRow[],
  offset: number,
  errorReasonsByRow: Map<number, Set<string>>,
  duplicateReasonsByRow: Map<number, Set<string>>,
  counters: BatchCounters,
  batchImportedCount: number,
): Promise<BatchCounters> {
  const errorRows = buildErrorRows(
    batch,
    jobId,
    errorReasonsByRow,
    duplicateReasonsByRow,
  );
  const next: BatchCounters = {
    processedRows: offset + batch.length,
    importedRows: counters.importedRows + batchImportedCount,
    duplicateRows:
      counters.duplicateRows +
      errorRows.filter((row) => row.kind === "duplicate").length,
    failedRows:
      counters.failedRows +
      errorRows.filter((row) => row.kind === "error").length,
  };

  await appendSampleImportErrors(tx, errorRows);
  await updateSampleImportJobProgress(tx, jobId, {
    processed_rows: next.processedRows,
    imported_rows: next.importedRows,
    duplicate_rows: next.duplicateRows,
    failed_rows: next.failedRows,
  });

  return next;
}

async function processJob(
  db: Db,
  logger: FastifyBaseLogger,
  job: NonNullable<Awaited<ReturnType<typeof claimNextSampleImportJob>>>,
) {
  if (!job.source_file) throw new Error("Import source file is missing");

  const rows = await parseInThread(job.source_file);
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new Error(
      `Файл содержит ${rows.length} строк, максимум ${MAX_IMPORT_ROWS}`,
    );
  }
  await setSampleImportJobTotal(db, job.id, rows.length);

  const references = await getSampleImportReferences(db);
  const projectByName = new Map(
    references.projects.map((item) => [normalize(item.campaign), item.id]),
  );
  const biomaterialByName = new Map(
    references.biomaterials.map((item) => [normalize(item.name), item.id]),
  );
  const locationByName = new Map(
    references.locations.map((item) => [normalize(item.name), item.id]),
  );
  const storageByName = new Map(
    references.storages.map((item) => [normalize(item.name), item.id]),
  );
  const standByBarcode = new Map(
    references.stands.map((item) => [normalize(item.barcode), item]),
  );
  const stored = references.statuses.find((item) => item.name === "stored");
  const fallback = references.statuses.find((item) => !item.is_terminal);
  const defaultStatusId =
    stored?.id ?? fallback?.id ?? references.statuses[0]?.id;
  if (!defaultStatusId) {
    throw new Error("Default sample status is not configured");
  }

  const duplicateReasonsByRow = new Map<number, Set<string>>();
  const errorReasonsByRow = new Map<number, Set<string>>();
  addGlobalDuplicateErrors(rows, duplicateReasonsByRow);

  let processedRows = job.processed_rows;
  let importedRows = job.imported_rows;
  let duplicateRows = job.duplicate_rows;
  let failedRows = job.failed_rows;

  for (
    let offset = job.processed_rows;
    offset < rows.length;
    offset += BATCH_SIZE
  ) {
    const batch = rows.slice(offset, offset + BATCH_SIZE);
    const prepared: PreparedRow[] = [];

    for (const source of batch) {
      const { data } = source;
      const projectId = projectByName.get(normalize(data.project));
      const biomaterialId = biomaterialByName.get(
        normalize(data.biomaterial_type),
      );
      const locationId = data.location
        ? locationByName.get(normalize(data.location))
        : undefined;
      const storageId = data.biobank_storage
        ? storageByName.get(normalize(data.biobank_storage))
        : undefined;
      const stand = data.stand
        ? standByBarcode.get(normalize(data.stand))
        : undefined;

      if (!data.project) {
        addReason(errorReasonsByRow, source.rowNumber, "Проект обязателен");
      } else if (!projectId) {
        addReason(
          errorReasonsByRow,
          source.rowNumber,
          `Проект «${data.project}» не найден`,
        );
      }
      if (!data.biomaterial_type) {
        addReason(
          errorReasonsByRow,
          source.rowNumber,
          "Тип образца обязателен",
        );
      } else if (!biomaterialId) {
        addReason(
          errorReasonsByRow,
          source.rowNumber,
          `Тип образца «${data.biomaterial_type}» не найден`,
        );
      }
      if (data.rack_position) {
        const isValidPosition = /^[A-Za-z]\d{1,2}$/.test(data.rack_position);
        
        if (!isValidPosition) {
          addReason(
            errorReasonsByRow,
            source.rowNumber,
            `Неверный формат позиции: «${data.rack_position}». Должна быть одна английская буква и 1-2 цифры (например, A1, B12)`
          );
        }
      }
      if (data.aliquot_number) {
        const isValidAliquot = /^\d{12}$/.test(data.aliquot_number);
        
        if (!isValidAliquot) {
          addReason(
            errorReasonsByRow,
            source.rowNumber,
            `Неверный формат номера аликвоты: «${data.aliquot_number}». Должно быть строго 12 цифр`
          );
        }
      }
      if (!data.aliquot_number && !data.lvl) {
        addReason(
          errorReasonsByRow,
          source.rowNumber,
          "Нужен хотя бы один код: № аликвоты или lv-код",
        );
      }
      if (data.lvl) {
        const isValidLvlFormat = /^(LV\d{10}|LVL\d{9}|\d{8,14})$/.test(data.lvl);
        
        if (!isValidLvlFormat) {
          addReason(
            errorReasonsByRow,
            source.rowNumber,
            `Неверный формат lv-кода: «${data.lvl}». Допустимы: LV+10 цифр, LVL+9 цифр или штрихкод (8-14 цифр)`
          );
        }
      }
      if (data.location && !locationId) {
        addReason(
          errorReasonsByRow,
          source.rowNumber,
          `Локация «${data.location}» не найдена`,
        );
      }
      if (data.stand) {
        const isValidStandFormat = /^LVL\d{9}$/.test(data.stand);
        
        if (!isValidStandFormat) {
          addReason(
            errorReasonsByRow,
            source.rowNumber,
            `Неверный формат номера штатива: «${data.stand}». Должно быть строго LVL и 9 цифр`
          );
        }
      }
      if (data.biobank_storage && !storageId) {
        addReason(
          errorReasonsByRow,
          source.rowNumber,
          `Хранилище «${data.biobank_storage}» не найдено`,
        );
      }
      if (data.stand && !stand) {
        addReason(
          errorReasonsByRow,
          source.rowNumber,
          `Штатив «${data.stand}» не найден`,
        );
      } else if (
        stand &&
        (stand.stand_status === "full" || stand.stand_status === "sealed")
      ) {
        addReason(
          errorReasonsByRow,
          source.rowNumber,
          "Штатив не принимает новые образцы",
        );
      }
      if (data.temperature && Number.isNaN(Number(data.temperature))) {
        addReason(
          errorReasonsByRow,
          source.rowNumber,
          "Температура должна быть числом",
        );
      }

      if (
        errorReasonsByRow.has(source.rowNumber) ||
        duplicateReasonsByRow.has(source.rowNumber)
      ) {
        continue;
      }
      if (!projectId || !biomaterialId) continue;

      prepared.push({
        source,
        sample: {
          project_id: projectId,
          status_id: defaultStatusId,
          biomaterial_type_id: biomaterialId,
          location_id: locationId ?? stand?.location_id ?? undefined,
          stand_id: stand?.id,
          biobank_storage_id:
            storageId ?? stand?.biobank_storage_id ?? undefined,
          aliquot_number: data.aliquot_number || undefined,
          patient_number: data.patient_number || undefined,
          visit_number: data.visit_number || undefined,
          lvl: data.lvl || undefined,
          rack_position: data.rack_position || undefined,
          shelf: data.shelf || undefined,
          rack: data.rack || undefined,
          cell: data.cell || undefined,
          temperature: data.temperature ? Number(data.temperature) : undefined,
          stand_status: data.stand_status || undefined,
          purpose: data.purpose || undefined,
          comment: data.comment || undefined,
        },
      });
    }

    const counters = {
      processedRows,
      importedRows,
      duplicateRows,
      failedRows,
    };

    try {
      const outcome = await db.transaction(async (tx: BulkTx) => {
        let batchImportedCount = 0;
        if (prepared.length > 0) {
          const result = await insertSamplesBulk(tx, logger, {
            samples: prepared.map((item) => item.sample),
            actor: {
              username: job.owner_username,
              role: job.owner_role,
            },
            skipCellConflicts: true,
          });
          await recalcStandCurrentCount(
            tx,
            result.inserted.map((sample) => sample.stand_id),
          );
          batchImportedCount = result.inserted.length;

          const locations = await findSampleImportDuplicateLocations(
            tx,
            buildDuplicateLocationLookupInput(result.skipped),
          );
          classifySkipped(
            result.skipped,
            prepared,
            locations,
            duplicateReasonsByRow,
            errorReasonsByRow,
          );
        }

        return persistBatchOutcome(
          tx,
          job.id,
          batch,
          offset,
          errorReasonsByRow,
          duplicateReasonsByRow,
          counters,
          batchImportedCount,
        );
      });

      processedRows = outcome.processedRows;
      importedRows = outcome.importedRows;
      duplicateRows = outcome.duplicateRows;
      failedRows = outcome.failedRows;
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : "Sample import batch failed";
      for (const source of prepared) {
        addReason(errorReasonsByRow, source.source.rowNumber, reason);
      }

      const outcome = await db.transaction((tx: BulkTx) =>
        persistBatchOutcome(
          tx,
          job.id,
          batch,
          offset,
          errorReasonsByRow,
          duplicateReasonsByRow,
          counters,
          0,
        ),
      );

      processedRows = outcome.processedRows;
      importedRows = outcome.importedRows;
      duplicateRows = outcome.duplicateRows;
      failedRows = outcome.failedRows;
    }

    await new Promise<void>((resolve) => setImmediate(resolve));
  }

  const statusByRow = new Map<number, string>();
  if (duplicateRows + failedRows > 0) {
    const persistedErrors = await getSampleImportErrors(db, job.id);
    for (const persisted of persistedErrors) {
      statusByRow.set(
        persisted.row_number,
        persisted.kind === "duplicate"
          ? `Дубликат: ${persisted.reason}`
          : persisted.reason,
      );
    }
  }
  const resultFile =
    statusByRow.size > 0
      ? await buildInThread(job.source_file, statusByRow)
      : null;
  await completeSampleImportJob(db, job.id, {
    processed_rows: processedRows,
    imported_rows: importedRows,
    duplicate_rows: duplicateRows,
    failed_rows: failedRows,
    result_file: resultFile,
  });
}

export async function startSampleImportWorker(
  db: Db,
  logger: FastifyBaseLogger,
): Promise<() => Promise<void>> {
  let stopped = false;
  let running = false;
  let timer: NodeJS.Timeout | undefined;

  await requeueInterruptedSampleImports(db);

  const tick = async () => {
    if (stopped || running) return;
    running = true;
    try {
      const job = await claimNextSampleImportJob(db);
      if (job) {
        try {
          await processJob(db, logger, job);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Sample import failed";
          logger.error({ err: error, jobId: job.id }, "Sample import failed");
          await failSampleImportJob(db, job.id, message);
        }
      }
    } catch (error) {
      logger.error({ err: error }, "Sample import worker tick failed");
    } finally {
      running = false;
      if (!stopped) timer = setTimeout(tick, POLL_INTERVAL_MS);
    }
  };

  void tick();

  return async () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    while (running) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  };
}

function sampleImportThreadUrl(): URL {
  return new URL(
    import.meta.url.endsWith(".ts")
      ? "./sampleImportThreadLoader.mjs"
      : "./sampleImportThread.js",
    import.meta.url,
  );
}

type SampleImportThreadRequest =
  | { task: "parse"; source: Buffer }
  | { task: "build"; source: Buffer; statusByRow: Map<number, string> };

type SampleImportThreadResponse<T> =
  | { ok: true; data: T }
  | { ok: false; message: string };

function isSampleImportThreadResponse<T>(
  message: unknown,
): message is SampleImportThreadResponse<T> {
  return (
    typeof message === "object" && message !== null && "ok" in message
  );
}

function runInThread<T>(request: SampleImportThreadRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(sampleImportThreadUrl(), {
      workerData: request,
      resourceLimits: {
        maxOldGenerationSizeMb: THREAD_MAX_OLD_GENERATION_SIZE_MB,
      },
    });

    const cleanup = () => {
      clearTimeout(timeout);
      worker.off("message", onMessage);
      worker.off("error", onError);
      worker.off("exit", onExit);
    };
    const onMessage = (message: unknown) => {
      cleanup();
      void worker.terminate();
      if (!isSampleImportThreadResponse<T>(message)) {
        reject(new Error("Поток обработки файла вернул неизвестный ответ"));
        return;
      }
      if (message.ok) resolve(message.data);
      else reject(new Error(message.message));
    };
    const onError = (error: Error) => {
      cleanup();
      void worker.terminate();
      reject(error);
    };
    const onExit = (code: number) => {
      cleanup();
      if (code !== 0) {
        reject(
          new Error(`Поток обработки файла завершился с кодом ${code}`),
        );
      }
    };
    const timeout = setTimeout(() => {
      cleanup();
      void worker.terminate();
      reject(new Error("Обработка файла превысила отведённое время"));
    }, THREAD_TASK_TIMEOUT_MS);

    worker.on("message", onMessage);
    worker.on("error", onError);
    worker.on("exit", onExit);
  });
}

function parseInThread(source: Buffer): Promise<SampleImportRow[]> {
  return runInThread<SampleImportRow[]>({ task: "parse", source });
}

function buildInThread(
  source: Buffer,
  statusByRow: Map<number, string>,
): Promise<Buffer> {
  return runInThread<Buffer>({ task: "build", source, statusByRow });
}
