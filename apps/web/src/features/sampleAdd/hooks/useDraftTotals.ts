"use client";

import { useMemo } from "react";
import type { AliquotEntry, Stand } from "@/contexts/DraftProvider";
import { isReservedAliquot } from "../lib/reservedCell";
import { existingOccupiedCoords, isAliquotSaveable, lvlDuplicateCoordsInStand } from "../lib/seriesCells";

interface UseDraftTotalsProps {
  stands: Stand[];
  unplacedAliquots: AliquotEntry[];
  activeStandId: string;
  selectedProject: string;
  defaultStatusId: string;
  isSaving: boolean;
}

function hasLvlDuplicateInStand(stands: Stand[], standId: string): boolean {
  return lvlDuplicateCoordsInStand(stands, standId).size > 0;
}

type PrimaryState = "S0" | "S1" | "S2" | "S3" | "S5";

interface UseDraftTotalsResult {
  totalReady: number;
  totalReserved: number;
  totalLocalReserved: number;
  totalModifiedExisting: number;
  queuedCount: number;
  activeStand: Stand | null;
  activeStandReservedCount: number;
  activeStandCapacity: number;
  activeStandOccupiedCount: number;
  activeStandFreeCount: number;
  reservedToggleInClearMode: boolean;
  reservedToggleDisabled: boolean;
  reservedToggleLabel: string;
  reservedToggleTitle: string;
  canSave: boolean;
  disabledReason: string | undefined;
  primaryState: PrimaryState;
}

export function useDraftTotals({
  stands,
  unplacedAliquots,
  activeStandId,
  selectedProject,
  defaultStatusId,
  isSaving,
}: UseDraftTotalsProps): UseDraftTotalsResult {
  return useMemo(() => {
    const primaryState: PrimaryState = isSaving
      ? "S5"
      : !selectedProject
        ? "S0"
        : stands.length === 0
          ? "S1"
          : stands.some((s) => s.aliquots.some((a) => a.placed))
            ? "S3"
            : "S2";

    const totalReady = stands.reduce(
      (sum, s) =>
        sum +
        s.aliquots.filter(
          (a) =>
            a.placed &&
            !a.existing &&
            !isReservedAliquot(a.manufacturer_code) &&
            (!!a.lvl.trim() || !!a.manufacturer_code.trim()),
        ).length,
      0,
    );
    const totalReserved = stands.reduce(
      (sum, s) =>
        sum +
        s.aliquots.filter(
          (a) => a.placed && isReservedAliquot(a.manufacturer_code),
        ).length,
      0,
    );
    const totalLocalReserved = stands.reduce(
      (sum, s) =>
        sum +
        s.aliquots.filter(
          (a) =>
            a.placed && !a.existing && isReservedAliquot(a.manufacturer_code),
        ).length,
      0,
    );
    const totalModifiedExisting = stands.reduce(
      (sum, s) =>
        sum + s.aliquots.filter((a) => a.existing && a.modified).length,
      0,
    );
    const queuedCount = unplacedAliquots.length +
      stands.reduce(
        (sum, s) => sum + s.aliquots.filter((a) => a.queued && !a.existing).length,
        0,
      );

    const activeStand = stands.find((s) => s.id === activeStandId) ?? null;

    const activeStandReservedCount = activeStand
      ? activeStand.aliquots.filter(
          (a) => a.placed && isReservedAliquot(a.manufacturer_code),
        ).length
      : 0;
    const activeStandCapacity = activeStand
      ? activeStand.rows * activeStand.columns
      : 0;
    const activeStandOccupiedCount = activeStand
      ? activeStand.aliquots.filter((a) => a.placed && a.coordinate).length
      : 0;
    const activeStandFreeCount = activeStandCapacity - activeStandOccupiedCount;
    const reservedToggleInClearMode = activeStandReservedCount > 0;
    const reservedToggleDisabled =
      !reservedToggleInClearMode && activeStandFreeCount === 0;
    const reservedToggleLabel = reservedToggleInClearMode
      ? "Убрать пустышки"
      : "Забить пустышками";
    const reservedToggleTitle = reservedToggleInClearMode
      ? "Удалить все пустышки активного штатива (локальные и из базы)"
      : reservedToggleDisabled
        ? "Нет свободных ячеек"
        : "Заполнить пустые ячейки активного штатива пустышками — больше образцов туда добавить нельзя";

    const activeStandModifiedExistingCount = activeStand
      ? activeStand.aliquots.filter((a) => a.existing && a.modified).length
      : 0;
    const activeStandLocalReservedCount = activeStand
      ? activeStand.aliquots.filter(
          (a) => a.placed && !a.existing && isReservedAliquot(a.manufacturer_code),
        ).length
      : 0;
    const activeStandPendingDeleteCount = activeStand
      ? activeStand.aliquots.filter((a) => a.existing && a.pendingDelete).length
      : 0;
    const activeStandHasChangeWithoutNewBiomaterial =
      activeStandModifiedExistingCount + activeStandLocalReservedCount + activeStandPendingDeleteCount > 0;

    const activeStandExistingCoords = activeStand
      ? existingOccupiedCoords(activeStand)
      : new Set<string>();

    const activeStandNewAliquots = activeStand
      ? activeStand.aliquots.filter(
          (a) =>
            a.placed &&
            !a.existing &&
            !isReservedAliquot(a.manufacturer_code) &&
            (!!a.lvl.trim() || !!a.manufacturer_code.trim()),
        )
      : [];
    const activeStandReadyCount = activeStandNewAliquots.length;
    const activeStandAllSaveable = activeStand
      ? activeStandNewAliquots.every((a) =>
          isAliquotSaveable({
            lvl: a.lvl.trim() || null,
            csp: a.manufacturer_code.trim() || null,
            biomaterialTypeId: a.biomaterial_type_id || activeStand.batch.biomaterial_type_id || null,
            coordinateOccupiedByExisting:
              !!a.coordinate && activeStandExistingCoords.has(a.coordinate.toUpperCase()),
          }),
        )
      : true;
    const activeStandHasUnsaveableNew =
      activeStandReadyCount > 0 && !activeStandAllSaveable;

    const activeStandHasLvlDuplicate = activeStandId
      ? hasLvlDuplicateInStand(stands, activeStandId)
      : false;

    const canSave =
      !!selectedProject &&
      !!defaultStatusId &&
      !activeStandHasLvlDuplicate &&
      (activeStandHasChangeWithoutNewBiomaterial ||
        (activeStandReadyCount > 0 && activeStandAllSaveable));

    const disabledReason = !selectedProject
      ? "Выберите проект"
      : !defaultStatusId
        ? "Загружаются статусы"
        : activeStandHasLvlDuplicate
          ? "Есть дубль ЛВЛ — исправьте перед сохранением"
          : canSave
            ? undefined
            : activeStandHasUnsaveableNew
              ? "В штативе есть аликвоты без биоматериала/штрихкода или на занятой ячейке"
              : undefined;

    return {
      totalReady,
      totalReserved,
      totalLocalReserved,
      totalModifiedExisting,
      queuedCount,
      activeStand,
      activeStandReservedCount,
      activeStandCapacity,
      activeStandOccupiedCount,
      activeStandFreeCount,
      reservedToggleInClearMode,
      reservedToggleDisabled,
      reservedToggleLabel,
      reservedToggleTitle,
      canSave,
      disabledReason,
      primaryState,
    };
  }, [
    stands,
    unplacedAliquots,
    activeStandId,
    selectedProject,
    defaultStatusId,
    isSaving,
  ]);
}
