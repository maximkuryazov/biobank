export type InputMode = "barcode_only" | "lvl_only" | "both";

const STORAGE_KEY = "sampleAdd.inputMode";

const LEGACY_ALIASES: Record<string, InputMode> = {
  barcode_only: "barcode_only",
  csp_only: "barcode_only",
  lvl_only: "lvl_only",
  both: "both",
};

export function normalizeInputMode(value: string | null | undefined): InputMode {
  if (value && value in LEGACY_ALIASES) return LEGACY_ALIASES[value];
  return "barcode_only";
}

export function readStoredInputMode(): InputMode {
  if (typeof window === "undefined") return "barcode_only";
  const raw = localStorage.getItem(STORAGE_KEY);
  const normalized = normalizeInputMode(raw);
  if (raw !== normalized) localStorage.setItem(STORAGE_KEY, normalized);
  return normalized;
}

export function writeStoredInputMode(mode: InputMode): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, mode);
}
