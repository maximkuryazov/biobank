"use client";

import type {
  AliquotDraftBody,
  DraftBatchDefaults,
  DraftStand,
} from "@biobank/types";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from "react";
import { draftsApi } from "@/lib/api/drafts";
import { generateUUID } from "@/utils/uuid";

export interface AliquotOriginal {
  lvl: string;
  manufacturer_code: string;
  biomaterial_type_id: string;
  comment: string;
}

export interface AliquotEntry {
  id: string;
  dbId?: string;
  manufacturer_code: string;
  lvl: string;
  biomaterial_type_id: string;
  biomaterial_type_name: string;
  location_id: string;
  location_name: string;
  biobank_storage_id: string;
  biobank_storage_name: string;
  temperature: number | null;
  shelf: string;
  rack: string;
  cell: string;
  coordinate: string;
  placed: boolean;
  existing?: boolean;
  reserved?: boolean;
  queued?: boolean;
  comment?: string;
  modified?: boolean;
  pendingDelete?: boolean;
  original?: AliquotOriginal;
}

export type AliquotUpsertPatch = Partial<
  Pick<
    AliquotEntry,
    | "manufacturer_code"
    | "lvl"
    | "biomaterial_type_id"
    | "biomaterial_type_name"
    | "location_id"
    | "location_name"
    | "biobank_storage_id"
    | "biobank_storage_name"
    | "shelf"
    | "rack"
    | "cell"
    | "comment"
  >
>;

export interface Stand {
  id: string;
  barcode: string;
  standTypeId: string | null;
  rows: number;
  columns: number;
  batch: DraftBatchDefaults;
  purpose?: string;
  originalPurpose?: string;
  aliquots: AliquotEntry[];
}

export type DraftStatus =
  | "loading"
  | "restored"
  | "clean"
  | "dirty"
  | "saving";

export const EMPTY_BATCH: DraftBatchDefaults = {
  biomaterial_type_id: "",
  location_id: "",
  biobank_storage_id: "",
  shelf: "",
  rack: "",
  cell: "",
  temperature: "",
};

export interface DraftBodyState {
  project_id: string;
  batch: DraftBatchDefaults;
  stands: Stand[];
  unplacedAliquots?: AliquotEntry[];
  activeStandId: string;
}

const EMPTY_BODY: DraftBodyState = {
  project_id: "",
  batch: EMPTY_BATCH,
  stands: [],
  unplacedAliquots: [],
  activeStandId: "",
};

export function nextFreeCoordinate(stand: Stand): string | null {
  const occupied = new Set(
    stand.aliquots
      .filter((a) => a.placed && a.coordinate)
      .map((a) => a.coordinate.toUpperCase()),
  );
  for (let r = 0; r < stand.rows; r++) {
    for (let c = 1; c <= stand.columns; c++) {
      const coord = `${String.fromCharCode(65 + r)}${c}`;
      if (!occupied.has(coord)) return coord;
    }
  }
  return null;
}

type Action =
  | { type: "SET_PROJECT"; project_id: string }
  | { type: "SET_BATCH_FIELD"; field: keyof DraftBatchDefaults; value: string }
  | {
      type: "SET_STAND_BATCH_FIELD";
      field: keyof DraftBatchDefaults;
      value: string;
    }
  | { type: "SET_STAND_PURPOSE"; standId: string; value: string }
  | { type: "SET_ACTIVE_STAND"; standId: string }
  | { type: "ADD_STAND"; stand: Stand }
  | { type: "REMOVE_STAND"; standId: string }
  | { type: "SET_UNPLACED"; aliquots: AliquotEntry[] }
  | { type: "SET_STANDS"; stands: Stand[] }
  | { type: "RESET" }
  | { type: "HYDRATE"; body: DraftBodyState }
  | {
      type: "ADD_SINGLE_ALIQUOT_TO_ACTIVE";
      aliquot: Omit<AliquotEntry, "coordinate" | "placed" | "queued">;
    }
  | {
      type: "MOVE_QUEUED";
      fromCoordinate: string;
      toCoordinate: string;
      standId: string;
    }
  | { type: "CONFIRM_QUEUED"; standId: string }
  | {
      type: "UPSERT_ALIQUOT_AT_COORDINATE";
      coordinate: string;
      patch: AliquotUpsertPatch;
    }
  | { type: "REMOVE_ALIQUOTS_AT"; standId: string; coordinates: string[] }
  | { type: "MARK_ALIQUOT_PENDING_DELETE"; standId: string; aliquotId: string }
  | { type: "DROP_DELETED_ALIQUOTS"; dbIds: string[] }
  | { type: "MARK_ALIQUOTS_SAVED"; dbIds: string[] }
  | {
      type: "MARK_STAND_ALIQUOTS_COMMITTED";
      standId: string;
      samples: Array<{
        coordinate: string;
        dbId: string;
        lvl: string;
        manufacturer_code: string;
        biomaterial_type_id: string;
        comment: string;
      }>;
    };

export function bodyReducer(state: DraftBodyState, action: Action): DraftBodyState {
  switch (action.type) {
    case "SET_PROJECT":
      return { ...state, project_id: action.project_id };
    case "SET_BATCH_FIELD":
      return {
        ...state,
        batch: { ...state.batch, [action.field]: action.value },
      };
    case "SET_STAND_BATCH_FIELD": {
      if (!state.activeStandId) return state;
      return {
        ...state,
        stands: state.stands.map((s) =>
          s.id === state.activeStandId
            ? { ...s, batch: { ...s.batch, [action.field]: action.value } }
            : s,
        ),
      };
    }
    case "SET_STAND_PURPOSE": {
      return {
        ...state,
        stands: state.stands.map((s) => {
          if (s.id !== action.standId) return s;
          const purposeChanged = action.value !== (s.originalPurpose ?? "");
          return {
            ...s,
            purpose: action.value,
            aliquots: purposeChanged
              ? s.aliquots.map((a) =>
                  a.existing ? { ...a, modified: true } : a,
                )
              : s.aliquots,
          };
        }),
      };
    }
    case "SET_ACTIVE_STAND":
      return { ...state, activeStandId: action.standId };
    case "ADD_STAND": {
      const existing = state.stands.find(
        (s) => s.barcode === action.stand.barcode,
      );
      if (existing) {
        return { ...state, activeStandId: existing.id };
      }
      return {
        ...state,
        stands: [...state.stands, action.stand],
        activeStandId: action.stand.id,
      };
    }
    case "REMOVE_STAND": {
      const remaining = state.stands.filter((s) => s.id !== action.standId);
      return {
        ...state,
        stands: remaining,
        activeStandId:
          state.activeStandId === action.standId
            ? (remaining[0]?.id ?? "")
            : state.activeStandId,
      };
    }
    case "SET_UNPLACED":
      return { ...state, unplacedAliquots: action.aliquots };
    case "SET_STANDS":
      return { ...state, stands: action.stands };
    case "RESET":
      return EMPTY_BODY;
    case "HYDRATE":
      return action.body;

    case "ADD_SINGLE_ALIQUOT_TO_ACTIVE": {
      if (!state.activeStandId) return state;
      const activeIdx = state.stands.findIndex(
        (s) => s.id === state.activeStandId,
      );
      if (activeIdx === -1) return state;

      const activeStand = state.stands[activeIdx];
      const coord = nextFreeCoordinate(activeStand);
      if (coord === null) return state;

      const entry: AliquotEntry = {
        ...action.aliquot,
        id: action.aliquot.id ?? generateUUID(),
        coordinate: coord,
        placed: true,
        queued: true,
      };
      const updatedStands = state.stands.map((s, i) =>
        i === activeIdx ? { ...s, aliquots: [...s.aliquots, entry] } : s,
      );
      return { ...state, stands: updatedStands };
    }

    case "MOVE_QUEUED": {
      return {
        ...state,
        stands: state.stands.map((s) => {
          if (s.id !== action.standId) return s;
          return {
            ...s,
            aliquots: s.aliquots.map((a) =>
              a.queued &&
              a.coordinate.toUpperCase() ===
                action.fromCoordinate.toUpperCase()
                ? { ...a, coordinate: action.toCoordinate }
                : a,
            ),
          };
        }),
      };
    }

    case "CONFIRM_QUEUED": {
      return {
        ...state,
        stands: state.stands.map((s) => {
          if (s.id !== action.standId) return s;
          return {
            ...s,
            aliquots: s.aliquots.map((a) =>
              a.queued ? { ...a, queued: false } : a,
            ),
          };
        }),
      };
    }

    case "UPSERT_ALIQUOT_AT_COORDINATE": {
      const activeIdx = state.stands.findIndex(
        (s) => s.id === state.activeStandId,
      );
      if (activeIdx === -1) return state;
      const activeStand = state.stands[activeIdx];
      const coord = action.coordinate.toUpperCase();
      const existingIdx = activeStand.aliquots.findIndex(
        (a) => a.coordinate.toUpperCase() === coord && !a.reserved && !a.pendingDelete,
      );

      let nextAliquots: AliquotEntry[];
      if (existingIdx !== -1) {
        nextAliquots = activeStand.aliquots.map((a, i) =>
          i === existingIdx
            ? { ...a, ...action.patch, ...(a.existing ? { modified: true } : {}) }
            : a,
        );
      } else {
        const entry: AliquotEntry = {
          id: generateUUID(),
          manufacturer_code: "",
          lvl: "",
          biomaterial_type_id: "",
          biomaterial_type_name: "",
          location_id: "",
          location_name: "",
          biobank_storage_id: "",
          biobank_storage_name: "",
          temperature: null,
          shelf: "",
          rack: "",
          cell: "",
          coordinate: coord,
          placed: true,
          existing: false,
          reserved: false,
          queued: false,
          ...action.patch,
        };
        nextAliquots = [...activeStand.aliquots, entry];
      }

      const updatedStands = state.stands.map((s, i) =>
        i === activeIdx ? { ...s, aliquots: nextAliquots } : s,
      );
      return { ...state, stands: updatedStands };
    }

    case "REMOVE_ALIQUOTS_AT": {
      const coords = new Set(action.coordinates.map((c) => c.toUpperCase()));
      return {
        ...state,
        stands: state.stands.map((s) =>
          s.id === action.standId
            ? {
                ...s,
                aliquots: s.aliquots
                  .filter((a) => a.existing || !coords.has(a.coordinate.toUpperCase()))
                  .map((a) =>
                    a.existing && coords.has(a.coordinate.toUpperCase())
                      ? { ...a, pendingDelete: true }
                      : a,
                  ),
              }
            : s,
        ),
      };
    }

    case "MARK_ALIQUOT_PENDING_DELETE": {
      return {
        ...state,
        stands: state.stands.map((s) =>
          s.id === action.standId
            ? {
                ...s,
                aliquots: s.aliquots.map((a) =>
                  a.id === action.aliquotId ? { ...a, pendingDelete: true } : a,
                ),
              }
            : s,
        ),
      };
    }

    case "DROP_DELETED_ALIQUOTS": {
      const ids = new Set(action.dbIds);
      return {
        ...state,
        stands: state.stands.map((s) => ({
          ...s,
          aliquots: s.aliquots.filter((a) => !(a.dbId && ids.has(a.dbId))),
        })),
      };
    }

    case "MARK_ALIQUOTS_SAVED": {
      const ids = new Set(action.dbIds);
      return {
        ...state,
        stands: state.stands.map((s) => {
          const touched = s.aliquots.some((a) => a.dbId && ids.has(a.dbId));
          return {
            ...s,
            originalPurpose: touched ? (s.purpose ?? "") : s.originalPurpose,
            aliquots: s.aliquots.map((a) =>
              a.dbId && ids.has(a.dbId)
                ? {
                    ...a,
                    modified: false,
                    original: {
                      lvl: a.lvl,
                      manufacturer_code: a.manufacturer_code,
                      biomaterial_type_id: a.biomaterial_type_id,
                      comment: a.comment ?? "",
                    },
                  }
                : a,
            ),
          };
        }),
      };
    }

    case "MARK_STAND_ALIQUOTS_COMMITTED": {
      const byCoordinate = new Map(
        action.samples.map((s) => [s.coordinate.toUpperCase(), s]),
      );
      return {
        ...state,
        stands: state.stands.map((s) => {
          if (s.id !== action.standId) return s;
          const touched = s.aliquots.some(
            (a) =>
              !a.existing &&
              a.placed &&
              a.coordinate &&
              byCoordinate.has(a.coordinate.toUpperCase()),
          );
          return {
            ...s,
            originalPurpose: touched ? (s.purpose ?? "") : s.originalPurpose,
            aliquots: s.aliquots.map((a) => {
              if (a.existing || !a.placed || !a.coordinate) return a;
              const committed = byCoordinate.get(a.coordinate.toUpperCase());
              if (!committed) return a;
              return {
                ...a,
                existing: true,
                dbId: committed.dbId,
                modified: false,
                original: {
                  lvl: committed.lvl,
                  manufacturer_code: committed.manufacturer_code,
                  biomaterial_type_id: committed.biomaterial_type_id,
                  comment: committed.comment,
                },
              };
            }),
          };
        }),
      };
    }

    default:
      return state;
  }
}

export function serializeDraftBody(state: DraftBodyState): AliquotDraftBody {
  const serializeAliquot = (a: AliquotEntry) => ({
    clientId: a.id,
    manufacturer_code: a.manufacturer_code,
    lvl: a.lvl,
    biomaterial_type_id: a.biomaterial_type_id,
    location_id: a.location_id,
    biobank_storage_id: a.biobank_storage_id,
    temperature: a.temperature,
    shelf: a.shelf,
    rack: a.rack,
    cell: a.cell,
    coordinate: a.coordinate,
    placed: a.placed,
    reserved: a.reserved ?? false,
    queued: a.queued ?? false,
    comment: a.comment ?? "",
    existing: a.existing ?? false,
    dbId: a.dbId,
    modified: a.modified ?? false,
    pendingDelete: a.pendingDelete ?? false,
    original: a.original,
  });

  const stands: DraftStand[] = state.stands.map((s) => ({
    clientId: s.id,
    barcode: s.barcode,
    standTypeId: s.standTypeId,
    rows: s.rows,
    columns: s.columns,
    batch: s.batch ?? EMPTY_BATCH,
    purpose: s.purpose ?? "",
    aliquots: s.aliquots
      .filter((a) => !a.existing || a.modified || a.pendingDelete)
      .map(serializeAliquot),
  }));

  return {
    project_id: state.project_id || null,
    activeStandClientId: state.activeStandId || null,
    batch: state.batch,
    stands,
    unplaced: (state.unplacedAliquots ?? [])
      .filter((a) => !a.existing)
      .map(serializeAliquot),
  };
}

interface DraftContextValue {
  state: DraftBodyState;
  dispatch: React.Dispatch<Action>;
  status: DraftStatus;
  version: number;
  draftId: string | null;
  restoredAt: string | null;
  restoredPayload: AliquotDraftBody | null;
  consumeRestoredPayload: () => void;
  versionConflict: boolean;
  clearVersionConflict: () => void;
  flush: () => Promise<void>;
  cancelPendingSave: () => void;
  beginCommit: () => void;
  endCommit: () => void;
  bumpVersion: (version: number) => void;
  resetDraft: () => void;
  serialize: () => AliquotDraftBody;
}

const DraftContext = createContext<DraftContextValue | undefined>(undefined);

const AUTOSAVE_DELAY = 1200;

export function DraftProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(bodyReducer, EMPTY_BODY);
  const statusRef = useRef<DraftStatus>("loading");
  const [tick, force] = useReducer((n: number) => n + 1, 0);
  const versionRef = useRef<number>(1);
  const draftIdRef = useRef<string | null>(null);
  const restoredAtRef = useRef<string | null>(null);
  const restoredPayloadRef = useRef<AliquotDraftBody | null>(null);
  const versionConflictRef = useRef<boolean>(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const hydratedRef = useRef<boolean>(false);
  const committingRef = useRef<boolean>(false);
  const skipNextAutosaveRef = useRef<boolean>(false);
  const stateRef = useRef<DraftBodyState>(state);
  stateRef.current = state;

  const setStatus = useCallback((s: DraftStatus) => {
    statusRef.current = s;
    force();
  }, []);

  const serialize = useCallback(() => serializeDraftBody(stateRef.current), []);

  const cancelPendingSave = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (controllerRef.current) {
      controllerRef.current.abort();
      controllerRef.current = null;
    }
  }, []);

  const doSave = useCallback(async () => {
    if (versionConflictRef.current) return;
    const payload = serializeDraftBody(stateRef.current);
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus("saving");
    try {
      const res = await draftsApi.save(
        payload,
        versionRef.current,
        controller.signal,
      );
      draftIdRef.current = res.id;
      versionRef.current = res.version;
      restoredAtRef.current = res.updated_at;
      setStatus("clean");
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof Error && err.message.includes("version_conflict")) {
        versionConflictRef.current = true;
        force();
        return;
      }
      setStatus("dirty");
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    }
  }, [setStatus]);

  const flush = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (statusRef.current === "loading") return;
    await doSave();
  }, [doSave]);

  const beginCommit = useCallback(() => {
    committingRef.current = true;
  }, []);

  const endCommit = useCallback(() => {
    committingRef.current = false;
  }, []);

  const flushOnUnmount = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (committingRef.current) return;
    if (versionConflictRef.current) return;
    if (statusRef.current !== "dirty" && statusRef.current !== "saving") return;
    void draftsApi
      .save(serializeDraftBody(stateRef.current), versionRef.current)
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const draft = await draftsApi.getMine();
        if (cancelled) return;
        draftIdRef.current = draft.id;
        versionRef.current = draft.version;
        restoredAtRef.current = draft.updated_at;
        restoredPayloadRef.current = draft.payload;
        skipNextAutosaveRef.current = true;
        setStatus("restored");
      } catch {
        if (cancelled) return;
        versionRef.current = 1;
        setStatus("clean");
      } finally {
        hydratedRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setStatus]);

  const consumeRestoredPayload = useCallback(() => {
    restoredPayloadRef.current = null;
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }
    if (versionConflictRef.current) return;
    if (statusRef.current !== "saving") setStatus("dirty");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void doSave();
    }, AUTOSAVE_DELAY);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [state, doSave, setStatus]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    const onBeforeUnload = () => {
      void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [flush]);

  useEffect(() => {
    return () => {
      flushOnUnmount();
    };
  }, [flushOnUnmount]);

  const bumpVersion = useCallback((version: number) => {
    versionRef.current = version;
  }, []);

  const resetDraft = useCallback(() => {
    cancelPendingSave();
    skipNextAutosaveRef.current = true;
    versionConflictRef.current = false;
    versionRef.current = 1;
    draftIdRef.current = null;
    restoredAtRef.current = null;
    dispatch({ type: "RESET" });
    setStatus("clean");
  }, [cancelPendingSave, setStatus]);

  const clearVersionConflict = useCallback(() => {
    versionConflictRef.current = false;
    force();
  }, []);

  const value = useMemo<DraftContextValue>(
    () => ({
      state,
      dispatch,
      status: statusRef.current,
      version: versionRef.current,
      draftId: draftIdRef.current,
      restoredAt: restoredAtRef.current,
      restoredPayload: restoredPayloadRef.current,
      consumeRestoredPayload,
      versionConflict: versionConflictRef.current,
      clearVersionConflict,
      flush,
      cancelPendingSave,
      beginCommit,
      endCommit,
      bumpVersion,
      resetDraft,
      serialize,
    }),
    [
      state,
      tick,
      consumeRestoredPayload,
      clearVersionConflict,
      flush,
      cancelPendingSave,
      beginCommit,
      endCommit,
      bumpVersion,
      resetDraft,
      serialize,
    ],
  );

  return (
    <DraftContext.Provider value={value}>{children}</DraftContext.Provider>
  );
}

export function useDraft() {
  const ctx = useContext(DraftContext);
  if (ctx === undefined) {
    throw new Error("useDraft must be used within a DraftProvider");
  }
  return ctx;
}
