"use client";

import {
  Badge,
  Dialog,
  Field,
  HStack,
  NativeSelect,
  Spinner,
  Text,
  VStack,
} from "@chakra-ui/react";
import { Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { useAssignLocation } from "../hooks/useAssignLocation";
import { useAssignStorage } from "../hooks/useAssignStorage";
import {
  StandVisualization,
  type StandVisualizationColumn,
} from "@/components/StandVisualization";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useReferenceData } from "@/contexts/ReferenceDataContext";
import {
  type StandContent,
  type StandContentSample,
  standsApi,
} from "@/lib/api/stands";

const USAGE_STATUS_LABELS: Record<string, string> = {
  full: "Полный",
  partial: "Частично использован",
  depleted: "Использован",
  unknown: "Неизвестно",
};

const contentTableColumns: StandVisualizationColumn<StandContentSample>[] = [
  { key: "aliquot", header: "ШК", isMono: true, render: (s) => s.aliquot_number },
  { key: "lvl", header: "ЛВЛ", isMono: true, render: (s) => s.lvl },
  { key: "patient", header: "Пациент", render: (s) => s.patient_number },
  {
    key: "biomaterial",
    header: "Биоматериал",
    render: (s) => s.biomaterial_type_name,
  },
  { key: "project", header: "Проект", render: (s) => s.project_name },
  { key: "position", header: "Позиция", render: (s) => s.rack_position },
  {
    key: "status",
    header: "Статус",
    render: (s) =>
      s.is_reserved
        ? "Резерв"
        : (USAGE_STATUS_LABELS[s.usage_status] ?? s.usage_status),
  },
];

interface StandContentDialogProps {
  standId: string | null;
  standBarcode: string;
  standLocationId: string | null;
  standBiobankStorageId: string | null;
  standRack: string | null;
  standShelf: string | null;
  standCell: string | null;
  onClose: () => void;
  onEditStand: (barcode: string) => void;
  onLocationAssigned: () => void;
  onStorageAssigned: () => void;
}

export function StandContentDialog({
  standId,
  standBarcode,
  standLocationId,
  standBiobankStorageId,
  standRack,
  standShelf,
  standCell,
  onClose,
  onEditStand,
  onLocationAssigned,
  onStorageAssigned,
}: StandContentDialogProps) {
  const { can } = useAuth();
  const { locations, biobankStorages } = useReferenceData();
  const [content, setContent] = useState<StandContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [includeReserved, setIncludeReserved] = useState(true);
  const [locationId, setLocationId] = useState<string | null>(standLocationId);
  const [biobankStorageId, setBiobankStorageId] = useState<string | null>(
    standBiobankStorageId,
  );
  const { assignLocation, saving: savingLocation } =
    useAssignLocation(onLocationAssigned);
  const { assignStorage, saving: savingStorage } =
    useAssignStorage(onStorageAssigned);

  useEffect(() => {
    setLocationId(standLocationId);
  }, [standLocationId]);

  useEffect(() => {
    setBiobankStorageId(standBiobankStorageId);
  }, [standBiobankStorageId]);

  const handleLocationChange = async (value: string) => {
    if (!standId) return;
    const nextLocationId = value || null;
    const ok = await assignLocation(standId, nextLocationId);
    if (ok) setLocationId(nextLocationId);
  };

  const handleStorageChange = async (value: string) => {
    if (!standId) return;
    const nextStorageId = value || null;
    const ok = await assignStorage(standId, nextStorageId);
    if (ok) setBiobankStorageId(nextStorageId);
  };

  useEffect(() => {
    if (!standId) {
      setContent(null);
      return;
    }
    let isMounted = true;
    setLoading(true);
    setError(null);
    standsApi
      .getContent(standId, includeReserved)
      .then((data) => {
        if (isMounted) setContent(data);
      })
      .catch((err) => {
        if (isMounted) {
          setError(
            err instanceof Error
              ? err.message
              : "Не удалось загрузить содержимое штатива",
          );
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [standId, includeReserved]);

  return (
    <Dialog.Root
      open={standId !== null}
      onOpenChange={(details) => {
        if (!details.open) onClose();
      }}
      placement="center"
      size="lg"
    >
      <Dialog.Backdrop />
      <Dialog.Positioner>
        <Dialog.Content maxW="960px" width="95vw" maxHeight="92vh">
          <Dialog.Header
            display="flex"
            justifyContent="space-between"
            alignItems="center"
          >
            <Dialog.Title fontFamily="mono">
              Штатив {standBarcode}
            </Dialog.Title>
            {can("write") && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onEditStand(standBarcode)}
              >
                <Pencil size={14} />
                Редактировать штатив
              </Button>
            )}
          </Dialog.Header>
          <Dialog.Body overflowY="auto" paddingTop="2" paddingBottom="4">
            <Field.Root mb="3" maxWidth="280px">
              <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
                Локация
              </Field.Label>
              {can("write") ? (
                <NativeSelect.Root width="full" disabled={savingLocation}>
                  <NativeSelect.Field
                    width="full"
                    value={locationId ?? ""}
                    onChange={(e) => handleLocationChange(e.target.value)}
                    borderWidth="1px"
                    borderColor="#D8E3EA"
                    borderRadius="md"
                    fontSize="sm"
                    height="36px"
                    paddingX="3"
                    backgroundColor="white"
                    _focus={{
                      borderColor: "#0F766E",
                      boxShadow: "0 0 0 1px #0F766E",
                    }}
                    _hover={{ borderColor: "#94A3B8" }}
                  >
                    <option value="">Без локации</option>
                    {locations.map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.name}
                      </option>
                    ))}
                  </NativeSelect.Field>
                </NativeSelect.Root>
              ) : (
                <Text fontSize="sm">
                  {locations.find((l) => l.id === locationId)?.name ?? "—"}
                </Text>
              )}
            </Field.Root>

            <Field.Root mb="3" maxWidth="280px">
              <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
                Хранилище
              </Field.Label>
              {can("write") ? (
                <NativeSelect.Root width="full" disabled={savingStorage}>
                  <NativeSelect.Field
                    width="full"
                    value={biobankStorageId ?? ""}
                    onChange={(e) => handleStorageChange(e.target.value)}
                    borderWidth="1px"
                    borderColor="#D8E3EA"
                    borderRadius="md"
                    fontSize="sm"
                    height="36px"
                    paddingX="3"
                    backgroundColor="white"
                    _focus={{
                      borderColor: "#0F766E",
                      boxShadow: "0 0 0 1px #0F766E",
                    }}
                    _hover={{ borderColor: "#94A3B8" }}
                  >
                    <option value="">Без хранилища</option>
                    {biobankStorages.map((storage) => (
                      <option key={storage.id} value={storage.id}>
                        {storage.name}
                      </option>
                    ))}
                  </NativeSelect.Field>
                </NativeSelect.Root>
              ) : (
                <Text fontSize="sm">
                  {biobankStorages.find((s) => s.id === biobankStorageId)
                    ?.name ?? "—"}
                </Text>
              )}
            </Field.Root>

            <HStack gap="4" mb="3" flexWrap="wrap">
              <Text fontSize="sm" color="#334155">
                Рэк: {standRack ?? "—"}
              </Text>
              <Text fontSize="sm" color="#334155">
                Полка: {standShelf ?? "—"}
              </Text>
              <Text fontSize="sm" color="#334155">
                Ячейка: {standCell ?? "—"}
              </Text>
            </HStack>

            {loading && (
              <VStack py="10" gap="3">
                <Spinner size="lg" />
                <Text fontSize="sm" color="#64748B">
                  Загрузка содержимого…
                </Text>
              </VStack>
            )}

            {!loading && error && (
              <Text color="red.600" fontSize="sm">
                {error}
              </Text>
            )}

            {!loading && !error && content && (
              <VStack align="stretch" gap="3">
                <HStack gap="2" flexWrap="wrap">
                  <Badge colorPalette="teal" variant="subtle">
                    Занято: {content.occupied}/{content.capacity}
                  </Badge>
                  <Badge colorPalette="gray" variant="subtle">
                    Резерв: {content.reserved}
                  </Badge>
                  <Button
                    size="xs"
                    variant={includeReserved ? "solid" : "outline"}
                    colorPalette={includeReserved ? "teal" : "gray"}
                    onClick={() => setIncludeReserved((v) => !v)}
                  >
                    {includeReserved
                      ? "Резерв в сетке: показан"
                      : "Резерв в сетке: скрыт"}
                  </Button>
                </HStack>

                {content.samples.length === 0 ? (
                  <Text fontSize="sm" color="#64748B" py="6" textAlign="center">
                    Штатив пуст
                  </Text>
                ) : (
                  <StandVisualization
                    standCode={standBarcode}
                    samples={content.samples}
                    rows={content.rows}
                    columns={content.columns}
                    capacity={content.capacity}
                    tableColumns={contentTableColumns}
                  />
                )}
              </VStack>
            )}
          </Dialog.Body>
          <Dialog.CloseTrigger />
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  );
}
