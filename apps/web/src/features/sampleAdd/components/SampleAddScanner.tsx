"use client";

import { Box, HStack, Text } from "@chakra-ui/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toaster } from "@/components/ui/toaster";
import { useAuth } from "@/contexts/AuthContext";
import {
  DraftProvider,
  type DraftBodyState,
  serializeDraftBody,
  useDraft,
} from "@/contexts/DraftProvider";
import { useReferenceData } from "@/contexts/ReferenceDataContext";
import { useAliquotForm } from "@/hooks/useAliquotForm";
import {
  type CommitSample,
  type CommitStand,
  type CommittedSample,
  draftsApi,
} from "@/lib/api/drafts";
import type { CreateSample } from "@/lib/api/samples";
import { samplesApi } from "@/lib/api/samples";
import {
  buildChangedAliquots,
  buildChangedSamplePatches,
  buildCommitPayload,
  type CommitErrorInfo,
  parseCommitError,
} from "../lib/commitMapping";
import { readStoredInputMode, writeStoredInputMode, type InputMode } from "../lib/inputMode";
import { LINEAR } from "../lib/tokens";
import { useDraftHydration } from "../hooks/useDraftHydration";
import { useDraftTotals } from "../hooks/useDraftTotals";
import { useExistingAliquots } from "../hooks/useExistingAliquots";
import { useScannerDictionaries } from "../hooks/useScannerDictionaries";
import { RemoveStandDialog } from "./RemoveStandDialog";
import { ScannerActionBar } from "./ScannerActionBar";
import { type SaveSummaryRow, type SaveSummarySuccess, SaveSummaryDialog } from "./SaveSummaryDialog";
import { SeriesWorkspace } from "./SeriesWorkspace";
import { StandPickerRow } from "./StandPickerRow";
import { StandTypeDialog } from "./StandTypeDialog";

interface SampleAddScannerProps {
  selectedProject: string;
  onProjectChange: (project: string) => void;
  pendingStandBarcode?: string | null;
  onConsumePendingStandBarcode?: () => void;
}

export function SampleAddScanner(props: SampleAddScannerProps) {
  return (
    <DraftProvider>
      <ScannerInner {...props} />
    </DraftProvider>
  );
}

function formatRestoredAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ScannerInner({
  onProjectChange,
  pendingStandBarcode,
  onConsumePendingStandBarcode,
}: SampleAddScannerProps) {
  const { can } = useAuth();
  const referenceData = useReferenceData();
  const { standTypes, reload: reloadRefs } = referenceData;
  const draft = useDraft();
  const selectedProject = draft.state.project_id;

  const [standTypeDialog, setStandTypeDialog] = useState<{
    barcode: string;
  } | null>(null);
  const [removeStandDialog, setRemoveStandDialog] = useState<{
    standId: string;
    barcode: string;
    count: number;
  } | null>(null);
  const [selectedStandTypeId, setSelectedStandTypeId] = useState<string>("");
  const [isConfirmingStandType, setIsConfirmingStandType] = useState(false);
  const [selectedStandBarcode, setSelectedStandBarcode] = useState("");
  const [inputMode, setInputModeState] = useState<InputMode>(() => readStoredInputMode());
  const setInputMode = useCallback((value: InputMode) => {
    writeStoredInputMode(value);
    setInputModeState(value);
  }, []);
  const [isSaving, setIsSaving] = useState(false);
  const [isAddingStand, setIsAddingStand] = useState(false);
  const [saveSummary, setSaveSummary] = useState<{
    standId: string;
    standBarcode: string;
    purpose: string;
    rows: SaveSummaryRow[];
    totalCount: number;
    totalChangedCount: number;
    totalDeletedCount: number;
    standsToCreate: CommitStand[];
    samplesToSave: CommitSample[];
    changedSamples: Array<{ id: string; data: Partial<CreateSample> }>;
    pendingDeletes: Array<{ dbId: string; coordinate: string }>;
  } | null>(null);
  const [saveError, setSaveError] = useState<CommitErrorInfo | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<SaveSummarySuccess | null>(null);
  const committedSamplesRef = useRef<CommittedSample[]>([]);

  const {
    stands,
    activeStandId,
    setActiveStandId,
    unplacedAliquots,
    addStand,
    sealActiveStandWithReserved,
    clearReservedInActiveStand,
    placeUnplacedInActiveStand,
    removeStand,
    resetForm,
  } = useAliquotForm();

  const {
    projects,
    locations,
    biomaterials,
    storages,
    availableStands,
    defaultStatusId,
    projectsLoadError,
    dictionariesLoaded,
    requisiteSuggestions,
    refreshStands,
  } = useScannerDictionaries();

  useDraftHydration({ dictionariesLoaded, storages });

  const consumedStandBarcodeRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pendingStandBarcode || !dictionariesLoaded) return;
    if (consumedStandBarcodeRef.current === pendingStandBarcode) return;
    consumedStandBarcodeRef.current = pendingStandBarcode;
    const barcode = pendingStandBarcode;
    onConsumePendingStandBarcode?.();

    const existing = stands.find((s) => s.barcode === barcode);
    if (existing) {
      setActiveStandId(existing.id);
      return;
    }

    (async () => {
      const result = await addStand(barcode);
      if (result.status === "needs_type") {
        setSelectedStandTypeId(standTypes[0]?.id ?? "");
        setStandTypeDialog({ barcode: result.barcode });
      } else if (result.status === "added") {
        await refreshStands();
      }
    })();
  }, [pendingStandBarcode, dictionariesLoaded]);

  const { existingAliquots } = useExistingAliquots({
    selectedProject,
    unplacedAliquots,
    stands,
  });

  const {
    totalReady,
    totalReserved,
    queuedCount,
    activeStand,
    reservedToggleInClearMode,
    reservedToggleDisabled,
    reservedToggleLabel,
    reservedToggleTitle,
    canSave,
    disabledReason,
  } = useDraftTotals({
    stands,
    unplacedAliquots,
    activeStandId,
    selectedProject,
    defaultStatusId,
    isSaving,
  });

  const hasInvalidStands = stands.some((s: any) => /[^a-zA-Z0-9а-яА-ЯёЁ ]/.test(s.purpose || "") || (s.purpose || "").length > 100);

  const { samplesToSave } = buildCommitPayload(activeStand ? [activeStand] : [], { 
    selectedProject, 
    defaultStatusId, 
    registryBarcodes: new Set(availableStands.map((s) => s.barcode)) 
  });
  const isCspTextInvalid = samplesToSave.some((s: any) => /[^a-zA-Z0-9а-яА-ЯёЁ ]/.test(s.aliquot_number || "") || (s.aliquot_number || "").length > 100);
  const isCommentTooLong = activeStand?.aliquots?.some((a: any) => (a.comment || "").length > 500) || false;
  const finalCanSave = canSave && !hasInvalidStands && !isCspTextInvalid && !isCommentTooLong;
  
  const selectableBiomaterials = biomaterials.filter(
    (b) => b.name.toLowerCase() !== "empty",
  );

  const biomaterialNameById = useMemo(
    () => new Map(biomaterials.map((b) => [b.id, b.name])),
    [biomaterials],
  );

  const handleClearReserved = useCallback(async () => {
    if (!activeStand) return;
    const dbStand = availableStands.find(
      (s) => s.barcode === activeStand.barcode,
    );
    await clearReservedInActiveStand(dbStand?.id);
  }, [activeStand, availableStands, clearReservedInActiveStand]);

  const handleAddStand = async () => {
    if (isAddingStand || !selectedStandBarcode) return;
    const barcode = selectedStandBarcode.trim();
    if (stands.some((s) => s.barcode === barcode)) {
      toaster.create({
        title: "Уже добавлен",
        description: `Штатив ${barcode} уже в сессии`,
        type: "info",
      });
      return;
    }
    setIsAddingStand(true);
    try {
      const result = await addStand(barcode);
      if (result.status === "added") {
        setSelectedStandBarcode("");
        await refreshStands();
      } else if (result.status === "needs_type") {
        setSelectedStandTypeId(standTypes[0]?.id ?? "");
        setStandTypeDialog({ barcode: result.barcode });
      }
    } finally {
      setIsAddingStand(false);
    }
  };

  const handleConfirmStandType = async () => {
    if (!standTypeDialog || !selectedStandTypeId || isConfirmingStandType)
      return;
    setIsConfirmingStandType(true);
    try {
      const result = await addStand(standTypeDialog.barcode, {
        standTypeId: selectedStandTypeId,
        standTypes,
      });
      if (result.status === "added") {
        setStandTypeDialog(null);
        setSelectedStandTypeId("");
        setSelectedStandBarcode("");
        await refreshStands();
        await reloadRefs();
      }
    } finally {
      setIsConfirmingStandType(false);
    }
  };

  const handleCancelStandType = () => {
    if (isConfirmingStandType) return;
    setStandTypeDialog(null);
    setSelectedStandTypeId("");
  };

  const handleRemoveStandRequest = useCallback((standId: string) => {
    const stand = stands.find((s) => s.id === standId);
    if (!stand) return;
    const count = stand.aliquots.filter((a) => !a.existing || a.pendingDelete).length;
    if (count > 0) {
      setRemoveStandDialog({ standId, barcode: stand.barcode, count });
      return;
    }
    removeStand(standId);
  }, [stands, removeStand]);

  const handleSaveClick = () => {
    if (!finalCanSave) {
      toaster.create({
        title: "Ошибка",
        description: disabledReason ?? "Нечего сохранять",
        type: "error",
      });
      return;
    }
    if (!activeStand) {
      toaster.create({
        title: "Ошибка",
        description: "Нет активного штатива",
        type: "error",
      });
      return;
    }

    const registryBarcodes = new Set(availableStands.map((s) => s.barcode));
    const missingType = [activeStand].filter(
      (s) => !registryBarcodes.has(s.barcode) && !s.standTypeId,
    );
    if (missingType.length > 0) {
      toaster.create({
        title: "Не указан тип штатива",
        description: `Выберите тип для: ${missingType
          .map((s) => s.barcode)
          .join(", ")}`,
        type: "error",
      });
      return;
    }

    const { standsToCreate, samplesToSave } = buildCommitPayload([activeStand], {
      selectedProject,
      defaultStatusId,
      registryBarcodes,
    });

    const changedSamples = buildChangedSamplePatches([activeStand]);

    const pendingDeletes = activeStand.aliquots
      .filter((a) => a.existing && a.pendingDelete && a.dbId)
      .map((a) => ({ dbId: a.dbId as string, coordinate: a.coordinate }));

    if (samplesToSave.length === 0 && changedSamples.length === 0 && pendingDeletes.length === 0) {
      toaster.create({
        title: "Ошибка",
        description: "Нет аликвот для сохранения",
        type: "error",
      });
      return;
    }

    const addedRows: SaveSummaryRow[] = samplesToSave.map((sample, idx) => ({
      id: `added-${idx}`,
      coordinate: sample.rack_position || "",
      lvl: sample.lvl || "",
      csp: sample.aliquot_number || "",
      biomaterial: sample.biomaterial_type_id
        ? (biomaterialNameById.get(sample.biomaterial_type_id) ?? "")
        : "",
      kind: "added",
    }));

    const changedRows: SaveSummaryRow[] = buildChangedAliquots(
      activeStand,
      biomaterialNameById,
    ).map((c, idx) => ({
      id: `changed-${idx}`,
      coordinate: c.coordinate,
      lvl: "",
      csp: "",
      biomaterial: "",
      kind: "changed",
      changes: c.changes,
    }));

    const deletedRows: SaveSummaryRow[] = pendingDeletes.map((d, idx) => ({
      id: `deleted-${idx}`,
      coordinate: d.coordinate,
      lvl: "",
      csp: "",
      biomaterial: "",
      kind: "deleted",
    }));

    setSaveError(null);
    setSaveSuccess(null);
    setSaveSummary({
      standId: activeStand.id,
      standBarcode: activeStand.barcode,
      purpose: activeStand.purpose || "",
      rows: [...deletedRows, ...addedRows, ...changedRows],
      totalCount: samplesToSave.length,
      totalChangedCount: changedSamples.length,
      totalDeletedCount: pendingDeletes.length,
      standsToCreate: standsToCreate as CommitStand[],
      samplesToSave,
      changedSamples,
      pendingDeletes,
    });
  };

  const handleConfirmSave = async () => {
    if (!saveSummary) return;
    setIsSaving(true);
    try {
      draft.cancelPendingSave();
      draft.beginCommit();
      try {
        let deletedCount = 0;
        const blockedCoords = new Set<string>();

        if (saveSummary.pendingDeletes.length > 0) {
          const results = await Promise.allSettled(
            saveSummary.pendingDeletes.map((d) => samplesApi.delete(d.dbId)),
          );
          const succeededDbIds: string[] = [];
          const failedCoords: string[] = [];
          results.forEach((result, idx) => {
            const target = saveSummary.pendingDeletes[idx];
            if (result.status === "fulfilled") {
              succeededDbIds.push(target.dbId);
            } else if (target.coordinate) {
              failedCoords.push(target.coordinate.toUpperCase());
            }
          });
          deletedCount = succeededDbIds.length;
          failedCoords.forEach((c) => blockedCoords.add(c));
          if (succeededDbIds.length > 0) {
            draft.dispatch({ type: "DROP_DELETED_ALIQUOTS", dbIds: succeededDbIds });
          }
          if (failedCoords.length > 0) {
            toaster.create({
              title: "Часть удалений не выполнена",
              description: `Координаты не освобождены (образец заблокирован): ${failedCoords.join(", ")}`,
              type: "error",
            });
          }
        }

        const samplesToSave = blockedCoords.size > 0
          ? saveSummary.samplesToSave.filter(
              (s) => !s.rack_position || !blockedCoords.has(s.rack_position.toUpperCase()),
            )
          : saveSummary.samplesToSave;

        const hasNew =
          saveSummary.standsToCreate.length > 0 || samplesToSave.length > 0;

        if (hasNew) {
          const result = await draftsApi.commit({
            version: draft.version,
            stands: saveSummary.standsToCreate,
            samples: samplesToSave,
          });

          let patchError: string | null = null;
          if (saveSummary.changedSamples.length > 0) {
            try {
              await samplesApi.updateBulk(saveSummary.changedSamples);
            } catch (err) {
              patchError =
                err instanceof Error
                  ? err.message
                  : "Не удалось сохранить изменения существующих аликвот";
            }
          }

          if (patchError) {
            toaster.create({
              title: "Сохранено частично",
              description: `Новые аликвоты сохранены (${result.created}). Изменения существующих не сохранены: ${patchError}`,
              type: "error",
            });
          }

          committedSamplesRef.current = result.samples;
          setSaveSuccess({
            created: result.created,
            changedCount: patchError ? 0 : saveSummary.changedSamples.length,
            skippedCount: result.skipped.length,
            deletedCount,
          });
        } else if (saveSummary.changedSamples.length > 0) {
          try {
            const patchResult = await samplesApi.updateBulk(
              saveSummary.changedSamples,
            );
            draft.dispatch({
              type: "MARK_ALIQUOTS_SAVED",
              dbIds: saveSummary.changedSamples.map((s) => s.id),
            });
            toaster.create({
              title: "Сохранено",
              description: `Изменено ${patchResult.updated} аликвот${deletedCount > 0 ? `, удалено ${deletedCount}` : ""}`,
              type: "success",
            });
          } catch (err) {
            const message =
              err instanceof Error
                ? err.message
                : "Не удалось сохранить изменения существующих аликвот";
            toaster.create({
              title: "Не удалось сохранить изменения",
              description: message,
              type: "error",
            });
          }
          setSaveSummary(null);
        } else {
          if (deletedCount > 0) {
            toaster.create({
              title: "Сохранено",
              description: `Удалено ${deletedCount}`,
              type: "success",
            });
          }
          setSaveSummary(null);
        }
      } catch (error) {
        setSaveError(parseCommitError(error));
      } finally {
        draft.endCommit();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleCloseStand = async () => {
    if (!saveSummary) return;
    setIsSaving(true);
    try {
      const remainingStands = stands.filter(
        (s) => s.id !== saveSummary.standId,
      );
      draft.dispatch({ type: "REMOVE_STAND", standId: saveSummary.standId });
      if (remainingStands.length > 0) {
        try {
          const remainingBody: DraftBodyState = {
            ...draft.state,
            stands: remainingStands,
            activeStandId: remainingStands[0].id,
          };
          const saveResult = await draftsApi.save(
            serializeDraftBody(remainingBody),
            draft.version,
          );
          draft.bumpVersion(saveResult.version);
        } catch {
          toaster.create({
            title: "Остаток сессии не сохранён на сервере",
            description:
              "Аликвоты сохранены. Остальные открытые штативы пока только в браузере — не закрывайте вкладку, пока они не сохранятся",
            type: "warning",
          });
        }
      }
      setActiveStandId(remainingStands[0]?.id ?? "");
      setSelectedStandBarcode("");
    } finally {
      setSaveSuccess(null);
      setSaveSummary(null);
      setIsSaving(false);
    }
  };

  const handleKeepStandOpen = () => {
    if (!saveSummary) return;
    const committedForStand = committedSamplesRef.current
      .filter((s): s is CommittedSample & { rack_position: string } => !!s.rack_position)
      .map((s) => ({
        coordinate: s.rack_position,
        dbId: s.id,
        lvl: s.lvl ?? "",
        manufacturer_code: s.aliquot_number,
        biomaterial_type_id: s.biomaterial_type_id ?? "",
        comment: s.comment ?? "",
      }));
    if (committedForStand.length > 0) {
      draft.dispatch({
        type: "MARK_STAND_ALIQUOTS_COMMITTED",
        standId: saveSummary.standId,
        samples: committedForStand,
      });
    }
    committedSamplesRef.current = [];
    setSaveSuccess(null);
    setSaveSummary(null);
  };

  const handleClearDraft = async () => {
    try {
      await draftsApi.remove();
    } catch (err) {
      console.error("Failed to delete draft:", err);
    }
    draft.resetDraft();
    setSelectedStandBarcode("");
  };

  if (draft.status === "loading") {
    return (
      <Box
        width="100%"
        backgroundColor={LINEAR.surface}
        borderWidth="1px"
        borderColor={LINEAR.hairline}
        borderRadius="10px"
        minHeight="80vh"
        display="flex"
        alignItems="center"
        justifyContent="center"
      >
        <Text fontSize="14px" color={LINEAR.textMuted}>
          Загрузка…
        </Text>
      </Box>
    );
  }

  const availableStandsForAdd = availableStands.filter(
    (s) => !stands.some((sess) => sess.barcode === s.barcode),
  );

  return (
    <Box
      width="100%"
      backgroundColor={LINEAR.surface}
      borderWidth="1px"
      borderColor={LINEAR.hairline}
      borderRadius="lg"
      overflow="hidden"
      boxShadow="0 8px 24px rgba(15, 23, 42, 0.04)"
      display="flex"
      flexDirection="column"
      flex="1"
      minHeight="0"
    >
      {draft.versionConflict && (
        <Box
          paddingX="5"
          paddingY="2"
          backgroundColor={LINEAR.warningSoft}
          borderBottomWidth="1px"
          borderBottomColor={LINEAR.warningBorder}
          flexShrink={0}
        >
          <Text fontSize="12px" color={LINEAR.warningText}>
            Черновик изменён в другом месте. Перезагрузите страницу, чтобы
            получить актуальную версию.
          </Text>
        </Box>
      )}

      <Box flex="1" minHeight="0" padding={{ base: "1", md: "1" }} display="flex" flexDirection="column" gap="0.5">
        {draft.status === "restored" && draft.restoredAt && (
          <HStack gap="3" paddingX="2.5" paddingY="1.5" backgroundColor={LINEAR.surfaceMuted} borderRadius="6px">
            <Text fontSize="12px" color={LINEAR.textMuted}>
              Восстановлен черновик от {formatRestoredAt(draft.restoredAt)}
            </Text>
            <Box
              as="button"
              fontSize="12px"
              color={LINEAR.accent}
              cursor="pointer"
              onClick={handleClearDraft}
              _hover={{ textDecoration: "underline" }}
            >
              Очистить
            </Box>
          </HStack>
        )}

        <StandPickerRow
          value={selectedStandBarcode}
          onChange={setSelectedStandBarcode}
          availableStandsForAdd={availableStandsForAdd}
          isAdding={isAddingStand}
          onAdd={handleAddStand}
          compact={!!activeStandId}
        />

        {unplacedAliquots.length > 0 && (
          <HStack
            gap="3"
            paddingX="3"
            paddingY="2"
            backgroundColor={LINEAR.warningSoft}
            borderWidth="1px"
            borderColor={LINEAR.warningBorder}
            borderRadius="6px"
            flexShrink={0}
          >
            <Text fontSize="12px" color={LINEAR.warningText}>
              ⚠ {unplacedAliquots.length} аликвот ждут штатива
            </Text>
            <Box
              as="button"
              marginLeft="auto"
              onClick={() => {
                if (activeStandId) placeUnplacedInActiveStand();
              }}
              aria-disabled={!activeStandId}
              fontSize="12px"
              paddingX="3"
              paddingY="1"
              borderRadius="6px"
              backgroundColor={LINEAR.accent}
              color="white"
              opacity={activeStandId ? 1 : 0.5}
              cursor={activeStandId ? "pointer" : "not-allowed"}
            >
              Разместить в активный
            </Box>
          </HStack>
        )}

        {stands.length === 0 && (
          <Text fontSize="12px" color={LINEAR.textFaint} fontStyle="italic">
            Добавьте штатив, чтобы начать вносить аликвоты
          </Text>
        )}

        <Box flex="1" minHeight="0" display="flex" flexDirection="column">
          <SeriesWorkspace
            activeStand={activeStand}
            stands={stands}
            activeStandId={activeStandId}
            biomaterials={selectableBiomaterials}
            biomaterialNameById={biomaterialNameById}
            locations={locations}
            storages={storages}
            requisiteSuggestions={requisiteSuggestions}
            existingAliquotCodes={existingAliquots?.codes}
            canWrite={can("write")}
            projects={projects}
            projectsLoadError={projectsLoadError}
            onProjectChange={onProjectChange}
            readyCount={totalReady}
            onActivateStand={setActiveStandId}
            onRemoveStandRequest={handleRemoveStandRequest}
            reservedToggleInClearMode={reservedToggleInClearMode}
            reservedToggleDisabled={reservedToggleDisabled}
            reservedToggleLabel={reservedToggleLabel}
            reservedToggleTitle={reservedToggleTitle}
            onClearReserved={handleClearReserved}
            onSealActiveStandWithReserved={sealActiveStandWithReserved}
            inputMode={inputMode}
            onInputModeChange={setInputMode}
          />
        </Box>
      </Box>

      <ScannerActionBar
        readyCount={totalReady}
        reservedCount={totalReserved}
        queuedCount={queuedCount}
        canSave={finalCanSave}
        isSaving={isSaving}
        disabledReason={disabledReason}
        onSave={handleSaveClick}
        onClear={resetForm}
      />

      <SaveSummaryDialog
        open={!!saveSummary}
        standBarcode={saveSummary?.standBarcode ?? ""}
        purpose={saveSummary?.purpose ?? ""}
        rows={saveSummary?.rows ?? []}
        totalCount={saveSummary?.totalCount ?? 0}
        totalChangedCount={saveSummary?.totalChangedCount ?? 0}
        totalDeletedCount={saveSummary?.totalDeletedCount ?? 0}
        isSaving={isSaving}
        error={saveError}
        success={saveSuccess}
        onCancel={() => setSaveSummary(null)}
        onConfirm={handleConfirmSave}
        onCloseStand={handleCloseStand}
        onKeepStandOpen={handleKeepStandOpen}
      />

      <StandTypeDialog
        open={!!standTypeDialog}
        barcode={standTypeDialog?.barcode}
        standTypes={standTypes}
        selectedStandTypeId={selectedStandTypeId}
        isConfirming={isConfirmingStandType}
        onChangeStandTypeId={setSelectedStandTypeId}
        onConfirm={handleConfirmStandType}
        onCancel={handleCancelStandType}
      />

      <RemoveStandDialog
        dialog={removeStandDialog}
        onClose={() => setRemoveStandDialog(null)}
        onConfirm={(standId) => removeStand(standId)}
      />
    </Box>
  );
}
