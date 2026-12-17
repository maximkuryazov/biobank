import { describe, expect, it } from "vitest";
import { activeRowCoords, numberRowCoords } from "./seriesRow";

describe("activeRowCoords", () => {
  it("returns an empty list when no cell is selected", () => {
    expect(activeRowCoords(["A1", "A2", "B1"], null)).toEqual([]);
  });

  it("keeps only coordinates of the selected row for a multi-row stand", () => {
    const coords = ["A1", "A2", "B1", "B2", "B3"];
    expect(activeRowCoords(coords, "B2")).toEqual(["B1", "B2", "B3"]);
  });

  it("is case-insensitive on the row letter", () => {
    expect(activeRowCoords(["A1", "A2"], "a1")).toEqual(["A1", "A2"]);
  });

  it("returns an empty list for a row with no matching coordinates", () => {
    expect(activeRowCoords(["A1", "A2"], "C1")).toEqual([]);
  });
});

describe("numberRowCoords", () => {
  it("numbers coordinates #1..#N sorted by column, regardless of input order", () => {
    expect(numberRowCoords(["B3", "B1", "B2"])).toEqual([
      { coord: "B1", number: 1 },
      { coord: "B2", number: 2 },
      { coord: "B3", number: 3 },
    ]);
  });

  it("sorts by column even when the input arrives in an arbitrary (e.g. col-direction) order", () => {
    const arbitraryOrder = ["B4", "B1", "B7", "B2"];
    expect(numberRowCoords(arbitraryOrder)).toEqual([
      { coord: "B1", number: 1 },
      { coord: "B2", number: 2 },
      { coord: "B4", number: 3 },
      { coord: "B7", number: 4 },
    ]);
  });

  it("restarts numbering from #1 for a different row's coordinate set", () => {
    const rowB = numberRowCoords(["B1", "B2"]);
    expect(rowB[0].number).toBe(1);
    expect(rowB[1].number).toBe(2);
  });
});
