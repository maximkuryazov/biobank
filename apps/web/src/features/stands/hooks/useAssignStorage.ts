import { useState } from "react";
import { toaster } from "@/components/ui/toaster";
import { standsApi } from "@/lib/api/stands";

export function useAssignStorage(onAssigned: () => void) {
  const [saving, setSaving] = useState(false);

  const assignStorage = async (
    standId: string,
    biobankStorageId: string | null,
  ): Promise<boolean> => {
    setSaving(true);
    try {
      await standsApi.update(standId, { biobank_storage_id: biobankStorageId });
      onAssigned();
      toaster.create({ title: "Хранилище назначено", type: "success" });
      return true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Не удалось назначить хранилище";
      toaster.create({
        title: "Ошибка назначения хранилища",
        description: message,
        type: "error",
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  return { assignStorage, saving };
}
