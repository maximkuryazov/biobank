"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { AliquotUpsertPatch, Stand } from "@/contexts/DraftProvider";
import { apiClient } from "@/lib/api/client";
import type { BackendBiomaterial } from "@/lib/api/biomaterials";
import type { StandRequisitesValue } from "./useStandRequisites";
import { buildSequentialPlacedCoords, findNextFreeCoord, type Direction } from "../lib/gridPath";
import type { InputMode } from "../lib/inputMode";
import { activeRowCoords } from "../lib/seriesRow";
import {
  activeStandEntryAt,
  countNewPlacedAliquots,
  deriveCells,
  isCountableSeriesAliquot,
  isNewEntryAt,
  occupiedCoords,
  type CellView,
} from "../lib/seriesCells";

export type ActiveField = "lvl" | "csp";

export type SeriesDialog =
  | { kind: "none" }
  | { kind: "cspDuplicate"; code: string; pendingLvl: string };

interface SeriesState {
  standId: string | null;
  standRows: number;
  standCols: number;
  direction: Direction;
  startCell: string;
  selectedCoord: string | null;
  activeField: ActiveField;
  scanInputLvl: string;
  scanInputCsp: string;
  selectedBiomaterial: string;
  dialog: SeriesDialog;
  resumeCoord: string | null;
}

type Action =
  | { type: "SELECT_STAND"; standId: string | null; rows: number; cols: number; inputMode: InputMode }
  | { type: "SET_START_CELL"; value: string; selectedCoord: string | null | undefined }
  | { type: "SET_DIRECTION"; value: Direction; selectedCoord: string | null | undefined }
  | { type: "SELECT_CELL"; coord: string; field: ActiveField }
  | { type: "REMOVE_FROM_SERIES"; coord: string; inputMode: InputMode }
  | { type: "REMOVE_MANY_FROM_SERIES"; coords: string[]; inputMode: InputMode }
  | { type: "APPLIED_SEQUENTIAL"; nextCoord: string | null; inputMode: InputMode }
  | { type: "SET_SCAN_INPUT"; field: ActiveField; value: string }
  | { type: "SET_BIOMATERIAL"; value: string }
  | { type: "DIALOG_CSP_DUPLICATE"; code: string; pendingLvl: string }
  | { type: "DIALOG_CLOSE" }
  | { type: "RESUME_AFTER_EDIT" };

function firstFieldForMode(inputMode: InputMode): ActiveField {
  return inputMode === "barcode_only" ? "csp" : "lvl";
}

function fieldForCellSelection(inputMode: InputMode, cellHasLvl: boolean): ActiveField {
  if (inputMode === "barcode_only") return "csp";
  if (inputMode === "lvl_only") return "lvl";
  return cellHasLvl ? "csp" : "lvl";
}

function buildInitialState(): SeriesState {
  return {
    standId: null,
    standRows: 0,
    standCols: 0,
    direction: "row",
    startCell: "A1",
    selectedCoord: null,
    activeField: "lvl",
    scanInputLvl: "",
    scanInputCsp: "",
    selectedBiomaterial: "",
    dialog: { kind: "none" },
    resumeCoord: null,
  };
}

function reducer(state: SeriesState, action: Action): SeriesState {
  switch (action.type) {
    case "SELECT_STAND":
      return {
        ...state,
        standId: action.standId,
        standRows: action.rows,
        standCols: action.cols,
        selectedCoord: null,
        activeField: firstFieldForMode(action.inputMode),
        scanInputLvl: "",
        scanInputCsp: "",
        startCell: "A1",
        dialog: { kind: "none" },
        resumeCoord: null,
      };

    case "SET_START_CELL": {
      const next = { ...state, startCell: action.value, scanInputLvl: "", scanInputCsp: "" };
      if (action.selectedCoord !== undefined) next.selectedCoord = action.selectedCoord;
      return next;
    }

    case "SET_DIRECTION": {
      const next = { ...state, direction: action.value };
      if (action.selectedCoord !== undefined) next.selectedCoord = action.selectedCoord;
      return next;
    }

    case "SELECT_CELL": {
      const isNavigatingAway = state.selectedCoord !== null && state.selectedCoord !== action.coord;
      const resumeCoord =
        isNavigatingAway && state.resumeCoord === null ? state.selectedCoord : state.resumeCoord;
      return {
        ...state,
        selectedCoord: action.coord,
        activeField: action.field,
        scanInputLvl: "",
        scanInputCsp: "",
        resumeCoord,
      };
    }

    case "REMOVE_FROM_SERIES": {
      if (state.selectedCoord !== action.coord) return state;
      return {
        ...state,
        selectedCoord: null,
        activeField: firstFieldForMode(action.inputMode),
        scanInputLvl: "",
        scanInputCsp: "",
        resumeCoord: null,
      };
    }

    case "REMOVE_MANY_FROM_SERIES": {
      const coordSet = new Set(action.coords.map((c) => c.toUpperCase()));
      if (!state.selectedCoord || !coordSet.has(state.selectedCoord.toUpperCase())) return state;
      return {
        ...state,
        selectedCoord: null,
        activeField: firstFieldForMode(action.inputMode),
        scanInputLvl: "",
        scanInputCsp: "",
        resumeCoord: null,
      };
    }

    case "APPLIED_SEQUENTIAL":
      return {
        ...state,
        selectedCoord: action.nextCoord,
        activeField: firstFieldForMode(action.inputMode),
        scanInputLvl: "",
        scanInputCsp: "",
        dialog: { kind: "none" },
        resumeCoord: null,
      };

    case "RESUME_AFTER_EDIT": {
      if (!state.resumeCoord) return state;
      return { ...state, selectedCoord: state.resumeCoord, resumeCoord: null };
    }

    case "SET_SCAN_INPUT":
      return action.field === "lvl"
        ? { ...state, scanInputLvl: action.value }
        : { ...state, scanInputCsp: action.value };

    case "SET_BIOMATERIAL":
      return { ...state, selectedBiomaterial: action.value };

    case "DIALOG_CSP_DUPLICATE":
      return {
        ...state,
        dialog: { kind: "cspDuplicate", code: action.code, pendingLvl: action.pendingLvl },
      };

    case "DIALOG_CLOSE":
      return { ...state, dialog: { kind: "none" }, scanInputLvl: "", scanInputCsp: "" };

    default:
      return state;
  }
}

interface UseSeriesControllerArgs {
  activeStand: Stand | null;
  stands: Stand[];
  biomaterials: BackendBiomaterial[];
  standRequisites: StandRequisitesValue;
  existingAliquotCodes: Set<string> | undefined;
  upsertAtCoordinate: (coordinate: string, patch: AliquotUpsertPatch) => void;
  removeAtCoordinate: (coordinate: string) => void;
  removeManyAtCoordinates: (coordinates: string[]) => void;
  inputMode: InputMode;
  onInputModeChange: (value: InputMode) => void;
}

interface ExcludeCoord {
  standId: string;
  coordinate: string;
}

function isSameCell(standId: string, coordinate: string, exclude: ExcludeCoord | undefined): boolean {
  return !!exclude && exclude.standId === standId && exclude.coordinate.toUpperCase() === coordinate.toUpperCase();
}

function isLvlUsedLocally(lvl: string, stands: Stand[], exclude?: ExcludeCoord): boolean {
  return stands.some((s) =>
    s.aliquots.some((a) => !a.existing && a.lvl === lvl && !isSameCell(s.id, a.coordinate, exclude)),
  );
}

function isCspUsedLocally(csp: string, stands: Stand[], exclude?: ExcludeCoord): boolean {
  return stands.some((s) =>
    s.aliquots.some((a) => !a.existing && a.manufacturer_code === csp && !isSameCell(s.id, a.coordinate, exclude)),
  );
}

function findLvlConflictStandBarcode(lvl: string, stands: Stand[], exclude?: ExcludeCoord): string | null {
  const stand = stands.find((s) =>
    s.aliquots.some((a) => !a.existing && a.lvl === lvl && !isSameCell(s.id, a.coordinate, exclude)),
  );
  return stand?.barcode ?? null;
}

function findCspConflictStandBarcode(csp: string, stands: Stand[], exclude?: ExcludeCoord): string | null {
  const stand = stands.find((s) =>
    s.aliquots.some((a) => !a.existing && a.manufacturer_code === csp && !isSameCell(s.id, a.coordinate, exclude)),
  );
  return stand?.barcode ?? null;
}

export function useSeriesController({
  activeStand,
  stands,
  biomaterials,
  standRequisites,
  existingAliquotCodes,
  upsertAtCoordinate,
  removeAtCoordinate,
  removeManyAtCoordinates,
  inputMode,
  onInputModeChange,
}: UseSeriesControllerArgs) {
  const [state, reduce] = useReducer(reducer, undefined, buildInitialState);

  useEffect(() => {
    if (biomaterials.length === 0 || state.selectedBiomaterial) return;
    reduce({ type: "SET_BIOMATERIAL", value: biomaterials[0].id });
  }, [biomaterials, state.selectedBiomaterial]);

  useEffect(() => {
    const standId = activeStand?.id ?? null;
    if (standId === state.standId) return;
    reduce({
      type: "SELECT_STAND",
      standId,
      rows: activeStand?.rows ?? 0,
      cols: activeStand?.columns ?? 0,
      inputMode,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStand?.id, activeStand?.rows, activeStand?.columns]);

  const [lvlCheck, setLvlCheck] = useState<{ value: string; checking: boolean; exists: boolean }>({
    value: "",
    checking: false,
    exists: false,
  });
  const lvlCheckRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lvlCheckSeqRef = useRef("");

  const checkLvlRemote = useCallback(async (value: string) => {
    lvlCheckSeqRef.current = value;
    setLvlCheck({ value, checking: true, exists: false });
    try {
      const res = await apiClient.get<{ exists: boolean }>("/samples/check-lvl", { lvl: value });
      if (lvlCheckSeqRef.current === value) {
        setLvlCheck({ value, checking: false, exists: res.exists });
      }
    } catch {
      if (lvlCheckSeqRef.current === value) {
        setLvlCheck({ value, checking: false, exists: false });
      }
    }
  }, []);

  useEffect(() => {
    const trimmed = state.scanInputLvl.trim();
    if (lvlCheckRef.current) clearTimeout(lvlCheckRef.current);
    if (!trimmed) {
      setLvlCheck({ value: "", checking: false, exists: false });
      return;
    }
    lvlCheckRef.current = setTimeout(() => {
      void checkLvlRemote(trimmed);
    }, 400);
    return () => {
      if (lvlCheckRef.current) clearTimeout(lvlCheckRef.current);
    };
  }, [state.scanInputLvl, checkLvlRemote]);

  const currentExclude: ExcludeCoord | undefined =
    activeStand && state.selectedCoord ? { standId: activeStand.id, coordinate: state.selectedCoord } : undefined;

  const lvlBlocked = useCallback(
    (value: string): boolean => {
      const trimmed = value.trim();
      if (!trimmed) return false;
      if (isLvlUsedLocally(trimmed, stands, currentExclude)) return true;
      return lvlCheck.value === trimmed && lvlCheck.exists;
    },
    [stands, lvlCheck, currentExclude],
  );

  const cspBlocked = useCallback(
    (value: string): boolean => {
      const trimmed = value.trim();
      if (!trimmed) return false;
      return isCspUsedLocally(trimmed, stands, currentExclude) || !!existingAliquotCodes?.has(trimmed);
    },
    [stands, existingAliquotCodes, currentExclude],
  );

  const biomaterialName = useCallback(
    (id: string) => biomaterials.find((b) => b.id === id)?.name ?? "",
    [biomaterials],
  );

  const applyToCoordinate = useCallback(
    (coord: string, lvl: string, csp: string) => {
      if (!activeStand) return;
      const isNew = isNewEntryAt(activeStand, coord);
      const patch: Parameters<typeof upsertAtCoordinate>[1] = {};
      if (lvl) patch.lvl = lvl;
      if (csp) patch.manufacturer_code = csp;
      if (isNew) {
        patch.biomaterial_type_id = state.selectedBiomaterial;
        patch.biomaterial_type_name = biomaterialName(state.selectedBiomaterial);
      }
      upsertAtCoordinate(coord, patch);
    },
    [activeStand, state.selectedBiomaterial, biomaterialName, upsertAtCoordinate],
  );

  const setComment = useCallback(
    (value: string) => {
      const coord = state.selectedCoord;
      if (!coord || !activeStand) return;
      const isNew = isNewEntryAt(activeStand, coord);
      const patch: Parameters<typeof upsertAtCoordinate>[1] = { comment: value };
      if (isNew) {
        patch.biomaterial_type_id = state.selectedBiomaterial;
        patch.biomaterial_type_name = biomaterialName(state.selectedBiomaterial);
      }
      upsertAtCoordinate(coord, patch);
    },
    [state.selectedCoord, state.selectedBiomaterial, activeStand, biomaterialName, upsertAtCoordinate],
  );

  const commitPair = useCallback(
    (lvl: string, csp: string, skipDupCheck = false) => {
      const coord = state.selectedCoord;
      if (!coord || !activeStand) return;
      const trimLvl = lvl.trim();
      const trimCsp = csp.trim();
      if (!trimLvl && !trimCsp) return;
      if (!skipDupCheck) {
        if (trimLvl && lvlBlocked(trimLvl)) return;
        if (trimCsp && cspBlocked(trimCsp)) {
          reduce({ type: "DIALOG_CSP_DUPLICATE", code: trimCsp, pendingLvl: trimLvl });
          return;
        }
      }
      applyToCoordinate(coord, trimLvl, trimCsp);
      if (state.resumeCoord) {
        reduce({ type: "APPLIED_SEQUENTIAL", nextCoord: state.resumeCoord, inputMode });
        return;
      }
      const occupied = occupiedCoords(activeStand);
      occupied.add(coord);
      const nextCoord = findNextFreeCoord(coord, state.standRows, state.standCols, occupied, state.direction);
      reduce({ type: "APPLIED_SEQUENTIAL", nextCoord, inputMode });
    },
    [state, activeStand, lvlBlocked, cspBlocked, applyToCoordinate, inputMode, reduce],
  );

  const submitLvl = useCallback(() => {
    if (!state.selectedCoord) return;
    commitPair(state.scanInputLvl, "");
  }, [state.selectedCoord, state.scanInputLvl, commitPair]);

  const submitCsp = useCallback(() => {
    if (!state.selectedCoord) return;
    if (inputMode === "both") {
      if (!state.scanInputLvl.trim() && !state.scanInputCsp.trim()) return;
      commitPair(state.scanInputLvl, state.scanInputCsp);
      return;
    }
    if (!state.scanInputCsp.trim()) return;
    commitPair("", state.scanInputCsp);
  }, [state, inputMode, commitPair]);

  const confirmCspDuplicate = useCallback(() => {
    if (state.dialog.kind !== "cspDuplicate") return;
    const { code, pendingLvl } = state.dialog;
    reduce({ type: "DIALOG_CLOSE" });
    commitPair(pendingLvl, code, true);
  }, [state.dialog, commitPair, reduce]);

  const cancelDialog = useCallback(() => reduce({ type: "DIALOG_CLOSE" }), [reduce]);

  const resumeAfterEdit = useCallback(() => reduce({ type: "RESUME_AFTER_EDIT" }), [reduce]);

  const setInputMode = onInputModeChange;

  const seqNewPlacedCount = useMemo(() => {
    if (!activeStand) return 0;
    return countNewPlacedAliquots(activeStand);
  }, [activeStand]);

  const setStartCell = useCallback(
    (value: string) => {
      if (!activeStand) return;
      const occupied = occupiedCoords(activeStand);
      const firstFree = findNextFreeCoord(value, state.standRows, state.standCols, occupied, state.direction);
      reduce({ type: "SET_START_CELL", value, selectedCoord: firstFree });
    },
    [state, activeStand, reduce],
  );

  const setDirection = useCallback(
    (value: Direction) => {
      if (seqNewPlacedCount > 0) {
        reduce({ type: "SET_DIRECTION", value, selectedCoord: undefined });
        return;
      }
      if (!activeStand) return;
      const occupied = occupiedCoords(activeStand);
      const firstFree = findNextFreeCoord(state.startCell, state.standRows, state.standCols, occupied, value);
      reduce({ type: "SET_DIRECTION", value, selectedCoord: firstFree });
    },
    [state, activeStand, seqNewPlacedCount, reduce],
  );

  const selectCell = useCallback(
    (coord: string) => {
      if (!activeStand) return;
      const entry = activeStandEntryAt(activeStand, coord);
      if (entry?.reserved) return;
      const field = fieldForCellSelection(inputMode, !!entry?.lvl);
      reduce({ type: "SELECT_CELL", coord, field });
    },
    [activeStand, inputMode, reduce],
  );

  const removeFromSeries = useCallback(
    (coord: string) => {
      removeAtCoordinate(coord);
      reduce({ type: "REMOVE_FROM_SERIES", coord, inputMode });
    },
    [removeAtCoordinate, inputMode, reduce],
  );

  const removeManyFromSeries = useCallback(
    (coords: string[]) => {
      if (coords.length === 0) return;
      removeManyAtCoordinates(coords);
      reduce({ type: "REMOVE_MANY_FROM_SERIES", coords, inputMode });
    },
    [removeManyAtCoordinates, inputMode, reduce],
  );

  const setScanInput = useCallback(
    (field: ActiveField, value: string) => reduce({ type: "SET_SCAN_INPUT", field, value }),
    [reduce],
  );

  const setBiomaterial = useCallback((value: string) => reduce({ type: "SET_BIOMATERIAL", value }), [reduce]);

  const cells: Map<string, CellView> = useMemo(() => {
    if (!activeStand) return new Map();
    return deriveCells(activeStand, { selectedCoord: state.selectedCoord });
  }, [activeStand, state.selectedCoord]);

  const orderedSeriesCoords = useMemo(() => {
    if (!activeStand) return [];
    const cardCoords = new Set<string>();
    for (const a of activeStand.aliquots) {
      if (!isCountableSeriesAliquot(a)) continue;
      cardCoords.add(a.coordinate.toUpperCase());
    }
    return buildSequentialPlacedCoords(cardCoords, "A1", state.direction, state.standRows, state.standCols);
  }, [activeStand, state.direction, state.standRows, state.standCols]);

  const rowCoords = useMemo(
    () => activeRowCoords(orderedSeriesCoords, state.selectedCoord),
    [orderedSeriesCoords, state.selectedCoord],
  );

  const counts = useMemo(() => {
    let filledCount = 0;
    let freeCount = 0;
    cells.forEach((cell) => {
      if (cell.status === "reserved") return;
      if (cell.lvl || cell.csp) filledCount += 1;
      else freeCount += 1;
    });
    return { filledCount, freeCount };
  }, [cells]);

  const scanLvlBlocked = lvlBlocked(state.scanInputLvl);
  const scanCspDuplicate = cspBlocked(state.scanInputCsp);
  const scanLvlConflictStandBarcode = state.scanInputLvl.trim()
    ? findLvlConflictStandBarcode(state.scanInputLvl.trim(), stands, currentExclude)
    : null;
  const scanCspConflictStandBarcode = state.scanInputCsp.trim()
    ? findCspConflictStandBarcode(state.scanInputCsp.trim(), stands, currentExclude)
    : null;
  const selectedCell = state.selectedCoord ? (cells.get(state.selectedCoord) ?? null) : null;
  const selectedComment =
    activeStand && state.selectedCoord
      ? (activeStandEntryAt(activeStand, state.selectedCoord)?.comment ?? "")
      : "";
  const removeAllFromSeries = useCallback(() => {
    if (!activeStand) return;
    const coordsToRemove = rowCoords.filter((coord) => {
      const entry = activeStandEntryAt(activeStand, coord);
      return !!entry && !entry.pendingDelete;
    });
    removeManyFromSeries(coordsToRemove);
  }, [rowCoords, activeStand, removeManyFromSeries]);

  const isStartSelectable = true;
  const standSelected = !!activeStand;

  return {
    state,
    cells,
    counts,
    rowCoords,
    selectedCell,
    selectedComment,
    isStartSelectable,
    standSelected,
    lvlCheck,
    scanLvlBlocked,
    scanCspDuplicate,
    scanLvlConflictStandBarcode,
    scanCspConflictStandBarcode,
    setInputMode,
    setStartCell,
    setDirection,
    selectCell,
    removeFromSeries,
    removeAllFromSeries,
    setScanInput,
    setBiomaterial,
    setComment,
    submitLvl,
    submitCsp,
    confirmCspDuplicate,
    cancelDialog,
    resumeAfterEdit,
  };
}
