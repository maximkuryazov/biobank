export const SAMPLE_STATUS = {
  STORED: "stored",
  IN_USE: "in_use",
  TRANSFERRED: "transferred",
  DISPOSED: "disposed",
} as const;

export type SampleStatus = (typeof SAMPLE_STATUS)[keyof typeof SAMPLE_STATUS];

export const SAMPLE_STATUS_LABELS: Record<SampleStatus, string> = {
  [SAMPLE_STATUS.STORED]: "Хранится",
  [SAMPLE_STATUS.IN_USE]: "В работе",
  [SAMPLE_STATUS.TRANSFERRED]: "Передан",
  [SAMPLE_STATUS.DISPOSED]: "Утилизирован",
};

export const SAMPLE_STATUS_VARIANTS = {
  [SAMPLE_STATUS.STORED]: {
    label: "Хранится",
    colorPalette: "green",
  },
  [SAMPLE_STATUS.IN_USE]: {
    label: "В работе",
    colorPalette: "yellow",
  },
  [SAMPLE_STATUS.TRANSFERRED]: {
    label: "Передан",
    colorPalette: "purple",
  },
  [SAMPLE_STATUS.DISPOSED]: {
    label: "Утилизирован",
    colorPalette: "red",
  },
} as const;
