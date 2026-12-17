import { describe, expect, it } from "vitest";
import {
  buildAllCoords,
  buildSequentialPlacedCoords,
  findNextFreeCoord,
  nextCoordInDirection,
} from "./gridPath";

describe("buildAllCoords", () => {
  it("builds coordinates row by row for a 2x3 grid", () => {
    expect(buildAllCoords(2, 3)).toEqual(["A1", "A2", "A3", "B1", "B2", "B3"]);
  });

  it("returns an empty list when rows or columns are 0", () => {
    expect(buildAllCoords(0, 3)).toEqual([]);
    expect(buildAllCoords(3, 0)).toEqual([]);
  });
});

describe("nextCoordInDirection (sequential traversal, no batch plan needed)", () => {
  it("moves to the next column within the same row when direction is row", () => {
    expect(nextCoordInDirection("A1", "row", 3, 3)).toBe("A2");
  });

  it("wraps to the next row's first column when the row ends, direction row", () => {
    expect(nextCoordInDirection("A3", "row", 3, 3)).toBe("B1");
  });

  it("returns null after the last cell of the grid, direction row", () => {
    expect(nextCoordInDirection("C3", "row", 3, 3)).toBeNull();
  });

  it("moves to the next row within the same column when direction is col", () => {
    expect(nextCoordInDirection("A1", "col", 3, 3)).toBe("B1");
  });

  it("wraps to the next column's first row when the column ends, direction col", () => {
    expect(nextCoordInDirection("C1", "col", 3, 3)).toBe("A2");
  });

  it("returns null after the last cell of the grid, direction col", () => {
    expect(nextCoordInDirection("C3", "col", 3, 3)).toBeNull();
  });
});

describe("findNextFreeCoord (sequential fill: next free cell by direction)", () => {
  it("returns the starting cell when it is free", () => {
    expect(findNextFreeCoord("A1", 3, 3, new Set())).toBe("A1");
  });

  it("skips occupied cells and returns the next free one, direction row", () => {
    const occupied = new Set(["A1", "A2"]);
    expect(findNextFreeCoord("A1", 3, 3, occupied, "row")).toBe("A3");
  });

  it("skips occupied cells and returns the next free one, direction col", () => {
    const occupied = new Set(["A1", "B1"]);
    expect(findNextFreeCoord("A1", 3, 3, occupied, "col")).toBe("C1");
  });

  it("returns null when every remaining cell in the direction is occupied", () => {
    const occupied = new Set(["A1", "A2", "A3"]);
    expect(findNextFreeCoord("A1", 1, 3, occupied, "row")).toBeNull();
  });
});

describe("buildSequentialPlacedCoords (ordered view of placed aliquots for the visible row)", () => {
  it("orders placed coordinates by traversal order, not by insertion order", () => {
    const occupied = new Set(["B2", "A1", "A3"]);
    expect(buildSequentialPlacedCoords(occupied, "A1", "row", 3, 3)).toEqual(["A1", "A3", "B2"]);
  });

  it("returns an empty list when nothing is placed", () => {
    expect(buildSequentialPlacedCoords(new Set(), "A1", "row", 3, 3)).toEqual([]);
  });

  it("orders placed coordinates by column-major traversal when direction is col", () => {
    const occupied = new Set(["A2", "B1"]);
    expect(buildSequentialPlacedCoords(occupied, "A1", "col", 3, 2)).toEqual(["B1", "A2"]);
  });
});
