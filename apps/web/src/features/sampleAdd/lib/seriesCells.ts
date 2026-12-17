import type { AliquotEntry, Stand } from "@/contexts/DraftProvider";
import { buildAllCoords } from "./gridPath";
import { isReservedAliquot } from "./reservedCell";

export type CellStatus =
  | "empty"
  | "queued"
  | "active"
  | "filledLvl"
  | "filledCsp"
  | "filledBoth"
  | "reserved";

export interface CellView {
  coordinate: string;
  status: CellStatus;
  lvl: string | null;
  csp: string | null;
  biomaterialTypeId: string | null;
  aliquotId: string | null;
  existing: boolean;
  pendingDelete: boolean;
  comment: string | null;
}

export function cellStatusAfterCode(lvl: string | null, csp: string | null): CellStatus {
  if (lvl && csp) return "filledBoth";
  if (lvl) return "filledLvl";
  if (csp) return "filledCsp";
  return "queued";
}

export function isAliquotSaveable(input: {
  lvl: string | null;
  csp: string | null;
  biomaterialTypeId: string | null;
  coordinateOccupiedByExisting: boolean;
}): boolean {
  const hasAnyCode = !!input.lvl || !!input.csp;
  return hasAnyCode && !!input.biomaterialTypeId && !input.coordinateOccupiedByExisting;
}

export function existingOccupiedCoords(stand: Stand): Set<string> {
  const set = new Set<string>();
  for (const a of stand.aliquots) {
    if (a.existing && a.placed && a.coordinate && !a.pendingDelete) set.add(a.coordinate.toUpperCase());
  }
  return set;
}

export type CardStatus = "existing" | "ready" | "error";

export function cardStatus(
  cell: CellView | null,
  isDuplicateLvl: boolean,
  isCoordinateOccupiedByExisting: boolean,
): CardStatus {
  if (cell?.existing) return "existing";
  if (isDuplicateLvl) return "error";
  const saveable = isAliquotSaveable({
    lvl: cell?.lvl ?? null,
    csp: cell?.csp ?? null,
    biomaterialTypeId: cell?.biomaterialTypeId ?? null,
    coordinateOccupiedByExisting: isCoordinateOccupiedByExisting,
  });
  if (!saveable) return "error";
  return "ready";
}

export function isCountableSeriesAliquot(a: AliquotEntry): boolean {
  if (!a.placed || !a.coordinate) return false;
  if (a.reserved || isReservedAliquot(a.manufacturer_code)) return false;
  return !!a.lvl || !!a.manufacturer_code;
}

export function countNewPlacedAliquots(stand: Stand): number {
  let count = 0;
  for (const a of stand.aliquots) {
    if (!a.existing && isCountableSeriesAliquot(a)) count += 1;
  }
  return count;
}

export function lvlDuplicateCoordsInStand(stands: Stand[], standId: string): Set<string> {
  const lvlCounts = new Map<string, number>();
  for (const s of stands) {
    for (const a of s.aliquots) {
      if (!a.placed || a.pendingDelete) continue;
      const lvl = a.lvl.trim();
      if (!lvl) continue;
      lvlCounts.set(lvl, (lvlCounts.get(lvl) ?? 0) + 1);
    }
  }
  const coords = new Set<string>();
  const activeStand = stands.find((s) => s.id === standId);
  if (!activeStand) return coords;
  for (const a of activeStand.aliquots) {
    if (!a.placed || !a.coordinate || a.pendingDelete) continue;
    const lvl = a.lvl.trim();
    if (!lvl) continue;
    if ((lvlCounts.get(lvl) ?? 0) > 1) coords.add(a.coordinate.toUpperCase());
  }
  return coords;
}

export function occupiedCoords(stand: Stand): Set<string> {
  const set = new Set<string>();
  for (const a of stand.aliquots) {
    if (a.placed && a.coordinate && !a.pendingDelete) set.add(a.coordinate.toUpperCase());
  }
  return set;
}

export function activeStandEntryAt(stand: Stand, coordinate: string) {
  const coord = coordinate.toUpperCase();
  const atCoord = stand.aliquots.filter((a) => a.placed && a.coordinate.toUpperCase() === coord);
  return atCoord.find((a) => !a.pendingDelete) ?? atCoord[0] ?? null;
}

export function isNewEntryAt(stand: Stand, coordinate: string): boolean {
  const entry = activeStandEntryAt(stand, coordinate);
  return !entry || !!entry.pendingDelete;
}

interface DeriveCellsOptions {
  selectedCoord: string | null;
}

export function deriveCells(stand: Stand, options: DeriveCellsOptions): Map<string, CellView> {
  const map = new Map<string, CellView>();
  for (const coord of buildAllCoords(stand.rows, stand.columns)) {
    map.set(coord, {
      coordinate: coord,
      status: "empty",
      lvl: null,
      csp: null,
      biomaterialTypeId: null,
      aliquotId: null,
      existing: false,
      pendingDelete: false,
      comment: null,
    });
  }

  for (const a of stand.aliquots) {
    if (!a.placed || !a.coordinate) continue;
    const coord = a.coordinate.toUpperCase();
    if (!map.has(coord)) continue;
    if (isReservedAliquot(a.manufacturer_code) || a.reserved) {
      map.set(coord, {
        coordinate: coord,
        status: "reserved",
        lvl: null,
        csp: null,
        biomaterialTypeId: null,
        aliquotId: a.id,
        existing: !!a.existing,
        pendingDelete: false,
        comment: null,
      });
      continue;
    }
    const lvl = a.lvl || null;
    const csp = a.manufacturer_code || null;
    map.set(coord, {
      coordinate: coord,
      status: cellStatusAfterCode(lvl, csp),
      lvl,
      csp,
      biomaterialTypeId: a.biomaterial_type_id || stand.batch.biomaterial_type_id || null,
      aliquotId: a.id,
      existing: !!a.existing,
      pendingDelete: !!a.pendingDelete,
      comment: a.comment || null,
    });
  }

  if (options.selectedCoord) {
    const cell = map.get(options.selectedCoord);
    if (cell && cell.status !== "reserved") {
      map.set(options.selectedCoord, { ...cell, status: "active" });
    }
  }

  return map;
}
