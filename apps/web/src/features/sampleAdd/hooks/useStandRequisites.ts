"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { standsApi } from "@/lib/api/stands";

export interface StandRequisitesValue {
  rack: string;
  shelf: string;
  cell: string;
  location_id: string;
  biobank_storage_id: string;
}

export type SaveStandRequisitesResult = { ok: true } | { ok: false; error: string };

const EMPTY: StandRequisitesValue = {
  rack: "",
  shelf: "",
  cell: "",
  location_id: "",
  biobank_storage_id: "",
};

const STAND_NOT_REGISTERED_ERROR =
  "Штатив ещё не зарегистрирован — сохраните хотя бы одну аликвоту, прежде чем вводить реквизиты";

export function useStandRequisites(barcode: string | null) {
  const [value, setValue] = useState<StandRequisitesValue>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const loadedForBarcode = useRef<string | null>(null);

  useEffect(() => {
    if (!barcode) {
      setValue(EMPTY);
      loadedForBarcode.current = null;
      return;
    }
    if (loadedForBarcode.current === barcode) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const stands = await standsApi.getAll({ barcode });
        const match = stands.find((s) => s.barcode === barcode);
        if (!match) {
          if (!cancelled) setValue(EMPTY);
          return;
        }
        const requisites = await standsApi.getRequisites(match.id);
        if (cancelled) return;
        setValue({
          rack: requisites.rack ?? "",
          shelf: requisites.shelf ?? "",
          cell: requisites.cell ?? "",
          location_id: requisites.location_id ?? "",
          biobank_storage_id: requisites.biobank_storage_id ?? "",
        });
        loadedForBarcode.current = barcode;
      } catch (err) {
        console.error("Failed to load stand requisites:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [barcode]);

  const save = useCallback(
    async (next: StandRequisitesValue): Promise<SaveStandRequisitesResult> => {
      if (!barcode) return { ok: false, error: STAND_NOT_REGISTERED_ERROR };
      setSaving(true);
      try {
        const stands = await standsApi.getAll({ barcode });
        const match = stands.find((s) => s.barcode === barcode);
        if (!match) {
          return { ok: false, error: STAND_NOT_REGISTERED_ERROR };
        }
        await standsApi.updateRequisites(match.id, {
          rack: next.rack.trim() || null,
          shelf: next.shelf.trim() || null,
          cell: next.cell.trim() || null,
          location_id: next.location_id || null,
          biobank_storage_id: next.biobank_storage_id || null,
        });
        setValue(next);
        loadedForBarcode.current = barcode;
        return { ok: true };
      } catch (err) {
        const error =
          err instanceof Error ? err.message : "Не удалось сохранить реквизиты";
        return { ok: false, error };
      } finally {
        setSaving(false);
      }
    },
    [barcode],
  );

  return { value, loading, saving, save };
}
