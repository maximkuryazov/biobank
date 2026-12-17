import { describe, expect, it } from "vitest";
import type { AliquotEntry, Stand } from "@/contexts/DraftProvider";
import { ApiError } from "@/lib/api/client";
import {
  buildChangedAliquots,
  buildChangedSamplePatches,
  buildCommitPayload,
  parseCommitError,
} from "./commitMapping";
import { RESERVED_ALIQUOT_NUMBER } from "./reservedCell";

const EMPTY_BATCH = {
  biomaterial_type_id: "",
  location_id: "",
  biobank_storage_id: "",
  shelf: "",
  rack: "",
  cell: "",
  temperature: "",
};

function makeAliquot(overrides: Partial<AliquotEntry>): AliquotEntry {
  return {
    id: "a1",
    manufacturer_code: "",
    lvl: "",
    biomaterial_type_id: "",
    biomaterial_type_name: "",
    location_id: "",
    location_name: "",
    biobank_storage_id: "",
    biobank_storage_name: "",
    temperature: null,
    shelf: "",
    rack: "",
    cell: "",
    coordinate: "A1",
    placed: true,
    ...overrides,
  };
}

function makeStand(aliquots: AliquotEntry[], overrides: Partial<Stand> = {}): Stand {
  return {
    id: "s1",
    barcode: "BARCODE-1",
    standTypeId: "type-1",
    rows: 9,
    columns: 9,
    batch: { ...EMPTY_BATCH },
    purpose: "",
    aliquots,
    ...overrides,
  };
}

describe("commitMapping reserved (seal) handling", () => {
  it("includes locally sealed reserved cells in the commit payload", () => {
    const reservedEntries = ["A1", "A2", "A3"].map((coord, i) =>
      makeAliquot({
        id: `r${i}`,
        manufacturer_code: RESERVED_ALIQUOT_NUMBER,
        coordinate: coord,
        reserved: true,
      }),
    );
    const stand = makeStand(reservedEntries);

    const { samplesToSave } = buildCommitPayload([stand], {
      selectedProject: "proj-1",
      defaultStatusId: "status-1",
      registryBarcodes: new Set(["BARCODE-1"]),
    });

    expect(samplesToSave).toHaveLength(3);
    expect(samplesToSave.every((s) => s.is_reserved)).toBe(true);
    expect(samplesToSave.map((s) => s.rack_position)).toEqual([
      "A1",
      "A2",
      "A3",
    ]);
  });
});

describe("commitMapping comment handling", () => {
  it("includes comment for a new aliquot in the commit payload", () => {
    const stand = makeStand([
      makeAliquot({
        manufacturer_code: "CSP-1",
        biomaterial_type_id: "bm-1",
        comment: "гемолиз",
      }),
    ]);

    const { samplesToSave } = buildCommitPayload([stand], {
      selectedProject: "proj-1",
      defaultStatusId: "status-1",
      registryBarcodes: new Set(["BARCODE-1"]),
    });

    expect(samplesToSave).toHaveLength(1);
    expect(samplesToSave[0].comment).toBe("гемолиз");
  });

  it("marks a comment-only edit as a patchable change for an existing aliquot", () => {
    const stand = makeStand([
      makeAliquot({
        dbId: "db-1",
        existing: true,
        modified: true,
        manufacturer_code: "CSP-1",
        lvl: "LVL-1",
        biomaterial_type_id: "bm-1",
        comment: "новый комментарий",
        original: {
          lvl: "LVL-1",
          manufacturer_code: "CSP-1",
          biomaterial_type_id: "bm-1",
          comment: "",
        },
      }),
    ]);

    const patches = buildChangedSamplePatches([stand]);

    expect(patches).toHaveLength(1);
    expect(patches[0].data).toEqual({ comment: "новый комментарий" });
  });

  it("does not patch an existing aliquot when nothing changed", () => {
    const stand = makeStand([
      makeAliquot({
        dbId: "db-1",
        existing: true,
        modified: false,
        manufacturer_code: "CSP-1",
        lvl: "LVL-1",
        biomaterial_type_id: "bm-1",
        comment: "",
        original: {
          lvl: "LVL-1",
          manufacturer_code: "CSP-1",
          biomaterial_type_id: "bm-1",
          comment: "",
        },
      }),
    ]);

    expect(buildChangedSamplePatches([stand])).toHaveLength(0);
  });

  it("reports a comment change in the save summary diff", () => {
    const stand = makeStand([
      makeAliquot({
        existing: true,
        modified: true,
        manufacturer_code: "CSP-1",
        lvl: "LVL-1",
        biomaterial_type_id: "bm-1",
        comment: "гемолиз",
        original: {
          lvl: "LVL-1",
          manufacturer_code: "CSP-1",
          biomaterial_type_id: "bm-1",
          comment: "",
        },
      }),
    ]);

    const changed = buildChangedAliquots(stand, new Map());

    expect(changed).toHaveLength(1);
    expect(changed[0].changes).toContainEqual({
      fieldLabel: "Комментарий",
      before: "—",
      after: "гемолиз",
    });
  });
});

describe("parseCommitError", () => {
  it("maps version_conflict body to code version_conflict", () => {
    const error = new ApiError("HTTP 409", 409, { error: "version_conflict" });
    expect(parseCommitError(error).code).toBe("version_conflict");
  });

  it("maps draft_not_found body to code version_conflict", () => {
    const error = new ApiError("HTTP 404", 404, { error: "draft_not_found" });
    expect(parseCommitError(error).code).toBe("version_conflict");
  });

  it("maps stand_barcode_conflict body and keeps barcodes", () => {
    const error = new ApiError("HTTP 409", 409, {
      error: "stand_barcode_conflict",
      barcodes: ["ST-001"],
    });
    const result = parseCommitError(error);
    expect(result.code).toBe("stand_barcode_conflict");
    expect(result.barcodes).toEqual(["ST-001"]);
  });

  it("maps cell_occupied body and keeps cellConflicts", () => {
    const details = [{ row_index: 2, errors: [{ field: "rack_position", id: "A3", reason: "cell_occupied" }] }];
    const error = new ApiError("HTTP 409", 409, { error: "cell_occupied", details });
    const result = parseCommitError(error);
    expect(result.code).toBe("cell_occupied");
    expect(result.cellConflicts).toEqual(details);
  });

  it("maps 422 status to fk_validation_failed regardless of error field shape", () => {
    const error = new ApiError("Строка 1. lv-код: уже занят другой аликвотой", 422, {
      error: "Строка 1. lv-код: уже занят другой аликвотой",
      message: "Строка 1. lv-код: уже занят другой аликвотой",
    });
    expect(parseCommitError(error).code).toBe("fk_validation_failed");
  });

  it("maps unrecognized ApiError code to other", () => {
    const error = new ApiError("HTTP 500", 500, { error: "unexpected" });
    expect(parseCommitError(error).code).toBe("other");
  });

  it("maps a non-ApiError to other", () => {
    expect(parseCommitError(new Error("network down")).code).toBe("other");
  });
});
