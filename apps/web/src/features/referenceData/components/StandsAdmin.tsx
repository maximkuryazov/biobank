"use client";

import {
  Box,
  HStack,
  Input,
  Spinner,
  Table,
  Text,
  VStack,
} from "@chakra-ui/react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { toaster } from "@/components/ui/toaster";
import {
  type BiobankStorage,
  biobankStoragesApi,
} from "@/lib/api/biobank_storages";
import { type BackendLocation, locationsApi } from "@/lib/api/locations";
import { samplesApi } from "@/lib/api/samples";
import { type BackendStand, standsApi } from "@/lib/api/stands";
import { type BackendStandType, standTypesApi } from "@/lib/api/standTypes";
import { inferStandCapacity, inferStandSize } from "@/lib/standSize";

export function StandsAdmin() {
  const [items, setItems] = useState<BackendStand[]>([]);
  const [locations, setLocations] = useState<BackendLocation[]>([]);
  const [storages, setStorages] = useState<BiobankStorage[]>([]);
  const [standTypes, setStandTypes] = useState<BackendStandType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newBarcode, setNewBarcode] = useState("");
  const [newStandTypeId, setNewStandTypeId] = useState("");
  const [newLocationId, setNewLocationId] = useState("");
  const [newStorageId, setNewStorageId] = useState("");
  const [creating, setCreating] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [st, loc, stg, types] = await Promise.all([
        standsApi.getAll(),
        locationsApi.getAll({ limit: 500 }),
        biobankStoragesApi.getAll({ limit: 500 }),
        standTypesApi.getAll(),
      ]);
      setItems(Array.isArray(st) ? st : []);
      setLocations(loc.data);
      setStorages(stg.data);
      setStandTypes(Array.isArray(types) ? types : []);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Не удалось загрузить штативы";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const locationName = (id: string | null) =>
    id ? (locations.find((l) => l.id === id)?.name ?? id) : "—";
  const storageName = (id: string | null) =>
    id ? (storages.find((s) => s.id === id)?.name ?? id) : "—";
  const standTypeName = (id: string | null) =>
    id ? (standTypes.find((type) => type.id === id)?.name ?? id) : "—";

  const handleCreate = async () => {
    const selectedType = standTypes.find((type) => type.id === newStandTypeId);
    if (!newBarcode.trim() || !selectedType) return;

    setCreating(true);
    try {
      await standsApi.create({
        barcode: newBarcode.trim(),
        stand_type_id: selectedType.id,
        rows: selectedType.rows,
        columns: selectedType.columns,
        capacity: selectedType.rows * selectedType.columns,
        location_id: newLocationId || undefined,
        biobank_storage_id: newStorageId || undefined,
      });
      toaster.create({ title: "Штатив создан", type: "success" });
      setNewBarcode("");
      setNewStandTypeId("");
      setNewLocationId("");
      setNewStorageId("");
      await fetchAll();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Ошибка создания";
      toaster.create({
        title: "Не удалось создать штатив",
        description: message,
        type: "error",
      });
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string, barcode: string) => {
    let count = 0;
    try {
      const res = await samplesApi.getAll({ stand_id: id, limit: 1 });
      count = res.total;
    } catch {
      count = 0;
    }
    const confirmText =
      count > 0
        ? `Удалить штатив ${barcode} (${count} аликвот)?`
        : `Удалить штатив ${barcode}?`;
    if (!confirm(confirmText)) return;
    try {
      await standsApi.delete(id);
      toaster.create({ title: "Штатив удалён", type: "success" });
      await fetchAll();
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : "Ошибка удаления";
      const message =
        raw === "stand_not_empty"
          ? `В штативе ${count} аликвот, переместите их перед удалением`
          : raw;
      toaster.create({
        title: "Не удалось удалить штатив",
        description: message,
        type: "error",
      });
    }
  };

  const selectStyle = {
    width: "100%",
    height: "32px",
    padding: "0 8px",
    borderRadius: "6px",
    borderWidth: "1px",
    borderColor: "#E2E8F0",
    backgroundColor: "white",
    fontSize: "14px",
  };

  const canCreate =
    !creating && newBarcode.trim().length > 0 && newStandTypeId.length > 0;

  return (
    <VStack align="stretch" gap="4">
      <Text fontSize="lg" fontWeight="600">
        Штативы ({items.length})
      </Text>

      {error && (
        <Box
          padding="3"
          backgroundColor="red.50"
          borderRadius="md"
          color="red.700"
        >
          {error}
        </Box>
      )}

      <Box borderWidth="1px" borderRadius="md" padding="3" backgroundColor="gray.50">
        <Text fontSize="sm" fontWeight="600" marginBottom="2">
          Создать штатив
        </Text>
        <HStack gap="2" flexWrap="wrap">
          <Box flex="1" minWidth="180px">
            <Input
              placeholder="Штрих-код *"
              value={newBarcode}
              onChange={(e) => setNewBarcode(e.target.value)}
              size="sm"
            />
          </Box>
          <Box width="240px">
            <select
              value={newStandTypeId}
              onChange={(e) => setNewStandTypeId(e.target.value)}
              style={selectStyle}
            >
              <option value="">Тип штатива *</option>
              {standTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name} ({type.rows} × {type.columns})
                </option>
              ))}
            </select>
          </Box>
          <Box width="180px">
            <select
              value={newLocationId}
              onChange={(e) => setNewLocationId(e.target.value)}
              style={selectStyle}
            >
              <option value="">Без локации</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </Box>
          <Box width="180px">
            <select
              value={newStorageId}
              onChange={(e) => setNewStorageId(e.target.value)}
              style={selectStyle}
            >
              <option value="">Без хранилища</option>
              {storages.map((stg) => (
                <option key={stg.id} value={stg.id}>
                  {stg.name}
                </option>
              ))}
            </select>
          </Box>
          <Button
            colorPalette="blue"
            size="sm"
            onClick={handleCreate}
            loading={creating}
            disabled={!canCreate}
          >
            + Создать
          </Button>
        </HStack>
        {!loading && standTypes.length === 0 && (
          <Text color="red.600" fontSize="xs" marginTop="2">
            Сначала создайте тип штатива в разделе «Типы штативов».
          </Text>
        )}
      </Box>

      <Box borderWidth="1px" borderRadius="md" overflow="hidden">
        <Table.Root size="sm">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeader>Штрих-код</Table.ColumnHeader>
              <Table.ColumnHeader>Тип</Table.ColumnHeader>
              <Table.ColumnHeader>Размер</Table.ColumnHeader>
              <Table.ColumnHeader>Ёмкость / Занято</Table.ColumnHeader>
              <Table.ColumnHeader>Локация</Table.ColumnHeader>
              <Table.ColumnHeader>Хранилище</Table.ColumnHeader>
              <Table.ColumnHeader>Статус</Table.ColumnHeader>
              <Table.ColumnHeader>Создан</Table.ColumnHeader>
              <Table.ColumnHeader />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {loading && (
              <Table.Row>
                <Table.Cell colSpan={9}>
                  <HStack justify="center" padding="4">
                    <Spinner size="sm" />
                    <Text>Загрузка…</Text>
                  </HStack>
                </Table.Cell>
              </Table.Row>
            )}
            {!loading && items.length === 0 && (
              <Table.Row>
                <Table.Cell colSpan={9}>
                  <Text textAlign="center" color="gray.500" padding="4">
                    Штативов нет
                  </Text>
                </Table.Cell>
              </Table.Row>
            )}
            {items.map((s) => {
              const size =
                s.rows && s.columns
                  ? { rows: s.rows, columns: s.columns }
                  : inferStandSize(s.barcode);
              const capacity = s.capacity ?? inferStandCapacity(s.barcode);
              return (
                <Table.Row key={s.id}>
                  <Table.Cell fontFamily="mono" fontSize="xs">
                    {s.barcode}
                  </Table.Cell>
                  <Table.Cell>{standTypeName(s.stand_type_id)}</Table.Cell>
                  <Table.Cell>
                    {size.rows} × {size.columns}
                  </Table.Cell>
                  <Table.Cell>
                    {s.current_count} / {capacity}
                  </Table.Cell>
                  <Table.Cell>{locationName(s.location_id)}</Table.Cell>
                  <Table.Cell>{storageName(s.biobank_storage_id)}</Table.Cell>
                  <Table.Cell>{s.stand_status}</Table.Cell>
                  <Table.Cell fontSize="xs" color="gray.600">
                    {new Date(s.created_at).toLocaleDateString("ru-RU")}
                  </Table.Cell>
                  <Table.Cell>
                    <Button
                      size="xs"
                      variant="ghost"
                      colorPalette="red"
                      onClick={() => handleDelete(s.id, s.barcode)}
                    >
                      ×
                    </Button>
                  </Table.Cell>
                </Table.Row>
              );
            })}
          </Table.Body>
        </Table.Root>
      </Box>
    </VStack>
  );
}
