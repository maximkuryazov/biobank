import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { BiomaterialType } from "../../src/db/schemas/BiomaterialType";
import { Project } from "../../src/db/schemas/Project";
import { Sample } from "../../src/db/schemas/Sample";
import {
  SampleImportError,
  SampleImportJob,
} from "../../src/db/schemas/SampleImportJob";
import {
  SAMPLE_IMPORT_COLUMNS,
  SAMPLE_IMPORT_ERROR_COLUMN,
} from "../../src/services/sampleImportWorker";
import {
  createTestServerApp,
  type TestAppHandle,
} from "../factories/createTestServerApp";
import {
  seedDictionaries,
  type SeededIds,
} from "../factories/seedDictionaries";

let h: TestAppHandle;
let seed: SeededIds;
let projectName: string;
let biomaterialName: string;

beforeAll(async () => {
  h = await createTestServerApp("admin");
  seed = await seedDictionaries();

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);
  const [project] = await db
    .select({ campaign: Project.campaign })
    .from(Project)
    .where(eq(Project.id, seed.project_id));
  const [biomaterial] = await db
    .select({ name: BiomaterialType.name })
    .from(BiomaterialType)
    .where(eq(BiomaterialType.id, seed.biomaterial_type_id));
  await pool.end();

  projectName = project.campaign;
  biomaterialName = biomaterial.name;
});

afterAll(async () => {
  await h.close();
});

async function waitForJob(id: string) {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    const response = await h.app.inject({
      method: "GET",
      url: `/sample-import-jobs/${id}`,
      headers: h.headers,
    });
    expect(response.statusCode).toBe(200);
    const job = response.json();
    if (job.status === "completed" || job.status === "failed") return job;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Import job timeout");
}

describe("sample import jobs", () => {
  it("imports an LVL-only sample and preserves its patient number", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const lvl = `LVL-IMPORT-${suffix}`;
    const patientNumber = `PATIENT-FROM-FILE-${suffix}`;
    const values = {
      project: projectName,
      biomaterial_type: biomaterialName,
      patient_number: patientNumber,
      lvl,
    };
    const worksheet = XLSX.utils.aoa_to_sheet([
      SAMPLE_IMPORT_COLUMNS.map((column) => column.label),
      SAMPLE_IMPORT_COLUMNS.map(
        (column) => values[column.key as keyof typeof values] ?? "",
      ),
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Import");
    const source = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    });

    const upload = await h.app.inject({
      method: "POST",
      url: "/sample-import-jobs",
      headers: {
        ...h.headers,
        "content-type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "x-file-name": encodeURIComponent("lvl-only.xlsx"),
      },
      payload: source,
    });
    expect(upload.statusCode).toBe(202);

    const job = await waitForJob(upload.json().id);
    expect(job.status).toBe("completed");
    expect(job.imported_rows).toBe(1);
    expect(job.failed_rows).toBe(0);

    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const db = drizzle(pool);
    const [sample] = await db
      .select({
        aliquot_number: Sample.aliquot_number,
        lvl: Sample.lvl,
        patient_number: Sample.patient_number,
      })
      .from(Sample)
      .where(eq(Sample.lvl, lvl));
    await pool.end();

    expect(sample).toEqual({
      aliquot_number: null,
      lvl,
      patient_number: patientNumber,
    });
  });

  it("partially imports a batch using transactional conflict checks", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const standBarcode = `STAND-IMPORT-${suffix}`;
    const occupiedAliquot = `ALIQUOT-OCCUPIED-${suffix}`;
    const cellConflictAliquot = `ALIQUOT-CELL-${suffix}`;
    const validAliquot = `ALIQUOT-VALID-${suffix}`;

    const standType = await h.app.inject({
      method: "POST",
      url: "/stand-types",
      headers: h.headers,
      payload: { name: `TYPE-IMPORT-${suffix}`, rows: 2, columns: 2 },
    });
    expect(standType.statusCode).toBe(201);

    const stand = await h.app.inject({
      method: "POST",
      url: "/stands",
      headers: h.headers,
      payload: {
        barcode: standBarcode,
        capacity: 4,
        stand_type_id: standType.json().id,
        location_id: seed.location_id,
      },
    });
    expect(stand.statusCode).toBe(201);

    const occupied = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        aliquot_number: occupiedAliquot,
        stand_id: stand.json().id,
        rack_position: "A1",
      },
    });
    expect(occupied.statusCode).toBe(201);

    const rows = [
      {
        project: projectName,
        biomaterial_type: biomaterialName,
        aliquot_number: occupiedAliquot,
      },
      {
        project: projectName,
        biomaterial_type: biomaterialName,
        aliquot_number: cellConflictAliquot,
        stand: standBarcode,
        rack_position: "A1",
      },
      {
        project: projectName,
        biomaterial_type: biomaterialName,
        aliquot_number: validAliquot,
      },
    ];
    const worksheet = XLSX.utils.aoa_to_sheet([
      SAMPLE_IMPORT_COLUMNS.map((column) => column.label),
      ...rows.map((values) =>
        SAMPLE_IMPORT_COLUMNS.map(
          (column) => values[column.key as keyof typeof values] ?? "",
        ),
      ),
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Import");
    const source = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    });

    const upload = await h.app.inject({
      method: "POST",
      url: "/sample-import-jobs",
      headers: {
        ...h.headers,
        "content-type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "x-file-name": encodeURIComponent("partial-import.xlsx"),
      },
      payload: source,
    });
    expect(upload.statusCode).toBe(202);

    const job = await waitForJob(upload.json().id);
    expect(job.status).toBe("completed");
    expect(job.imported_rows).toBe(1);
    expect(job.failed_rows).toBe(1);
    expect(job.duplicate_rows).toBe(1);

    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const db = drizzle(pool);
    const imported = await db
      .select({ aliquot_number: Sample.aliquot_number })
      .from(Sample)
      .where(
        inArray(Sample.aliquot_number, [cellConflictAliquot, validAliquot]),
      );
    const [jobRow] = await db
      .select({ duplicate_rows: SampleImportJob.duplicate_rows })
      .from(SampleImportJob)
      .where(eq(SampleImportJob.id, job.id));
    await pool.end();
    expect(imported.map((sample) => sample.aliquot_number)).toEqual([
      validAliquot,
    ]);
    expect(jobRow.duplicate_rows).toBe(1);

    const errors = await h.app.inject({
      method: "GET",
      url: `/sample-import-jobs/${job.id}/errors`,
      headers: h.headers,
    });
    expect(errors.statusCode).toBe(200);

    const resultWorkbook = XLSX.read(errors.rawPayload, { type: "buffer" });
    const resultSheet = resultWorkbook.Sheets[resultWorkbook.SheetNames[0]];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(resultSheet, {
      header: 1,
      defval: "",
      raw: true,
    });
    const errorColumn = matrix[0].indexOf(SAMPLE_IMPORT_ERROR_COLUMN);
    expect(errorColumn).toBeGreaterThanOrEqual(0);
    expect(matrix).toHaveLength(4);
    const occupiedRowText = String(matrix[1][errorColumn]);
    const cellConflictRowText = String(matrix[2][errorColumn]);
    expect(occupiedRowText).toMatch(/^Дубликат: /);
    expect(occupiedRowText).toContain(standBarcode);
    expect(occupiedRowText).toContain("A1");
    expect(cellConflictRowText).not.toBe("");
    expect(cellConflictRowText).not.toMatch(/^Дубликат: /);
    expect(String(matrix[3][errorColumn])).toBe("");
  });

  it("classifies in-file duplicates and applies error precedence over duplicates", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const duplicateAliquot = `ALIQUOT-INFILE-${suffix}`;
    const validAliquot = `ALIQUOT-VALID-${suffix}`;

    const rows = [
      {
        project: projectName,
        biomaterial_type: biomaterialName,
        aliquot_number: duplicateAliquot,
      },
      {
        project: projectName,
        biomaterial_type: "",
        aliquot_number: duplicateAliquot,
      },
      {
        project: projectName,
        biomaterial_type: biomaterialName,
        aliquot_number: validAliquot,
      },
    ];
    const worksheet = XLSX.utils.aoa_to_sheet([
      SAMPLE_IMPORT_COLUMNS.map((column) => column.label),
      ...rows.map((values) =>
        SAMPLE_IMPORT_COLUMNS.map(
          (column) => values[column.key as keyof typeof values] ?? "",
        ),
      ),
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Import");
    const source = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    });

    const upload = await h.app.inject({
      method: "POST",
      url: "/sample-import-jobs",
      headers: {
        ...h.headers,
        "content-type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "x-file-name": encodeURIComponent("infile-duplicate.xlsx"),
      },
      payload: source,
    });
    expect(upload.statusCode).toBe(202);

    const job = await waitForJob(upload.json().id);
    expect(job.status).toBe("completed");
    expect(job.imported_rows).toBe(1);
    expect(job.failed_rows).toBe(1);

    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const db = drizzle(pool);
    const [jobRow] = await db
      .select({ duplicate_rows: SampleImportJob.duplicate_rows })
      .from(SampleImportJob)
      .where(eq(SampleImportJob.id, job.id));
    const errorRows = await db
      .select({
        row_number: SampleImportError.row_number,
        kind: SampleImportError.kind,
      })
      .from(SampleImportError)
      .where(eq(SampleImportError.job_id, job.id));
    await pool.end();

    expect(jobRow.duplicate_rows).toBe(1);
    const byRow = new Map(errorRows.map((row) => [row.row_number, row.kind]));
    expect(byRow.get(2)).toBe("duplicate");
    expect(byRow.get(3)).toBe("error");
    expect(byRow.get(4)).toBeUndefined();
  });

  it("resumes from a checkpoint without reclassifying already processed rows", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const resumeMarker = `RESUME-MARKER-${suffix}`;
    const newAliquot = `ALIQUOT-RESUME-${suffix}`;

    const rows = [
      {
        project: projectName,
        biomaterial_type: biomaterialName,
        aliquot_number: `ALIQUOT-ALREADY-PROCESSED-${suffix}`,
      },
      {
        project: projectName,
        biomaterial_type: biomaterialName,
        aliquot_number: newAliquot,
      },
    ];
    const worksheet = XLSX.utils.aoa_to_sheet([
      SAMPLE_IMPORT_COLUMNS.map((column) => column.label),
      ...rows.map((values) =>
        SAMPLE_IMPORT_COLUMNS.map(
          (column) => values[column.key as keyof typeof values] ?? "",
        ),
      ),
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Import");
    const source = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    });

    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const db = drizzle(pool);
    const [job] = await db
      .insert(SampleImportJob)
      .values({
        owner_username: "test_admin",
        owner_role: "admin",
        filename: "resume.xlsx",
        status: "pending",
        source_file: source,
        total_rows: 2,
        processed_rows: 1,
        imported_rows: 0,
        duplicate_rows: 1,
        failed_rows: 0,
      })
      .returning();
    await db.insert(SampleImportError).values({
      job_id: job.id,
      row_number: 2,
      row_data: rows[0],
      reason: resumeMarker,
      kind: "duplicate",
    });
    await pool.end();

    const completed = await waitForJob(job.id);
    expect(completed.status).toBe("completed");
    expect(completed.processed_rows).toBe(2);
    expect(completed.imported_rows).toBe(1);
    expect(completed.failed_rows).toBe(0);

    const verifyPool = new Pool({ connectionString: process.env.DATABASE_URL });
    const verifyDb = drizzle(verifyPool);
    const [jobRow] = await verifyDb
      .select({ duplicate_rows: SampleImportJob.duplicate_rows })
      .from(SampleImportJob)
      .where(eq(SampleImportJob.id, job.id));
    const imported = await verifyDb
      .select({ aliquot_number: Sample.aliquot_number })
      .from(Sample)
      .where(eq(Sample.aliquot_number, newAliquot));
    await verifyPool.end();

    expect(jobRow.duplicate_rows).toBe(1);
    expect(imported).toHaveLength(1);

    const errors = await h.app.inject({
      method: "GET",
      url: `/sample-import-jobs/${job.id}/errors`,
      headers: h.headers,
    });
    expect(errors.statusCode).toBe(200);

    const resultWorkbook = XLSX.read(errors.rawPayload, { type: "buffer" });
    const resultSheet = resultWorkbook.Sheets[resultWorkbook.SheetNames[0]];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(resultSheet, {
      header: 1,
      defval: "",
      raw: true,
    });
    const errorColumn = matrix[0].indexOf(SAMPLE_IMPORT_ERROR_COLUMN);
    expect(String(matrix[1][errorColumn])).toContain(resumeMarker);
    expect(String(matrix[2][errorColumn])).toBe("");
  });
});
