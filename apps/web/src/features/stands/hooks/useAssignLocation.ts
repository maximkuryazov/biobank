import { useState } from "react";
import { toaster } from "@/components/ui/toaster";
import { standsApi } from "@/lib/api/stands";

export function useAssignLocation(onAssigned: () => void) {
  const [saving, setSaving] = useState(false);

  const assignLocation = async (
    standId: string,
    locationId: string | null,
  ): Promise<boolean> => {
    setSaving(true);
    try {
      await standsApi.update(standId, { location_id: locationId });
      onAssigned();
      toaster.create({ title: "Локация назначена", type: "success" });
      return true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Не удалось назначить локацию";
      toaster.create({
        title: "Ошибка назначения локации",
        description: message,
        type: "error",
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  return { assignLocation, saving };
}
