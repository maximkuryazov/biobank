export type Direction = "row" | "col";

export function buildAllCoords(rows: number, cols: number): string[] {
  const result: string[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 1; c <= cols; c++) {
      result.push(`${String.fromCharCode(65 + r)}${c}`);
    }
  }
  return result;
}

export function nextCoordInDirection(
  coord: string,
  direction: Direction,
  rows: number,
  cols: number,
): string | null {
  const rowIdx = coord.charCodeAt(0) - 65;
  const colIdx = Number.parseInt(coord.slice(1), 10) - 1;
  if (direction === "row") {
    const nextCol = colIdx + 1;
    if (nextCol < cols) return `${String.fromCharCode(65 + rowIdx)}${nextCol + 1}`;
    const nextRow = rowIdx + 1;
    if (nextRow < rows) return `${String.fromCharCode(65 + nextRow)}1`;
    return null;
  }
  const nextRow = rowIdx + 1;
  if (nextRow < rows) return `${String.fromCharCode(65 + nextRow)}${colIdx + 1}`;
  const nextCol = colIdx + 1;
  if (nextCol < cols) return `A${nextCol + 1}`;
  return null;
}

export function findNextFreeCoord(
  from: string,
  rows: number,
  cols: number,
  blocked: Set<string>,
  direction: Direction = "row",
): string | null {
  let cur: string | null = from;
  while (cur !== null) {
    if (!blocked.has(cur)) return cur;
    cur = nextCoordInDirection(cur, direction, rows, cols);
  }
  return null;
}

export function buildSequentialPlacedCoords(
  occupied: Set<string>,
  startCell: string,
  direction: Direction,
  rows: number,
  cols: number,
): string[] {
  const result: string[] = [];
  let cur: string | null = startCell;
  while (cur !== null) {
    if (occupied.has(cur)) result.push(cur);
    cur = nextCoordInDirection(cur, direction, rows, cols);
  }
  return result;
}
