export function computeOccupancyPct(occupied: number, capacity: number): number {
  if (capacity <= 0) return 0;
  return Math.round((occupied / capacity) * 100);
}
