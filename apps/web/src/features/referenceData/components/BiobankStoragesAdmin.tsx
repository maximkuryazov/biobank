"use client";

import { Box } from "@chakra-ui/react";
import { useCallback, useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { toaster } from "@/components/ui/toaster";
import {
  type BiobankStorage,
  biobankStoragesApi,
} from "@/lib/api/biobank_storages";
import { type BackendLocation, locationsApi } from "@/lib/api/locations";
import { DictionaryAdminTable } from "./DictionaryAdminTable";

export function BiobankStoragesAdmin() {
  const [items, setItems] = useState<BiobankStorage[]>([]);
  const [locations, setLocations] = useState<BackendLocation[]>([]);
  const [locationId, setLocationId] = useState<string>("");
  const [temperature, setTemperature] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [storages, locs] = await Promise.all([
        biobankStoragesApi.getAll({ limit: 500 }),
        locationsApi.getAll({ limit: 500 }),
      ]);
      setItems(storages.data);
      setLocations(locs.data);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Не удалось загрузить хранилища";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const locationName = (id: string | null) => {
    if (!id) return "—";
    return locations.find((l) => l.id === id)?.name ?? id;
  };

  const handleCreate = async (name: string, description: string) => {
    try {
      await biobankStoragesApi.create({
        name,
        description: description || undefined,
        location_id: locationId || undefined,
        temperature: temperature ? Number(temperature) : undefined,
      });
      toaster.create({ title: "Хранилище создано", type: "success" });
      setLocationId("");
      setTemperature("");
      await fetchItems();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Ошибка создания";
      toaster.create({
        title: "Не удалось создать хранилище",
        description: message,
        type: "error",
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await biobankStoragesApi.delete(id);
      toaster.create({ title: "Хранилище удалено", type: "success" });
      await fetchItems();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Ошибка удаления";
      toaster.create({
        title: "Не удалось удалить хранилище",
        description: message,
        type: "error",
      });
    }
  };

  return (
    <DictionaryAdminTable<BiobankStorage>
      title="Хранилища биобанка"
      items={items}
      loading={loading}
      error={error}
      onCreate={handleCreate}
      onDelete={handleDelete}
      extraColumns={[
        {
          header: "Локация",
          cell: (item) => locationName(item.location_id),
        },
        {
          header: "Температура",
          cell: (item) => item.temperature ?? "—",
        },
      ]}
      extraCreateFields={
        <>
          <Box minWidth="180px">
            <select
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              style={{
                width: "100%",
                height: "32px",
                padding: "0 8px",
                borderRadius: "6px",
                borderWidth: "1px",
                borderColor: "#E2E8F0",
                backgroundColor: "white",
                fontSize: "14px",
              }}
            >
              <option value="">Без локации</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </Box>
          <Box minWidth="140px">
            <Input
              type="number"
              placeholder="Температура, °C"
              value={temperature}
              onChange={(e) => setTemperature(e.target.value)}
              size="sm"
              backgroundColor="#F8FAFC"
              borderColor="#D8E3EA"
              _focus={{ borderColor: "#0F766E", boxShadow: "0 0 0 1px #0F766E" }}
            />
          </Box>
        </>
      }
    />
  );
}
