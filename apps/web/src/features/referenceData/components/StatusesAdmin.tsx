"use client";

import { HStack } from "@chakra-ui/react";
import { useCallback, useEffect, useState } from "react";
import { toaster } from "@/components/ui/toaster";
import { useReferenceData } from "@/contexts/ReferenceDataContext";
import { type BackendStatus, statusesApi } from "@/lib/api/statuses";
import { DictionaryAdminTable } from "./DictionaryAdminTable";

export function StatusesAdmin() {
  const { reload } = useReferenceData();
  const [items, setItems] = useState<BackendStatus[]>([]);
  const [isTerminal, setIsTerminal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await statusesApi.getAll({ limit: 500 });
      setItems(response.data);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Не удалось загрузить статусы";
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
      await statusesApi.create({
        name,
        description: description || undefined,
        is_terminal: isTerminal,
      });
      toaster.create({ title: "Статус создан", type: "success" });
      setIsTerminal(false);
      await reload();
      await fetchItems();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Ошибка создания";
      toaster.create({
        title: "Не удалось создать статус",
        description: message,
        type: "error",
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await statusesApi.delete(id);
      toaster.create({ title: "Статус удалён", type: "success" });
      await reload();
      await fetchItems();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Ошибка удаления";
      toaster.create({
        title: "Не удалось удалить статус",
        description: message,
        type: "error",
      });
    }
  };

  return (
    <DictionaryAdminTable<BackendStatus>
      title="Статусы"
      items={items}
      loading={loading}
      error={error}
      onCreate={handleCreate}
      onDelete={handleDelete}
      extraColumns={[
        {
          header: "Терминальный",
          cell: (item) => (item.is_terminal ? "Да" : "Нет"),
        },
      ]}
      extraCreateFields={
        <HStack gap="2" alignItems="center" minWidth="160px">
          <input
            type="checkbox"
            checked={isTerminal}
            onChange={(e) => setIsTerminal(e.target.checked)}
            id="is_terminal_checkbox"
          />
          <label htmlFor="is_terminal_checkbox" style={{ fontSize: "14px" }}>
            Терминальный
          </label>
        </HStack>
      }
    />
  );
}
