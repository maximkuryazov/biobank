const LVL_PREFIX_RE = /^(lvl|лвл)/i;

export function inferStandSize(barcode: string): {
  rows: number;
  columns: number;
} {
  if (LVL_PREFIX_RE.test(barcode.trim())) {
    return { rows: 6, columns: 8 };
  }
  return { rows: 9, columns: 9 };
}

export function inferStandSizeFromCapacity(capacity?: number | null): {
  rows: number;
  columns: number;
} | null {
  switch (capacity) {
    case 48:
      return { rows: 6, columns: 8 };
    case 81:
      return { rows: 9, columns: 9 };
    case 96:
      return { rows: 8, columns: 12 };
    default:
      return null;
  }
}

export function inferStandCapacity(barcode: string): number {
  const { rows, columns } = inferStandSize(barcode);
  return rows * columns;
}
