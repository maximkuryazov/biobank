"use client";

import { useCallback, useEffect, useState } from "react";
import { toaster } from "@/components/ui/toaster";
import { useReferenceData } from "@/contexts/ReferenceDataContext";
import { type BackendLocation, locationsApi } from "@/lib/api/locations";
import { DictionaryAdminTable } from "./DictionaryAdminTable";

export function LocationsAdmin() {
  const { reload } = useReferenceData();
  const [items, setItems] = useState<BackendLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await locationsApi.getAll({ limit: 500 });
      setItems(response.data);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Не удалось загрузить локации";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const handleCreate = async (name: string, description: string) => {
    try {
      await locationsApi.create({
        name,
        description: description || undefined,
      });
      toaster.create({ title: "Локация создана", type: "success" });
      await reload();
      await fetchItems();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Ошибка создания";
      toaster.create({
        title: "Не удалось создать локацию",
        description: message,
        type: "error",
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await locationsApi.delete(id);
      toaster.create({ title: "Локация удалена", type: "success" });
      await reload();
      await fetchItems();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Ошибка удаления";
      toaster.create({
        title: "Не удалось удалить локацию",
        description: message,
        type: "error",
      });
    }
  };

  return (
    <DictionaryAdminTable<BackendLocation>
      title="Локации"
      items={items}
      loading={loading}
      error={error}
      onCreate={handleCreate}
      onDelete={handleDelete}
    />
  );
}
