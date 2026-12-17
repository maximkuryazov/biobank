"use client";

import {
  Box,
  Button,
  Card,
  Dialog,
  Field,
  HStack,
  IconButton,
  Input,
  NativeSelect,
  Table,
  Text,
  VStack,
} from "@chakra-ui/react";
import { Check, ChevronLeft, ChevronRight, Pencil, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { SampleLocationView } from "@/components/SampleLocationView";
import { useAuth } from "@/contexts/AuthContext";
import { BatchRequisitesSection } from "@/features/sampleAdd/components/BatchRequisitesSection";
import type { StandRequisitesValue } from "@/features/sampleAdd/hooks/useStandRequisites";
import { LINEAR } from "@/features/sampleAdd/lib/tokens";
import { type BiobankStorage, biobankStoragesApi } from "@/lib/api/biobank_storages";
import { type BackendLocation, locationsApi } from "@/lib/api/locations";
import { samplesApi } from "@/lib/api/samples";
import { standsApi } from "@/lib/api/stands";
import { statusesApi } from "@/lib/api/statuses";
import type { Sample } from "@/types/sample";
import { SampleTableRow } from "./SampleTableRow";

const EMPTY_PLACE: StandRequisitesValue = {
  rack: "",
  shelf: "",
  cell: "",
  location_id: "",
  biobank_storage_id: "",
};

const SAVED_CONFIRMATION_DELAY_MS = 500;

interface RefOption {
  id: string;
  name: string;
}

interface SampleTableProps {
  samples: Sample[];
  currentPage: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onSampleUpdated?: (updatedSample: Sample) => void;
  headerActions?: ReactNode;
}

export const SampleTable = ({
  samples,
  currentPage,
  totalPages,
  total,
  onSampleUpdated,
  headerActions,
  pageSize,
  onPageChange,
}: SampleTableProps) => {
  const { can } = useAuth();
  const isAdmin = can("delete");

  const [selectedSample, setSelectedSample] = useState<Sample | null>(null);
  const [editedSample, setEditedSample] = useState<Sample | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);

  const [locations, setLocations] = useState<BackendLocation[]>([]);
  const [storages, setStorages] = useState<BiobankStorage[]>([]);
  const [statuses, setStatuses] = useState<RefOption[]>([]);
  const [placeSuggestions, setPlaceSuggestions] = useState<{
    racks: string[];
    shelves: string[];
    cells: string[];
  }>({ racks: [], shelves: [], cells: [] });

  const [placeValue, setPlaceValue] = useState<StandRequisitesValue>(EMPTY_PLACE);
  const [placeValueOriginal, setPlaceValueOriginal] = useState<StandRequisitesValue>(EMPTY_PLACE);
  const [placeLoading, setPlaceLoading] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const [locResp, statResp, storResp, suggResp] = await Promise.all([
          locationsApi.getAll({ limit: 1000 }),
          statusesApi.getAll({ limit: 1000 }),
          biobankStoragesApi.getAll({ limit: 1000 }),
          samplesApi.getRequisiteSuggestions(),
        ]);
        setLocations(locResp.data);
        setStatuses(statResp.data.map((s) => ({ id: s.id, name: s.name })));
        setStorages(storResp.data);
        setPlaceSuggestions(suggResp);
      } catch (err) {
        console.error("Failed to load refs:", err);
      }
    };
    load();
  }, []);

  const handleViewDetails = (sample: Sample) => {
    setSelectedSample(sample);
    setEditedSample({ ...sample });
    setIsEditMode(false);
    setIsDialogOpen(true);
  };

  const handleEnterEditMode = () => {
    if (!selectedSample) return;
    setEditedSample({ ...selectedSample });
    setIsEditMode(true);
    setSaveError(null);
    setSaved(false);
    if (!selectedSample.stand_id) {
      setPlaceValue(EMPTY_PLACE);
      setPlaceValueOriginal(EMPTY_PLACE);
      return;
    }
    setPlaceLoading(true);
    standsApi
      .getRequisites(selectedSample.stand_id)
      .then((requisites) => {
        const loaded: StandRequisitesValue = {
          rack: requisites.rack ?? "",
          shelf: requisites.shelf ?? "",
          cell: requisites.cell ?? "",
          location_id: requisites.location_id ?? "",
          biobank_storage_id: requisites.biobank_storage_id ?? "",
        };
        setPlaceValue(loaded);
        setPlaceValueOriginal(loaded);
      })
      .catch((err) => {
        console.error("Failed to load stand requisites:", err);
        setPlaceValue(EMPTY_PLACE);
        setPlaceValueOriginal(EMPTY_PLACE);
      })
      .finally(() => setPlaceLoading(false));
  };

  const handleCancelEdit = () => {
    setEditedSample(selectedSample ? { ...selectedSample } : null);
    setIsEditMode(false);
    setSaveError(null);
    setSaved(false);
  };

  const placeChanged =
    placeValue.rack !== placeValueOriginal.rack ||
    placeValue.shelf !== placeValueOriginal.shelf ||
    placeValue.cell !== placeValueOriginal.cell ||
    placeValue.location_id !== placeValueOriginal.location_id ||
    placeValue.biobank_storage_id !== placeValueOriginal.biobank_storage_id;

  const handleSaveEdit = async () => {
    if (!editedSample) return;

    setIsSaving(true);
    setSaveError(null);
    let placeRequestSucceeded = false;
    try {
      if (editedSample.stand_id && placeChanged) {
        await standsApi.updateRequisites(editedSample.stand_id, {
          rack: placeValue.rack.trim() || null,
          shelf: placeValue.shelf.trim() || null,
          cell: placeValue.cell.trim() || null,
          location_id: placeValue.location_id || null,
          biobank_storage_id: placeValue.biobank_storage_id || null,
        });
        placeRequestSucceeded = true;
      }
      await samplesApi.update(editedSample.id, {
        lvl: editedSample.lvl ?? undefined,
        visit_number: editedSample.visit_number ?? undefined,
        rack_position: editedSample.rack_position ?? undefined,
        status_id: editedSample.status_id,
      });

      const mergedSample: Sample = placeChanged
        ? {
            ...editedSample,
            rack: placeValue.rack.trim() || null,
            shelf: placeValue.shelf.trim() || null,
            cell: placeValue.cell.trim() || null,
            location_id: placeValue.location_id || null,
            location_name:
              locations.find((l) => l.id === placeValue.location_id)?.name ?? null,
            biobank_storage_id: placeValue.biobank_storage_id || null,
            biobank_storage_name:
              storages.find((s) => s.id === placeValue.biobank_storage_id)?.name ??
              null,
          }
        : { ...editedSample };

      setSelectedSample(mergedSample);
      onSampleUpdated?.(mergedSample);
      setSaved(true);
      setTimeout(() => {
        setIsDialogOpen(false);
        setIsEditMode(false);
        setSaved(false);
      }, SAVED_CONFIRMATION_DELAY_MS);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Не удалось сохранить изменения";
      setSaveError(
        placeRequestSucceeded
          ? `Место штатива сохранено, но остальные поля не сохранились: ${message}`
          : message,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const editFieldsDisabled = isSaving || saved;

  const handleDialogClose = () => {
    if (editFieldsDisabled) return;
    setIsDialogOpen(false);
    setIsEditMode(false);
  };

  const startRecord = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endRecord = Math.min(currentPage * pageSize, total);

  return (
    <>
      <Card.Root
        width="full"
        maxWidth="100%"
        mx="0"
        minWidth="0"
        overflow="hidden"
        backgroundColor="#FFFFFF"
        borderColor="#D8E3EA"
        borderWidth="1px"
        borderRadius="lg"
        boxShadow="0 8px 24px rgba(15, 23, 42, 0.06)"
      >
        <Card.Header paddingX="4" paddingY="1.5" backgroundColor="#F8FAFC">
          <HStack justify="space-between" align="center" gap="3">
            <Card.Title fontSize={{ base: "lg", md: "xl" }} color="#0F172A">
              Образцы (
              {total > 0 ? `${startRecord}-${endRecord} из ${total}` : "0"})
            </Card.Title>
            {headerActions}
          </HStack>
        </Card.Header>
        <Card.Body
          paddingX="3"
          paddingTop="0"
          paddingBottom="2"
          width="full"
          maxWidth="100%"
          minWidth="0"
          overflow="hidden"
        >
          {samples.length === 0 ? (
            <Box padding="8" textAlign="center">
              <Text fontSize="sm" color="#64748B">
                Образцы не найдены
              </Text>
            </Box>
          ) : (
            <>
              <Box
                data-testid="sample-library-table-scroll"
                width="100%"
                maxWidth="100%"
                minWidth="0"
                overflowX="auto"
                overflowY="auto"
                height={{
                  base: "min(440px, 54vh)",
                  md: "min(500px, calc(100vh - 325px))",
                }}
              >
                <Table.Root
                  size="sm"
                  minWidth="1700px"
                  width="max-content"
                >
                  <Table.Header
                    backgroundColor="#F8FAFC"
                    borderBottomWidth="2px"
                    borderBottomColor="#D8E3EA"
                    position="sticky"
                    top="0"
                    zIndex="1"
                  >
                    <Table.Row>
                      <Table.ColumnHeader
                        paddingY="1.5"
                        fontSize={{ base: "xs", md: "sm" }}
                        fontWeight="700"
                        color="#475569"
                        whiteSpace="nowrap"
                      >
                        Проект
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="1.5"
                        fontSize={{ base: "xs", md: "sm" }}
                        fontWeight="700"
                        color="#475569"
                        whiteSpace="nowrap"
                      >
                        ШК аликвоты
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="1.5"
                        fontSize={{ base: "xs", md: "sm" }}
                        fontWeight="700"
                        color="#475569"
                        whiteSpace="nowrap"
                      >
                        № пациента
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="1.5"
                        fontSize={{ base: "xs", md: "sm" }}
                        fontWeight="700"
                        color="#475569"
                        whiteSpace="nowrap"
                      >
                        № визита
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="1.5"
                        fontSize={{ base: "xs", md: "sm" }}
                        fontWeight="700"
                        color="#475569"
                        whiteSpace="nowrap"
                      >
                        LVL
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="1.5"
                        fontSize={{ base: "xs", md: "sm" }}
                        fontWeight="700"
                        color="#475569"
                        whiteSpace="nowrap"
                      >
                        Тип биоматериала
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="1.5"
                        fontSize={{ base: "xs", md: "sm" }}
                        fontWeight="700"
                        color="#475569"
                        whiteSpace="nowrap"
                      >
                        Расположение
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="1.5"
                        fontSize={{ base: "xs", md: "sm" }}
                        fontWeight="700"
                        color="#475569"
                        whiteSpace="nowrap"
                      >
                        Статус
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="1.5"
                        fontSize={{ base: "xs", md: "sm" }}
                        fontWeight="700"
                        color="#475569"
                        whiteSpace="nowrap"
                      >
                        Локация
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="1.5"
                        fontSize={{ base: "xs", md: "sm" }}
                        fontWeight="700"
                        color="#475569"
                        whiteSpace="nowrap"
                      >
                        Хранилище
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="1.5"
                        fontSize={{ base: "xs", md: "sm" }}
                        fontWeight="700"
                        color="#475569"
                        whiteSpace="nowrap"
                      >
                        Назначение
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="1.5"
                        fontSize={{ base: "xs", md: "sm" }}
                        fontWeight="700"
                        color="#475569"
                        whiteSpace="nowrap"
                      >
                        Дата
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="1.5"
                        textAlign="center"
                        fontSize={{ base: "xs", md: "sm" }}
                        fontWeight="700"
                        color="#475569"
                        whiteSpace="nowrap"
                      >
                        Действия
                      </Table.ColumnHeader>
                    </Table.Row>
                  </Table.Header>
                   <Table.Body>
      {samples
        .filter((sample, index, self) => self.findIndex((s) => s.id === sample.id) === index)
        .map((sample) => (
          <SampleTableRow
            key={sample.id}
            sample={sample}
            onViewDetails={handleViewDetails}
          />
        ))}
    </Table.Body>
                </Table.Root>
              </Box>

              {totalPages > 1 && (
                <HStack
                  justify="space-between"
                  align="center"
                  width="full"
                  marginTop="2"
                  paddingTop="2"
                  borderTopWidth="1px"
                  borderTopColor="#D8E3EA"
                  flexWrap="wrap"
                  gap="2"
                >
                  <Text fontSize="sm" color="#475569">
                    Страница {currentPage} из {totalPages}
                  </Text>
                  <HStack gap="2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onPageChange(currentPage - 1)}
                      disabled={currentPage === 1}
                    >
                      <ChevronLeft size={16} />
                      Предыдущая
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onPageChange(currentPage + 1)}
                      disabled={currentPage === totalPages}
                    >
                      Следующая
                      <ChevronRight size={16} />
                    </Button>
                  </HStack>
                </HStack>
              )}
            </>
          )}
        </Card.Body>
      </Card.Root>

      {selectedSample && editedSample && (
        <Dialog.Root
          open={isDialogOpen}
          onOpenChange={(details) => {
            if (!details.open) handleDialogClose();
          }}
          placement="center"
          size="md"
        >
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content maxW="900px" width="95vw" maxHeight="96vh">
              <Dialog.Header
                display="flex"
                justifyContent="space-between"
                alignItems="center"
              >
                <Dialog.Title>Детали образца</Dialog.Title>
                {isAdmin && !isEditMode && (
                  <IconButton
                    aria-label="Редактировать"
                    variant="ghost"
                    size="sm"
                    onClick={handleEnterEditMode}
                    _hover={{ backgroundColor: "blue.100" }}
                  >
                    <Pencil size={18} />
                  </IconButton>
                )}
                {isEditMode && (
                  <IconButton
                    aria-label="Отменить редактирование"
                    variant="ghost"
                    size="sm"
                    onClick={handleCancelEdit}
                    disabled={editFieldsDisabled}
                    _hover={{ backgroundColor: "red.100" }}
                  >
                    <X size={18} />
                  </IconButton>
                )}
              </Dialog.Header>
              <Dialog.Body overflowY="auto" paddingTop="2" paddingBottom="3">
                {!isEditMode ? (
                  <SampleLocationView sample={selectedSample} />
                ) : (
                  <VStack gap="4" align="stretch">
                    <Field.Root>
                      <Field.Label>LVL</Field.Label>
                      <Input
                        value={editedSample.lvl || ""}
                        disabled={editFieldsDisabled}
                        onChange={(e) =>
                          setEditedSample({
                            ...editedSample,
                            lvl: e.target.value || null,
                          })
                        }
                      />
                    </Field.Root>
                    <Field.Root>
                      <Field.Label>№ визита</Field.Label>
                      <Input
                        type="number"
                        value={editedSample.visit_number || ""}
                        disabled={editFieldsDisabled}
                        onChange={(e) =>
                          setEditedSample({
                            ...editedSample,
                            visit_number: e.target.value || null,
                          })
                        }
                      />
                    </Field.Root>
                    <Field.Root>
                      <Field.Label>Координаты</Field.Label>
                      <Input
                        value={editedSample.rack_position || ""}
                        disabled={editFieldsDisabled}
                        onChange={(e) =>
                          setEditedSample({
                            ...editedSample,
                            rack_position: e.target.value,
                          })
                        }
                      />
                    </Field.Root>
                    <Field.Root>
                      <Field.Label>Статус</Field.Label>
                      <NativeSelect.Root disabled={statuses.length === 0 || editFieldsDisabled}>
                        <NativeSelect.Field
                          value={editedSample.status_id}
                          onChange={(e) => {
                            const id = e.target.value;
                            const name =
                              statuses.find((s) => s.id === id)?.name ?? "";
                            setEditedSample({
                              ...editedSample,
                              status_id: id,
                              status_name: name,
                            });
                          }}
                        >
                          {statuses.length === 0 && (
                            <option value="" disabled>
                              — загрузка —
                            </option>
                          )}
                          {statuses.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </NativeSelect.Field>
                      </NativeSelect.Root>
                    </Field.Root>
                    <Field.Root>
                      <Field.Label>Место штатива</Field.Label>
                      {editedSample.stand_id ? (
                        <BatchRequisitesSection
                          value={placeValue}
                          suggestions={placeSuggestions}
                          locations={locations}
                          storages={storages}
                          onChange={setPlaceValue}
                          disabled={editFieldsDisabled || placeLoading}
                        />
                      ) : (
                        <Text fontSize="14px" color="gray.600">
                          Образец не привязан к штативу
                        </Text>
                      )}
                    </Field.Root>
                    {saveError && (
                      <Text fontSize="12px" color={LINEAR.danger}>
                        {saveError}
                      </Text>
                    )}
                    {saved && (
                      <HStack gap="2" color={LINEAR.accent}>
                        <Check size={16} />
                        <Text fontSize="12px">Сохранено</Text>
                      </HStack>
                    )}
                  </VStack>
                )}
              </Dialog.Body>
              {isEditMode && (
                <Dialog.Footer>
                  <HStack gap="3">
                    <Button
                      variant="outline"
                      onClick={handleCancelEdit}
                      disabled={editFieldsDisabled}
                    >
                      Отмена
                    </Button>
                    <Button
                      colorPalette="blue"
                      onClick={handleSaveEdit}
                      loading={isSaving}
                      disabled={editFieldsDisabled}
                    >
                      Сохранить
                    </Button>
                  </HStack>
                </Dialog.Footer>
              )}
              <Dialog.CloseTrigger />
            </Dialog.Content>
          </Dialog.Positioner>
        </Dialog.Root>
      )}
    </>
  );
};
