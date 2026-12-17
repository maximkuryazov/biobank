export function activeRowCoords(coords: string[], selectedCoord: string | null): string[] {
  if (!selectedCoord) return [];
  const row = selectedCoord.charAt(0).toUpperCase();
  return coords.filter((coord) => coord.charAt(0).toUpperCase() === row);
}

export interface NumberedRowCoord {
  coord: string;
  number: number;
}

export function numberRowCoords(coords: string[]): NumberedRowCoord[] {
  return [...coords]
    .sort((a, b) => Number.parseInt(a.slice(1), 10) - Number.parseInt(b.slice(1), 10))
    .map((coord, idx) => ({ coord, number: idx + 1 }));
}
