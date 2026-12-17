import { toast } from "sonner";
import { INITIAL_ALIQUOT } from "@/constants/aliquot";
import {
  type AliquotEntry,
  EMPTY_BATCH,
  type Stand,
  useDraft,
} from "@/contexts/DraftProvider";
import { RESERVED_ALIQUOT_NUMBER } from "@/features/sampleAdd/lib/reservedCell";
import { type BackendSample, samplesApi } from "@/lib/api/samples";
import { standsApi } from "@/lib/api/stands";
import type { BackendStandType } from "@/lib/api/standTypes";
import { generateUUID } from "@/utils/uuid";

export type { AliquotEntry, Stand } from "@/contexts/DraftProvider";

export type AddStandResult =
  | { status: "added" }
  | { status: "needs_type"; barcode: string }
  | { status: "error" };

export const mapSampleToAliquot = (sample: BackendSample): AliquotEntry => ({
  id: generateUUID(),
  dbId: sample.id,
  manufacturer_code: sample.aliquot_number,
  lvl: sample.lvl ?? "",
  biomaterial_type_id: sample.biomaterial_type_id,
  biomaterial_type_name: sample.biomaterial_type_name,
  location_id: sample.location_id ?? "",
  location_name: sample.location_name ?? "",
  biobank_storage_id: sample.biobank_storage_id ?? "",
  biobank_storage_name: sample.biobank_storage_name ?? "",
  temperature: sample.temperature,
  shelf: sample.shelf ?? "",
  rack: sample.rack ?? "",
  cell: sample.cell ?? "",
  coordinate: sample.rack_position ?? "",
  placed: true,
  existing: true,
  reserved: sample.is_reserved ?? false,
  comment: sample.comment ?? "",
  modified: false,
  original: {
    lvl: sample.lvl ?? "",
    manufacturer_code: sample.aliquot_number,
    biomaterial_type_id: sample.biomaterial_type_id,
    comment: sample.comment ?? "",
  },
});

export interface StandOccupancy {
  aliquots: AliquotEntry[];
  purpose: string;
  projectId: string | null;
  hasMixedProjects: boolean;
}

export async function loadStandOccupancy(standId: string): Promise<StandOccupancy> {
  const samplesResult = await samplesApi.getAll({
    stand_id: standId,
    include_reserved: true,
    limit: 200,
  });
  const projectIds = new Set(samplesResult.data.map((sample) => sample.project_id));
  return {
    aliquots: samplesResult.data.map(mapSampleToAliquot),
    purpose: samplesResult.data.find((sample) => sample.purpose)?.purpose ?? "",
    projectId: projectIds.size === 1 ? [...projectIds][0] : null,
    hasMixedProjects: projectIds.size > 1,
  };
}

export const useAliquotForm = () => {
  const { state, dispatch } = useDraft();
  const stands = state.stands;
  const activeStandId = state.activeStandId;
  const unplacedAliquots = state.unplacedAliquots ?? [];

  const setActiveStandId = (standId: string) => {
    dispatch({ type: "SET_ACTIVE_STAND", standId });
  };

  const setStands = (next: Stand[]) => {
    dispatch({ type: "SET_STANDS", stands: next });
  };

  const setUnplacedAliquots = (next: AliquotEntry[]) => {
    dispatch({ type: "SET_UNPLACED", aliquots: next });
  };

  const addStand = async (
    barcode: string,
    options?: { standTypeId?: string; standTypes?: BackendStandType[] },
  ): Promise<AddStandResult> => {
    const trimmed = barcode.trim();
    if (!trimmed) {
      toast.error("Введите код штатива");
      return { status: "error" };
    }

    let prefilled: AliquotEntry[] = [];
    let prefilledPurpose = "";
    let prefilledProjectId: string | null = null;
    let hasMixedProjects = false;
    let standFromRegistry: {
      rows: number;
      columns: number;
      standTypeId: string | null;
    } | null = null;
    let registryHasExact = false;

    const standsResult = await standsApi
      .getAll({ barcode: trimmed })
      .then(
        (value) => ({ status: "fulfilled" as const, value }),
        (reason) => ({ status: "rejected" as const, reason }),
      );

    let matchedStandId: string | null = null;

    if (standsResult.status === "fulfilled") {
      const match = standsResult.value.find((s) => s.barcode === trimmed);
      if (match) {
        registryHasExact = true;
        matchedStandId = match.id;
        if (match.rows !== null && match.columns !== null) {
          standFromRegistry = {
            rows: match.rows,
            columns: match.columns,
            standTypeId: match.stand_type_id,
          };
        } else if (match.stand_type_id) {
          const knownType = options?.standTypes?.find(
            (t) => t.id === match.stand_type_id,
          );
          if (knownType) {
            standFromRegistry = {
              rows: knownType.rows,
              columns: knownType.columns,
              standTypeId: knownType.id,
            };
          }
        }
      }
    } else {
      console.error("Stand registry lookup failed:", standsResult.reason);
    }

    if (matchedStandId) {
      try {
        const occupancy = await loadStandOccupancy(matchedStandId);
        prefilled = occupancy.aliquots;
        prefilledPurpose = occupancy.purpose;
        prefilledProjectId = occupancy.projectId;
        hasMixedProjects = occupancy.hasMixedProjects;
      } catch (err) {
        console.error("Stand prefill failed:", err);
        toast.error("Не удалось проверить штатив");
      }
    }

    if (!standFromRegistry) {
      if (!options?.standTypeId) {
        return { status: "needs_type", barcode: trimmed };
      }
      const type = options.standTypes?.find(
        (t) => t.id === options.standTypeId,
      );
      if (!type) {
        toast.error("Тип штатива не найден");
        return { status: "error" };
      }
      if (registryHasExact) {
        standFromRegistry = {
          rows: type.rows,
          columns: type.columns,
          standTypeId: type.id,
        };
      } else {
        try {
          const created = await standsApi.create({
            barcode: trimmed,
            stand_type_id: type.id,
            rows: type.rows,
            columns: type.columns,
            capacity: type.rows * type.columns,
          });
          standFromRegistry = {
            rows: created.rows ?? type.rows,
            columns: created.columns ?? type.columns,
            standTypeId: type.id,
          };
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "Не удалось создать штатив";
          toast.error(msg);
          return { status: "error" };
        }
      }
    }

    if (!standFromRegistry) {
      toast.error("Не удалось определить размер штатива");
      return { status: "error" };
    }

    const newStand: Stand = {
      id: generateUUID(),
      barcode: trimmed,
      standTypeId: standFromRegistry.standTypeId,
      rows: standFromRegistry.rows,
      columns: standFromRegistry.columns,
      batch: { ...EMPTY_BATCH },
      purpose: prefilledPurpose,
      aliquots: prefilled,
    };

    dispatch({ type: "ADD_STAND", stand: newStand });

    if (hasMixedProjects) {
      toast.error(
        `Штатив "${trimmed}" содержит аликвоты разных проектов — проект не подставлен автоматически`,
      );
    } else if (!state.project_id && prefilledProjectId) {
      dispatch({ type: "SET_PROJECT", project_id: prefilledProjectId });
    }

    if (prefilled.length > 0) {
      toast.success(
        `Штатив "${trimmed}" добавлен — подгружено ${prefilled.length} существующих аликвот`,
      );
    } else {
      toast.success(`Штатив "${trimmed}" добавлен`);
    }
    return { status: "added" };
  };

  const placeUnplacedInActiveStand = () => {
    if (!activeStandId) {
      toast.error("Сначала выберите активный штатив");
      return false;
    }

    if (unplacedAliquots.length === 0) {
      toast.error("Нет образцов для размещения");
      return false;
    }

    setStands(
      stands.map((stand) => {
        if (stand.id === activeStandId) {
          const occupied = new Set(
            stand.aliquots
              .filter((a) => a.placed && a.coordinate)
              .map((a) => a.coordinate.toUpperCase()),
          );

          const slots: string[] = [];
          for (let r = 0; r < stand.rows; r++) {
            for (let c = 1; c <= stand.columns; c++) {
              slots.push(`${String.fromCharCode(65 + r)}${c}`);
            }
          }
          const free = slots.filter((s) => !occupied.has(s));

          if (unplacedAliquots.length > free.length) {
            toast.error(
              `В штативе осталось ${free.length} свободных ячеек, не хватает места для ${unplacedAliquots.length - free.length} аликвот`,
            );
          }

          const fitting = unplacedAliquots.slice(0, free.length);
          const newPlaced = fitting.map((aliquot, index) => ({
            ...aliquot,
            coordinate: free[index],
            placed: true,
          }));

          return {
            ...stand,
            aliquots: [...stand.aliquots, ...newPlaced],
          };
        }
        return stand;
      }),
    );

    const activeStand = stands.find((s) => s.id === activeStandId);
    const occupiedCount = activeStand
      ? activeStand.aliquots.filter((a) => a.placed && a.coordinate).length
      : 0;
    const capacity = activeStand ? activeStand.rows * activeStand.columns : 0;
    const freeCount = capacity - occupiedCount;
    const placedNow = Math.min(unplacedAliquots.length, freeCount);
    const remaining = unplacedAliquots.slice(placedNow);

    setUnplacedAliquots(remaining);
    if (placedNow > 0) {
      toast.success(`${placedNow} образцов размещено в активный штатив`);
    }
    return true;
  };

  const removeAliquot = (standId: string, aliquotId: string) => {
    const stand = stands.find((s) => s.id === standId);
    const target = stand?.aliquots.find((a) => a.id === aliquotId);
    if (!target) return;

    if (target.existing) {
      if (!target.dbId) {
        toast.error("Не найден id аликвоты в базе");
        return;
      }
      dispatch({ type: "MARK_ALIQUOT_PENDING_DELETE", standId, aliquotId });
      toast.success("Помечена на удаление — будет удалена при сохранении");
      return;
    }

    setStands(
      stands.map((stand) =>
        stand.id === standId
          ? {
              ...stand,
              aliquots: stand.aliquots.filter((a) => a.id !== aliquotId),
            }
          : stand,
      ),
    );
  };

  const removeStand = (standId: string) => {
    const standToRemove = stands.find((s) => s.id === standId);
    if (!standToRemove) return;

    dispatch({ type: "REMOVE_STAND", standId });

    toast.success("Штатив удалён");
  };

  const updateAliquot = (
    standId: string,
    aliquotId: string,
    field: keyof AliquotEntry,
    value: string,
  ) => {
    setStands(
      stands.map((stand) =>
        stand.id === standId
          ? {
              ...stand,
              aliquots: stand.aliquots.map((a) =>
                a.id === aliquotId
                  ? {
                      ...a,
                      [field]: value,
                      ...(a.existing ? { modified: true } : {}),
                    }
                  : a,
              ),
            }
          : stand,
      ),
    );
  };

  const removeAliquotsAtCoordinates = (
    standId: string,
    coordinates: string[],
  ) => {
    if (coordinates.length === 0) return;
    dispatch({ type: "REMOVE_ALIQUOTS_AT", standId, coordinates });
  };

  const resetForm = () => {
    dispatch({ type: "RESET" });
  };

  const sealActiveStandWithReserved = () => {
    if (!activeStandId) {
      toast.error("Сначала выберите активный штатив");
      return false;
    }
    const stand = stands.find((s) => s.id === activeStandId);
    if (!stand) return false;

    const occupied = new Set(
      stand.aliquots
        .filter((a) => a.placed && a.coordinate)
        .map((a) => a.coordinate.toUpperCase()),
    );
    const slots: string[] = [];
    for (let r = 0; r < stand.rows; r++) {
      for (let c = 1; c <= stand.columns; c++) {
        slots.push(`${String.fromCharCode(65 + r)}${c}`);
      }
    }
    const free = slots.filter((s) => !occupied.has(s));

    if (free.length === 0) {
      toast.error("В штативе нет свободных ячеек");
      return false;
    }

    const newReserved: AliquotEntry[] = free.map((coord) => ({
      id: generateUUID(),
      ...INITIAL_ALIQUOT,
      biomaterial_type_name: "",
      location_name: "",
      biobank_storage_name: "",
      manufacturer_code: RESERVED_ALIQUOT_NUMBER,
      placed: true,
      coordinate: coord,
      reserved: true,
    }));

    setStands(
      stands.map((s) =>
        s.id === activeStandId
          ? { ...s, aliquots: [...s.aliquots, ...newReserved] }
          : s,
      ),
    );

    toast.success(`Штатив закрыт пустышками (${free.length} ячеек)`);
    return true;
  };

  const clearReservedInActiveStand = async (
    standDbId?: string,
  ): Promise<boolean> => {
    if (!activeStandId) {
      toast.error("Сначала выберите активный штатив");
      return false;
    }
    const stand = stands.find((s) => s.id === activeStandId);
    if (!stand) return false;
    const localCount = stand.aliquots.filter(
      (a) => a.reserved && !a.existing,
    ).length;
    const existingCount = stand.aliquots.filter(
      (a) => a.reserved && a.existing,
    ).length;
    if (localCount === 0 && existingCount === 0) {
      toast.error("В штативе нет пустышек для удаления");
      return false;
    }

    if (existingCount > 0) {
      if (!standDbId) {
        toast.error("Не найден id штатива в базе для удаления пустышек");
        return false;
      }
      try {
        const result = await standsApi.deleteReserved(standDbId);
        toast.success(
          `Из базы удалено пустышек: ${result.deleted}` +
            (localCount > 0 ? `, локально: ${localCount}` : ""),
        );
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Не удалось удалить пустышки";
        toast.error(msg);
        return false;
      }
    } else if (localCount > 0) {
      toast.success(`Удалено пустышек: ${localCount}`);
    }

    setStands(
      stands.map((s) =>
        s.id === activeStandId
          ? {
              ...s,
              aliquots: s.aliquots.filter((a) => !a.reserved),
            }
          : s,
      ),
    );
    return true;
  };

  const removeReservedAt = (coordinate: string): boolean => {
    if (!activeStandId) {
      toast.error("Сначала выберите активный штатив");
      return false;
    }
    const stand = stands.find((s) => s.id === activeStandId);
    if (!stand) return false;
    const target = stand.aliquots.find(
      (a) =>
        a.coordinate.toUpperCase() === coordinate.toUpperCase() &&
        a.reserved &&
        !a.existing,
    );
    if (!target) {
      toast.error("В этой ячейке нет локальной пустышки");
      return false;
    }
    setStands(
      stands.map((s) =>
        s.id === activeStandId
          ? { ...s, aliquots: s.aliquots.filter((a) => a.id !== target.id) }
          : s,
      ),
    );
    return true;
  };

  return {
    stands,
    activeStandId,
    setActiveStandId,
    unplacedAliquots,
    addStand,
    placeUnplacedInActiveStand,
    removeAliquot,
    removeAliquotsAtCoordinates,
    removeStand,
    updateAliquot,
    resetForm,
    sealActiveStandWithReserved,
    clearReservedInActiveStand,
    removeReservedAt,
  };
};
