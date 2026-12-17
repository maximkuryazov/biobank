import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  buildSampleImportResultWorkbook,
  parseSampleImportWorkbook,
  SAMPLE_IMPORT_COLUMNS,
  SAMPLE_IMPORT_ERROR_COLUMN,
} from "../../src/services/sampleImportWorker";

describe("sample import workbook parser", () => {
  it("preserves complete numeric identifiers instead of scientific notation", async () => {
    const headers = SAMPLE_IMPORT_COLUMNS.map((column) => column.label);
    const values = SAMPLE_IMPORT_COLUMNS.map((column) => {
      switch (column.key) {
        case "project":
          return "CLN002";
        case "biomaterial_type":
          return "Цельная кровь";
        case "patient_number":
          return 77093073;
        case "aliquot_number":
          return 770932820105;
        case "temperature":
          return -80;
        default:
          return "";
      }
    });
    const worksheet = XLSX.utils.aoa_to_sheet([headers, values]);
    const aliquotColumn = SAMPLE_IMPORT_COLUMNS.findIndex(
      (column) => column.key === "aliquot_number",
    );
    const cell = worksheet[XLSX.utils.encode_cell({ r: 1, c: aliquotColumn })];
    cell.z = "0.00000E+00";

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Import");
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

    const rows = await parseSampleImportWorkbook(buffer);

    expect(rows).toHaveLength(1);
    expect(rows[0].data.patient_number).toBe("77093073");
    expect(rows[0].data.aliquot_number).toBe("770932820105");
    expect(rows[0].data.temperature).toBe("-80");
  });

  it("accepts headers with surrounding spaces", async () => {
    const headers = SAMPLE_IMPORT_COLUMNS.map(
      (column) => `  ${column.label}  `,
    );
    const values = SAMPLE_IMPORT_COLUMNS.map((column) =>
      column.key === "project" ? "CLN002" : "",
    );
    const worksheet = XLSX.utils.aoa_to_sheet([headers, values]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Import");
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

    const rows = await parseSampleImportWorkbook(buffer);
    expect(rows[0].data.project).toBe("CLN002");
  });

  it("preserves source row numbers when blank rows are present", async () => {
    const headers = SAMPLE_IMPORT_COLUMNS.map((column) => column.label);
    const row = (project: string) =>
      SAMPLE_IMPORT_COLUMNS.map((column) =>
        column.key === "project" ? project : "",
      );
    const worksheet = XLSX.utils.aoa_to_sheet([
      headers,
      row("CLN001"),
      [],
      row("CLN002"),
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Import");
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

    const rows = await parseSampleImportWorkbook(buffer);

    expect(rows.map(({ rowNumber }) => rowNumber)).toEqual([2, 4]);
  });

  it("returns every source row with an error reason column", async () => {
    const headers = [
      ...SAMPLE_IMPORT_COLUMNS.map((column) => column.label),
      "Дополнительная колонка",
    ];
    const firstRow = [
      ...SAMPLE_IMPORT_COLUMNS.map((column) =>
        column.key === "project" ? "CLN001" : "",
      ),
      "keep-1",
    ];
    const secondRow = [
      ...SAMPLE_IMPORT_COLUMNS.map((column) =>
        column.key === "project" ? "UNKNOWN" : "",
      ),
      "keep-2",
    ];
    const worksheet = XLSX.utils.aoa_to_sheet([
      headers,
      firstRow,
      secondRow,
    ]);
    worksheet["!ref"] = "A1:AG3";
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Import");
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([["metadata"], ["preserved"]]),
      "Metadata",
    );
    const source = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    });
    const reason =
      "Проект не найден";
    const result = await buildSampleImportResultWorkbook(
      source,
      new Map([[3, reason]]),
    );

    const resultWorkbook = XLSX.read(result, { type: "buffer" });
    const resultRows = XLSX.utils.sheet_to_json<unknown[]>(
      resultWorkbook.Sheets.Import,
      { header: 1, defval: "", raw: true },
    );

    expect(resultWorkbook.SheetNames).toEqual(["Import", "Metadata"]);
    expect(resultRows).toHaveLength(3);
    expect(resultWorkbook.Sheets.Import.S1?.v).toBe(
      SAMPLE_IMPORT_ERROR_COLUMN,
    );
    expect(resultWorkbook.Sheets.Import.AH1).toBeUndefined();
    expect(resultRows[1].slice(17, 19)).toEqual(["keep-1", ""]);
    expect(resultRows[2].slice(17, 19)).toEqual(["keep-2", reason]);
  });
});
