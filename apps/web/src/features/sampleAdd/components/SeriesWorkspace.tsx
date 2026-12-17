"use client";

import { Box, Grid, HStack, Text, VStack } from "@chakra-ui/react";
import { X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { RequirePermission } from "@/components/RequirePermission";
import { Button } from "@/components/ui/button";
import { type AliquotUpsertPatch, type Stand, useDraft } from "@/contexts/DraftProvider";
import { useAliquotForm } from "@/hooks/useAliquotForm";
import type { BiobankStorage } from "@/lib/api/biobank_storages";
import type { BackendBiomaterial } from "@/lib/api/biomaterials";
import type { BackendLocation } from "@/lib/api/locations";
import type { Project } from "@/types/sample";
import type { InputMode } from "../lib/inputMode";
import type { ProjectsLoadError } from "../hooks/useScannerDictionaries";
import { useSeriesController } from "../hooks/useSeriesController";
import { useStandRequisites } from "../hooks/useStandRequisites";
import { activeStandEntryAt, existingOccupiedCoords, lvlDuplicateCoordsInStand } from "../lib/seriesCells";
import { LINEAR } from "../lib/tokens";
import { AliquotEditor } from "./AliquotEditor";
import { AliquotsTable } from "./AliquotsTable";
import { CspDuplicateDialog } from "./DuplicateDialogs";
import { FillModeBar } from "./FillModeBar";
import { ProjectSelect } from "./ProjectSelect";
import { SeriesCardRow } from "./SeriesCardRow";
import { StandInfoBar } from "./StandInfoBar";
import { StandRequisitesDialog } from "./StandRequisitesDialog";
import { TechnoMatrix } from "./TechnoMatrix";

interface RequisiteSuggestions {
  racks: string[];
  shelves: string[];
  cells: string[];
}

interface SeriesWorkspaceProps {
  activeStand: Stand | null;
  stands: Stand[];
  activeStandId: string;
  biomaterials: BackendBiomaterial[];
  biomaterialNameById: Map<string, string>;
  locations: BackendLocation[];
  storages: BiobankStorage[];
  requisiteSuggestions: RequisiteSuggestions;
  existingAliquotCodes: Set<string> | undefined;
  canWrite: boolean;
  projects: Project[];
  projectsLoadError: ProjectsLoadError;
  onProjectChange: (project: string) => void;
  readyCount: number;
  onActivateStand: (standId: string) => void;
  onRemoveStandRequest: (standId: string) => void;
  reservedToggleInClearMode: boolean;
  reservedToggleDisabled: boolean;
  reservedToggleLabel: string;
  reservedToggleTitle: string;
  onClearReserved: () => void;
  onSealActiveStandWithReserved: () => void;
  inputMode: InputMode;
  onInputModeChange: (value: InputMode) => void;
}

export function SeriesWorkspace({
  activeStand,
  stands,
  activeStandId,
  biomaterials,
  biomaterialNameById,
  locations,
  storages,
  requisiteSuggestions,
  existingAliquotCodes,
  canWrite,
  projects,
  projectsLoadError,
  onProjectChange,
  readyCount,
  onActivateStand,
  onRemoveStandRequest,
  reservedToggleInClearMode,
  reservedToggleDisabled,
  reservedToggleLabel,
  reservedToggleTitle,
  onClearReserved,
  onSealActiveStandWithReserved,
  inputMode,
  onInputModeChange,
}: SeriesWorkspaceProps) {
  const draft = useDraft();
  const { removeAliquot, removeAliquotsAtCoordinates } = useAliquotForm();

  const upsertAtCoordinate = useCallback(
    (coordinate: string, patch: AliquotUpsertPatch) => {
      draft.dispatch({ type: "UPSERT_ALIQUOT_AT_COORDINATE", coordinate, patch });
    },
    [draft],
  );

  const removeAtCoordinate = useCallback(
    (coordinate: string) => {
      if (!activeStand) return;
      const entry = activeStandEntryAt(activeStand, coordinate);
      if (!entry) return;
      void removeAliquot(activeStand.id, entry.id);
    },
    [activeStand, removeAliquot],
  );

  const removeManyAtCoordinates = useCallback(
    (coordinates: string[]) => {
      if (!activeStand) return;
      removeAliquotsAtCoordinates(activeStand.id, coordinates);
    },
    [activeStand, removeAliquotsAtCoordinates],
  );

  const standRequisites = useStandRequisites(activeStand?.barcode ?? null);
  const [requisitesDialogOpen, setRequisitesDialogOpen] = useState(false);

  const requisitesSummaryParts: string[] = [];
  const requisitesLocation = locations.find((l) => l.id === standRequisites.value.location_id);
  if (requisitesLocation) requisitesSummaryParts.push(requisitesLocation.name);
  if (standRequisites.value.rack) requisitesSummaryParts.push(`рэк ${standRequisites.value.rack}`);
  if (standRequisites.value.shelf) requisitesSummaryParts.push(`полка ${standRequisites.value.shelf}`);
  if (standRequisites.value.cell) requisitesSummaryParts.push(`ячейка ${standRequisites.value.cell}`);
  const requisitesButtonLabel =
    requisitesSummaryParts.length > 0
      ? requisitesSummaryParts.join(" · ")
      : "Назначить место хранения штатива";

  const controller = useSeriesController({
    activeStand,
    stands,
    biomaterials,
    standRequisites: standRequisites.value,
    existingAliquotCodes,
    upsertAtCoordinate,
    removeAtCoordinate,
    removeManyAtCoordinates,
    inputMode,
    onInputModeChange,
  });

  const currentDraftCsp = controller.state.scanInputCsp;
  const isCspInvalid = /[^a-zA-Z0-9а-яА-ЯёЁ]/.test(currentDraftCsp) || currentDraftCsp.length > 100;
  
  if (draft) {
    (draft as any).isCspInputInvalid = isCspInvalid;
  }

  const duplicateLvlCoords = useMemo(
    () => (activeStand ? lvlDuplicateCoordsInStand(stands, activeStand.id) : new Set<string>()),
    [stands, activeStand],
  );

  const existingOccupiedCoordsSet = useMemo(
    () => (activeStand ? existingOccupiedCoords(activeStand) : new Set<string>()),
    [activeStand],
  );

  if (!activeStand) return null;

  return (
    <VStack align="stretch" gap="1.5" width="full" flex="1" minHeight="0">
      <VStack align="stretch" gap="0.5" minHeight="100%" flexShrink="0">
        {stands.length > 1 && (
          <HStack gap="1.5" wrap="wrap">
            {stands.map((stand) => {
              const isActive = stand.id === activeStandId;
              return (
                <HStack
                  key={stand.id}
                  gap="1"
                  paddingX="2"
                  paddingY="1"
                  borderWidth="1px"
                  borderColor={isActive ? LINEAR.accent : LINEAR.hairline}
                  borderRadius="6px"
                  backgroundColor={isActive ? LINEAR.accentSoft : LINEAR.surface}
                  cursor={isActive ? "default" : "pointer"}
                  onClick={() => !isActive && onActivateStand(stand.id)}
                >
                  <Text fontFamily={LINEAR.mono} fontSize="11px" fontWeight="600" color={isActive ? LINEAR.accent : LINEAR.text}>
                    {stand.barcode}
                  </Text>
                  {canWrite && (
                    <Box
                      as="button"
                      aria-label={`Удалить штатив ${stand.barcode}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveStandRequest(stand.id);
                      }}
                      display="flex"
                      alignItems="center"
                      color={LINEAR.textMuted}
                      padding="0"
                    >
                      <X size={11} />
                    </Box>
                  )}
                </HStack>
              );
            })}
          </HStack>
        )}

        <StandInfoBar
          barcode={activeStand.barcode}
          rows={controller.state.standRows}
          cols={controller.state.standCols}
          counts={controller.counts}
          purpose={activeStand.purpose ?? ""}
          onPurposeChange={(value) =>
            draft.dispatch({ type: "SET_STAND_PURPOSE", standId: activeStand.id, value })
          }
          onRemove={canWrite ? () => onRemoveStandRequest(activeStand.id) : undefined}
          middleSlot={
            <>
              <RequirePermission action="write">
                <HStack gap="2" align="center">
                  <Text fontSize="12px" fontWeight="600" color={LINEAR.textMuted}>
                    Расположение штатива
                  </Text>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setRequisitesDialogOpen(true)}
                  >
                    {requisitesButtonLabel}
                  </Button>
                </HStack>
              </RequirePermission>
              <Box minWidth="200px" maxWidth="300px">
                <ProjectSelect
                  projects={projects}
                  selectedProject={draft.state.project_id}
                  projectsLoadError={projectsLoadError}
                  onProjectChange={onProjectChange}
                />
              </Box>
            </>
          }
          extra={
            <RequirePermission action="write">
              <Button
                size="xs"
                variant="outline"
                onClick={reservedToggleInClearMode ? onClearReserved : onSealActiveStandWithReserved}
                disabled={reservedToggleDisabled}
                title={reservedToggleTitle}
              >
                {reservedToggleLabel}
              </Button>
            </RequirePermission>
          }
        />

        <StandRequisitesDialog
          open={requisitesDialogOpen}
          onOpenChange={setRequisitesDialogOpen}
          value={standRequisites.value}
          saving={standRequisites.saving}
          suggestions={requisiteSuggestions}
          locations={locations}
          storages={storages}
          onSave={standRequisites.save}
        />

        <Box
          opacity={controller.standSelected ? 1 : 0.4}
          pointerEvents={controller.standSelected ? "auto" : "none"}
          flex="1"
          minHeight="0"
          display="flex"
          flexDirection="column"
        >
          <VStack align="stretch" gap="2" flex="1" minHeight="0">
            <Box minHeight="80px">
              <SeriesCardRow
                coords={controller.rowCoords}
                cells={controller.cells}
                selectedCoord={controller.state.selectedCoord}
                columns={controller.state.standCols}
                duplicateLvlCoords={duplicateLvlCoords}
                existingOccupiedCoords={existingOccupiedCoordsSet}
                onSelect={controller.selectCell}
                onRemove={controller.removeFromSeries}
                onRemoveAll={controller.removeAllFromSeries}
              />
            </Box>

            <Grid
              templateColumns={{ base: "1fr", lg: "repeat(3, minmax(0, 1fr))" }}
              gap="3"
              alignItems="stretch"
            >
              <FillModeBar
                direction={controller.state.direction}
                inputMode={inputMode}
                activeCoord={controller.state.selectedCoord ?? controller.state.startCell}
                onDirectionChange={controller.setDirection}
                onInputModeChange={controller.setInputMode}
                biomaterials={biomaterials}
                selectedBiomaterial={controller.state.selectedBiomaterial}
                onBiomaterialChange={controller.setBiomaterial}
              />

              <AliquotEditor
                selectedCoord={controller.state.selectedCoord}
                cell={controller.selectedCell}
                activeField={controller.state.activeField}
                inputMode={inputMode}
                scanInputLvl={controller.state.scanInputLvl}
                scanInputCsp={controller.state.scanInputCsp}
                lvlBlocked={controller.scanLvlBlocked}
                lvlChecking={controller.lvlCheck.checking}
                lvlConflictStandBarcode={controller.scanLvlConflictStandBarcode}
                cspDuplicate={controller.scanCspDuplicate}
                cspConflictStandBarcode={controller.scanCspConflictStandBarcode}
                onScanInputLvlChange={(v) => controller.setScanInput("lvl", v)}
                onScanInputCspChange={(v) => controller.setScanInput("csp", v)}
                onScanSubmitLvl={controller.submitLvl}
                onScanSubmitCsp={controller.submitCsp}
                comment={controller.selectedComment}
                onCommentChange={controller.setComment}
                onCommentBlur={controller.resumeAfterEdit}
              />

              <TechnoMatrix
                rows={controller.state.standRows}
                cols={controller.state.standCols}
                standBarcode={activeStand.barcode}
                cells={controller.cells}
                selectedCoord={controller.state.selectedCoord}
                isStartSelectable={controller.isStartSelectable}
                duplicateLvlCoords={duplicateLvlCoords}
                onStartCellSelect={controller.setStartCell}
                onCellSelect={controller.selectCell}
              />
            </Grid>
          </VStack>
        </Box>
      </VStack>

      <AliquotsTable
        stand={activeStand}
        readyCount={readyCount}
        biomaterialNameById={biomaterialNameById}
        duplicateLvlCoords={duplicateLvlCoords}
      />

      <CspDuplicateDialog
        open={controller.state.dialog.kind === "cspDuplicate"}
        code={controller.state.dialog.kind === "cspDuplicate" ? controller.state.dialog.code : ""}
        onConfirm={controller.confirmCspDuplicate}
        onCancel={controller.cancelDialog}
      />

    </VStack>
  );
}
