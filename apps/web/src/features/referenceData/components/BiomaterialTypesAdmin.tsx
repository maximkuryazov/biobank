"use client";

import { useCallback, useEffect, useState } from "react";
import { toaster } from "@/components/ui/toaster";
import { useReferenceData } from "@/contexts/ReferenceDataContext";
import {
  type BackendBiomaterial,
  biomaterialsApi,
} from "@/lib/api/biomaterials";
import { DictionaryAdminTable } from "./DictionaryAdminTable";

export function BiomaterialTypesAdmin() {
  const { reload } = useReferenceData();
  const [items, setItems] = useState<BackendBiomaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await biomaterialsApi.getAll({ limit: 500 });
      setItems(response.data);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Не удалось загрузить биоматериалы";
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
      await biomaterialsApi.create({
        name,
        description: description || undefined,
      });
      toaster.create({
        title: "Биоматериал создан",
        type: "success",
      });
      await reload();
      await fetchItems();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Ошибка создания";
      toaster.create({
        title: "Не удалось создать биоматериал",
        description: message,
        type: "error",
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await biomaterialsApi.delete(id);
      toaster.create({
        title: "Биоматериал удалён",
        type: "success",
      });
      await reload();
      await fetchItems();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Ошибка удаления";
      toaster.create({
        title: "Не удалось удалить биоматериал",
        description: message,
        type: "error",
      });
    }
  };

  return (
    <DictionaryAdminTable<BackendBiomaterial>
      title="Типы биоматериалов"
      items={items}
      loading={loading}
      error={error}
      onCreate={handleCreate}
      onDelete={handleDelete}
    />
  );
}
