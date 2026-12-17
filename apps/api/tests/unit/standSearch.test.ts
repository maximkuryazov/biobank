import { describe, expect, it } from "vitest";
import {
  pickStandSearchMatches,
  type StandSearchSampleMatch,
} from "../../src/db/actions/standSearch";

function match(overrides: Partial<StandSearchSampleMatch> = {}): StandSearchSampleMatch {
  return {
    id: "sample-1",
    aliquot_number: null,
    lvl: null,
    patient_number: null,
    rack_position: "A1",
    stand_id: "stand-1",
    ...overrides,
  };
}

describe("pickStandSearchMatches", () => {
  it("returns lvl match_type when lvl matches exist", () => {
    const lvlMatches = [match({ lvl: "LV-001" })];
    const result = pickStandSearchMatches(lvlMatches, [match()], [match()]);

    expect(result.matchType).toBe("lvl");
    expect(result.matches).toBe(lvlMatches);
  });

  it("falls back to aliquot_number when no lvl matches", () => {
    const aliquotMatches = [match({ aliquot_number: "A-001" })];
    const result = pickStandSearchMatches([], aliquotMatches, [match()]);

    expect(result.matchType).toBe("aliquot_number");
    expect(result.matches).toBe(aliquotMatches);
  });

  it("falls back to patient_number when no lvl or aliquot matches", () => {
    const patientMatches = [
      match({ patient_number: "P-001" }),
      match({ id: "sample-2", patient_number: "P-001", stand_id: "stand-2" }),
    ];
    const result = pickStandSearchMatches([], [], patientMatches);

    expect(result.matchType).toBe("patient_number");
    expect(result.matches).toBe(patientMatches);
  });

  it("returns null match_type and empty matches when nothing matches", () => {
    const result = pickStandSearchMatches([], [], []);

    expect(result.matchType).toBeNull();
    expect(result.matches).toEqual([]);
  });
});
