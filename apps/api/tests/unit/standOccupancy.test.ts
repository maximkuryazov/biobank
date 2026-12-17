import { describe, expect, it } from "vitest";
import { computeOccupancyPct } from "../../src/db/actions/standOccupancy";

describe("computeOccupancyPct", () => {
  it("returns 0 when capacity is 0", () => {
    expect(computeOccupancyPct(0, 0)).toBe(0);
  });

  it("returns 0 when capacity is negative", () => {
    expect(computeOccupancyPct(5, -1)).toBe(0);
  });

  it("returns 0 when stand is empty", () => {
    expect(computeOccupancyPct(0, 81)).toBe(0);
  });

  it("returns 100 when stand is full", () => {
    expect(computeOccupancyPct(81, 81)).toBe(100);
  });

  it("rounds to the nearest percent", () => {
    expect(computeOccupancyPct(1, 3)).toBe(33);
    expect(computeOccupancyPct(2, 3)).toBe(67);
  });
});
