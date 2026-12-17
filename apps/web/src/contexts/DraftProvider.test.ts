import { describe, expect, it } from "vitest";
import {
  type AliquotEntry,
  bodyReducer,
  type DraftBodyState,
  EMPTY_BATCH,
  type Stand,
  serializeDraftBody,
} from "./DraftProvider";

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
    id: "stand-1",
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

function makeState(stands: Stand[]): DraftBodyState {
  return {
    project_id: "proj-1",
    batch: { ...EMPTY_BATCH },
    stands,
    unplacedAliquots: [],
    activeStandId: stands[0]?.id ?? "",
  };
}

describe("bodyReducer REMOVE_ALIQUOTS_AT", () => {
  it("marks an existing aliquot at the coordinate as pendingDelete instead of removing it", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "B3", existing: true, dbId: "db-1", lvl: "LVL-1" }),
    ]);
    const state = makeState([stand]);

    const next = bodyReducer(state, {
      type: "REMOVE_ALIQUOTS_AT",
      standId: "stand-1",
      coordinates: ["B3"],
    });

    expect(next.stands[0].aliquots).toHaveLength(1);
    expect(next.stands[0].aliquots[0].pendingDelete).toBe(true);
    expect(next.stands[0].aliquots[0].existing).toBe(true);
  });

  it("removes a brand-new (not existing) aliquot at the coordinate outright", () => {
    const stand = makeStand([makeAliquot({ id: "a1", coordinate: "B3", lvl: "LVL-1" })]);
    const state = makeState([stand]);

    const next = bodyReducer(state, {
      type: "REMOVE_ALIQUOTS_AT",
      standId: "stand-1",
      coordinates: ["B3"],
    });

    expect(next.stands[0].aliquots).toHaveLength(0);
  });

  it("marks the whole row: existing become pendingDelete, new ones disappear", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "B1", existing: true, dbId: "db-1", lvl: "LVL-1" }),
      makeAliquot({ id: "a2", coordinate: "B2", lvl: "LVL-2" }),
    ]);
    const state = makeState([stand]);

    const next = bodyReducer(state, {
      type: "REMOVE_ALIQUOTS_AT",
      standId: "stand-1",
      coordinates: ["B1", "B2"],
    });

    expect(next.stands[0].aliquots).toHaveLength(1);
    expect(next.stands[0].aliquots[0].id).toBe("a1");
    expect(next.stands[0].aliquots[0].pendingDelete).toBe(true);
  });
});

describe("bodyReducer UPSERT_ALIQUOT_AT_COORDINATE on a pendingDelete coordinate (H2)", () => {
  it("adds a fresh entry with the caller's patch instead of reviving the pendingDelete one", () => {
    const stand = makeStand([
      makeAliquot({ id: "old", coordinate: "B3", existing: true, dbId: "db-1", pendingDelete: true, lvl: "OLD-LVL" }),
    ]);
    const state = makeState([stand]);

    const next = bodyReducer(state, {
      type: "UPSERT_ALIQUOT_AT_COORDINATE",
      coordinate: "B3",
      patch: { lvl: "NEW-LVL", biomaterial_type_id: "bm-1", biomaterial_type_name: "Кровь" },
    });

    expect(next.stands[0].aliquots).toHaveLength(2);
    const oldEntry = next.stands[0].aliquots.find((a) => a.id === "old");
    const newEntry = next.stands[0].aliquots.find((a) => a.id !== "old");
    expect(oldEntry?.pendingDelete).toBe(true);
    expect(oldEntry?.lvl).toBe("OLD-LVL");
    expect(newEntry?.lvl).toBe("NEW-LVL");
    expect(newEntry?.biomaterial_type_id).toBe("bm-1");
    expect(newEntry?.existing).toBe(false);
  });
});

describe("bodyReducer MARK_ALIQUOT_PENDING_DELETE (single card X on existing)", () => {
  it("marks the targeted aliquot without touching others in the stand", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "B1", existing: true, dbId: "db-1" }),
      makeAliquot({ id: "a2", coordinate: "B2", existing: true, dbId: "db-2" }),
    ]);
    const state = makeState([stand]);

    const next = bodyReducer(state, {
      type: "MARK_ALIQUOT_PENDING_DELETE",
      standId: "stand-1",
      aliquotId: "a1",
    });

    expect(next.stands[0].aliquots.find((a) => a.id === "a1")?.pendingDelete).toBe(true);
    expect(next.stands[0].aliquots.find((a) => a.id === "a2")?.pendingDelete).toBeUndefined();
  });
});

describe("bodyReducer DROP_DELETED_ALIQUOTS (post-commit cleanup)", () => {
  it("removes aliquots whose dbId was successfully deleted, across stands", () => {
    const standA = makeStand(
      [makeAliquot({ id: "a1", coordinate: "B1", existing: true, dbId: "db-1", pendingDelete: true })],
      { id: "stand-a" },
    );
    const standB = makeStand(
      [makeAliquot({ id: "a2", coordinate: "C1", existing: true, dbId: "db-2", pendingDelete: true })],
      { id: "stand-b" },
    );
    const state = makeState([standA, standB]);

    const next = bodyReducer(state, { type: "DROP_DELETED_ALIQUOTS", dbIds: ["db-1"] });

    expect(next.stands[0].aliquots).toHaveLength(0);
    expect(next.stands[1].aliquots).toHaveLength(1);
  });
});

describe("serializeDraftBody with pendingDelete", () => {
  it("includes an unmodified existing aliquot marked pendingDelete (intent must survive autosave)", () => {
    const stand = makeStand([
      makeAliquot({ id: "a1", coordinate: "B1", existing: true, dbId: "db-1", pendingDelete: true }),
    ]);
    const state = makeState([stand]);

    const body = serializeDraftBody(state);

    expect(body.stands[0].aliquots).toHaveLength(1);
    expect(body.stands[0].aliquots[0].pendingDelete).toBe(true);
  });

  it("still drops an unmodified existing aliquot without pendingDelete", () => {
    const stand = makeStand([makeAliquot({ id: "a1", coordinate: "B1", existing: true, dbId: "db-1" })]);
    const state = makeState([stand]);

    const body = serializeDraftBody(state);

    expect(body.stands[0].aliquots).toHaveLength(0);
  });
});
