import { describe, expect, it } from "vitest";
import type { AliquotEntry, Stand } from "@/contexts/DraftProvider";
import {
  activeStandEntryAt,
  cardStatus,
  countNewPlacedAliquots,
  existingOccupiedCoords,
  isAliquotSaveable,
  isNewEntryAt,
  lvlDuplicateCoordsInStand,
  occupiedCoords,
  type CellView,
} from "./seriesCells";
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

describe("countNewPlacedAliquots", () => {
  it("returns 0 for a stand with no aliquots", () => {
    expect(countNewPlacedAliquots(makeStand([]))).toBe(0);
  });

  it("counts N new placed aliquots", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "A1", lvl: "LVL-1" }),
      makeAliquot({ id: "a2", coordinate: "A2", manufacturer_code: "CSP-2" }),
      makeAliquot({ id: "a3", coordinate: "A3", lvl: "LVL-3", manufacturer_code: "CSP-3" }),
    ]);
    expect(countNewPlacedAliquots(stand)).toBe(3);
  });

  it("does not count existing aliquots loaded from the database", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "A1", lvl: "LVL-1", existing: true }),
      makeAliquot({ id: "a2", coordinate: "A2", lvl: "LVL-2" }),
    ]);
    expect(countNewPlacedAliquots(stand)).toBe(1);
  });

  it("does not count reserved placeholder aliquots", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "A1", manufacturer_code: RESERVED_ALIQUOT_NUMBER, reserved: true }),
      makeAliquot({ id: "a2", coordinate: "A2", lvl: "LVL-2" }),
    ]);
    expect(countNewPlacedAliquots(stand)).toBe(1);
  });

  it("does not count cells without a coordinate or not placed", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "", lvl: "LVL-1" }),
      makeAliquot({ id: "a2", coordinate: "A2", lvl: "LVL-2", placed: false }),
    ]);
    expect(countNewPlacedAliquots(stand)).toBe(0);
  });

  it("removing all new aliquots of the only filled row drops the count to 0", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "A1", lvl: "LVL-1" }),
      makeAliquot({ id: "a2", coordinate: "A2", lvl: "LVL-2" }),
    ]);
    expect(countNewPlacedAliquots(stand)).toBe(2);

    const afterRemoval = makeStand([]);
    expect(countNewPlacedAliquots(afterRemoval)).toBe(0);
  });

  it("removing one row's aliquots keeps the count positive when another row still has new aliquots", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "A1", lvl: "LVL-1" }),
      makeAliquot({ id: "b1", coordinate: "B1", lvl: "LVL-2" }),
    ]);
    expect(countNewPlacedAliquots(stand)).toBe(2);

    const afterRemovingRowA = makeStand([makeAliquot({ id: "b1", coordinate: "B1", lvl: "LVL-2" })]);
    expect(countNewPlacedAliquots(afterRemovingRowA)).toBeGreaterThan(0);
  });
});

function makeCell(overrides: Partial<CellView>): CellView {
  return {
    coordinate: "A1",
    status: "filledBoth",
    lvl: null,
    csp: null,
    biomaterialTypeId: "bm-1",
    aliquotId: "a1",
    existing: false,
    pendingDelete: false,
    comment: null,
    ...overrides,
  };
}

describe("lvlDuplicateCoordsInStand", () => {
  it("returns both coordinates sharing a duplicated lvl within the active stand", () => {
    const stand = makeStand(
      [
        makeAliquot({ id: "a1", coordinate: "F1", lvl: "23462346" }),
        makeAliquot({ id: "a2", coordinate: "G3", lvl: "23462346" }),
        makeAliquot({ id: "a3", coordinate: "A1", lvl: "UNIQUE-1" }),
      ],
      { id: "stand-1" },
    );
    expect(lvlDuplicateCoordsInStand([stand], "stand-1")).toEqual(new Set(["F1", "G3"]));
  });

  it("does not flag lvl values that appear only once", () => {
    const stand = makeStand([makeAliquot({ id: "a1", coordinate: "A1", lvl: "UNIQUE-1" })], { id: "stand-1" });
    expect(lvlDuplicateCoordsInStand([stand], "stand-1")).toEqual(new Set());
  });

  it("flags an active-stand coordinate whose lvl duplicates one in another stand", () => {
    const activeStand = makeStand([makeAliquot({ id: "a1", coordinate: "A1", lvl: "DUP-1" })], { id: "stand-1" });
    const otherStand = makeStand([makeAliquot({ id: "b1", coordinate: "B1", lvl: "DUP-1" })], { id: "stand-2" });
    expect(lvlDuplicateCoordsInStand([activeStand, otherStand], "stand-1")).toEqual(new Set(["A1"]));
  });

  it("ignores unplaced or coordinate-less aliquots", () => {
    const stand = makeStand(
      [
        makeAliquot({ id: "a1", coordinate: "A1", lvl: "DUP-1" }),
        makeAliquot({ id: "a2", coordinate: "B1", lvl: "DUP-1", placed: false }),
      ],
      { id: "stand-1" },
    );
    expect(lvlDuplicateCoordsInStand([stand], "stand-1")).toEqual(new Set());
  });

  it("does not flag a pendingDelete existing aliquot's lvl as a duplicate of the same lvl re-entered on its freed coordinate (H1)", () => {
    const stand = makeStand(
      [
        makeAliquot({ id: "old", coordinate: "B3", existing: true, pendingDelete: true, lvl: "L001" }),
        makeAliquot({ id: "new", coordinate: "B3", lvl: "L001" }),
      ],
      { id: "stand-1" },
    );
    expect(lvlDuplicateCoordsInStand([stand], "stand-1")).toEqual(new Set());
  });
});

describe("isAliquotSaveable (mode-independent save validation)", () => {
  it("is saveable with just one code and a biomaterial, regardless of inputMode not being part of the formula", () => {
    expect(
      isAliquotSaveable({ lvl: "LVL-1", csp: null, biomaterialTypeId: "bm-1", coordinateOccupiedByExisting: false }),
    ).toBe(true);
    expect(
      isAliquotSaveable({ lvl: null, csp: "CSP-1", biomaterialTypeId: "bm-1", coordinateOccupiedByExisting: false }),
    ).toBe(true);
  });

  it("is not saveable without any code", () => {
    expect(
      isAliquotSaveable({ lvl: null, csp: null, biomaterialTypeId: "bm-1", coordinateOccupiedByExisting: false }),
    ).toBe(false);
  });

  it("is not saveable without a biomaterial", () => {
    expect(
      isAliquotSaveable({ lvl: "LVL-1", csp: null, biomaterialTypeId: null, coordinateOccupiedByExisting: false }),
    ).toBe(false);
  });

  it("is not saveable when the coordinate is occupied by an existing aliquot", () => {
    expect(
      isAliquotSaveable({ lvl: "LVL-1", csp: "CSP-1", biomaterialTypeId: "bm-1", coordinateOccupiedByExisting: true }),
    ).toBe(false);
  });
});

describe("existingOccupiedCoords", () => {
  it("returns coordinates of placed existing aliquots only", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "A1", lvl: "LVL-1", existing: true }),
      makeAliquot({ id: "a2", coordinate: "A2", lvl: "LVL-2", existing: false }),
      makeAliquot({ id: "a3", coordinate: "A3", lvl: "LVL-3", existing: true, placed: false }),
    ]);
    expect(existingOccupiedCoords(stand)).toEqual(new Set(["A1"]));
  });

  it("excludes an existing aliquot marked pendingDelete — its coordinate is free for a new one (D2)", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "A1", lvl: "LVL-1", existing: true }),
      makeAliquot({ id: "a2", coordinate: "B3", lvl: "LVL-2", existing: true, pendingDelete: true }),
    ]);
    expect(existingOccupiedCoords(stand)).toEqual(new Set(["A1"]));
  });
});

describe("occupiedCoords excludes pendingDelete (sequential auto-advance must see the freed row)", () => {
  it("does not count a pendingDelete existing aliquot as occupying its coordinate", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "A1", lvl: "LVL-1", existing: true }),
      makeAliquot({ id: "a2", coordinate: "C1", lvl: "LVL-2", existing: true, pendingDelete: true }),
    ]);
    expect(occupiedCoords(stand)).toEqual(new Set(["A1"]));
  });

  it("still counts a plain existing or new aliquot as occupied", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "A1", lvl: "LVL-1", existing: true }),
      makeAliquot({ id: "a2", coordinate: "A2", lvl: "LVL-2" }),
    ]);
    expect(occupiedCoords(stand)).toEqual(new Set(["A1", "A2"]));
  });
});

describe("activeStandEntryAt with a pendingDelete existing entry", () => {
  it("returns a fresh new entry over a pendingDelete existing entry sharing the same coordinate", () => {
    const stand = makeStand([
      makeAliquot({ id: "old", coordinate: "B3", existing: true, pendingDelete: true, lvl: "OLD-LVL" }),
      makeAliquot({ id: "new", coordinate: "B3", existing: false, lvl: "NEW-LVL" }),
    ]);
    expect(activeStandEntryAt(stand, "B3")?.id).toBe("new");
  });

  it("falls back to the pendingDelete entry when it is the only one at the coordinate", () => {
    const stand = makeStand([
      makeAliquot({ id: "old", coordinate: "B3", existing: true, pendingDelete: true, lvl: "OLD-LVL" }),
    ]);
    expect(activeStandEntryAt(stand, "B3")?.id).toBe("old");
  });
});

describe("isNewEntryAt (H2 — a freed pendingDelete coordinate counts as new)", () => {
  it("is true for a coordinate with no entry at all", () => {
    const stand = makeStand([]);
    expect(isNewEntryAt(stand, "B3")).toBe(true);
  });

  it("is true when the only entry at the coordinate is pendingDelete", () => {
    const stand = makeStand([
      makeAliquot({ id: "old", coordinate: "B3", existing: true, pendingDelete: true, lvl: "OLD-LVL" }),
    ]);
    expect(isNewEntryAt(stand, "B3")).toBe(true);
  });

  it("is false when an active (non-pendingDelete) entry already occupies the coordinate", () => {
    const stand = makeStand([
      makeAliquot({ id: "old", coordinate: "B3", existing: true, pendingDelete: true, lvl: "OLD-LVL" }),
      makeAliquot({ id: "new", coordinate: "B3", lvl: "NEW-LVL" }),
    ]);
    expect(isNewEntryAt(stand, "B3")).toBe(false);
  });
});

describe("cardStatus (series card status dot, mode-independent, no batch dimension)", () => {
  it("is existing when the aliquot is already saved in the database", () => {
    const cell = makeCell({ lvl: "LVL-1", csp: "CSP-1", existing: true });
    expect(cardStatus(cell, false, false)).toBe("existing");
  });

  it("is error when the coordinate has a duplicate lvl", () => {
    const cell = makeCell({ lvl: "LVL-1", csp: "CSP-1", existing: false });
    expect(cardStatus(cell, true, false)).toBe("error");
  });

  it("is error when the coordinate is occupied by an existing aliquot", () => {
    const cell = makeCell({ lvl: "LVL-1", csp: "CSP-1", existing: false });
    expect(cardStatus(cell, false, true)).toBe("error");
  });

  it("is ready with only one of the two codes", () => {
    const cell = makeCell({ lvl: "LVL-1", csp: null, existing: false });
    expect(cardStatus(cell, false, false)).toBe("ready");
  });

  it("is ready even when only csp is present (no grey status exists)", () => {
    const cell = makeCell({ lvl: null, csp: "CSP-1", existing: false });
    expect(cardStatus(cell, false, false)).toBe("ready");
  });

  it("is ready once both codes are present", () => {
    const cell = makeCell({ lvl: "LVL-1", csp: "CSP-1", existing: false });
    expect(cardStatus(cell, false, false)).toBe("ready");
  });

  it("existing takes priority over a duplicate lvl", () => {
    const cell = makeCell({ lvl: "LVL-1", csp: "CSP-1", existing: true });
    expect(cardStatus(cell, true, false)).toBe("existing");
  });
});
