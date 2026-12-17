export type StandSearchMatchType = "lvl" | "aliquot_number" | "patient_number";

export interface StandSearchSampleMatch {
  id: string;
  aliquot_number: string | null;
  lvl: string | null;
  patient_number: string | null;
  rack_position: string | null;
  stand_id: string;
}

export interface StandSearchPick {
  matches: StandSearchSampleMatch[];
  matchType: StandSearchMatchType | null;
}

export function pickStandSearchMatches(
  lvlMatches: StandSearchSampleMatch[],
  aliquotMatches: StandSearchSampleMatch[],
  patientMatches: StandSearchSampleMatch[],
): StandSearchPick {
  if (lvlMatches.length > 0) return { matches: lvlMatches, matchType: "lvl" };
  if (aliquotMatches.length > 0)
    return { matches: aliquotMatches, matchType: "aliquot_number" };
  if (patientMatches.length > 0)
    return { matches: patientMatches, matchType: "patient_number" };
  return { matches: [], matchType: null };
}
