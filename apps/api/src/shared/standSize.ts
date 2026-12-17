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

export function inferStandCapacity(barcode: string): number {
  const { rows, columns } = inferStandSize(barcode);
  return rows * columns;
}
