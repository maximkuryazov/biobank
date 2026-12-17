"use client";

import { useRef, useEffect } from "react";
import { toast } from "sonner";
import {
  type AliquotEntry,
  EMPTY_BATCH,
  nextFreeCoordinate,
  type Stand,
  useDraft,
} from "@/contexts/DraftProvider";
import { useReferenceData } from "@/contexts/ReferenceDataContext";
import { loadStandOccupancy } from "@/hooks/useAliquotForm";
import type { BiobankStorage } from "@/lib/api/biobank_storages";
import { standsApi } from "@/lib/api/stands";

interface UseDraftHydrationProps {
  dictionariesLoaded: boolean;
  storages: BiobankStorage[];
}

export function useDraftHydration({
  dictionariesLoaded,
  storages,
}: UseDraftHydrationProps): void {
  const draft = useDraft();
  const referenceData = useReferenceData();
  const hydratingRef = useRef(false);

  useEffect(() => {
    const payload = draft.restoredPayload;
    if (!payload || hydratingRef.current) return;
    if (referenceData.isLoading || !dictionariesLoaded) return;
    hydratingRef.current = true;

    const validProject = new Set(referenceData.projects.map((p) => p.id));
    const validBio = new Set(referenceData.biomaterials.map((b) => b.id));
    const validLoc = new Set(referenceData.locations.map((l) => l.id));
    const validStorage = new Set(storages.map((s) => s.id));
    const biomaterialName = new Map(
      referenceData.biomaterials.map((b) => [b.id, b.name]),
    );
    const locationName = new Map(
      referenceData.locations.map((l) => [l.id, l.name]),
    );
    const storageName = new Map(storages.map((s) => [s.id, s.name]));

    const reconcileId = (id: string, valid: Set<string>) =>
      id && valid.has(id) ? id : "";

    (async () => {
      const reconcileAliquot = (a: (typeof payload.unplaced)[number]) => ({
        id: a.clientId,
        dbId: a.dbId,
        manufacturer_code: a.manufacturer_code,
        lvl: a.lvl ?? "",
        biomaterial_type_id: reconcileId(a.biomaterial_type_id, validBio),
        biomaterial_type_name: biomaterialName.get(a.biomaterial_type_id) ?? "",
        location_id: reconcileId(a.location_id, validLoc),
        location_name: locationName.get(a.location_id) ?? "",
        biobank_storage_id: reconcileId(a.biobank_storage_id, validStorage),
        biobank_storage_name: storageName.get(a.biobank_storage_id) ?? "",
        temperature: a.temperature,
        shelf: a.shelf,
        rack: a.rack,
        cell: a.cell,
        coordinate: a.coordinate,
        placed: a.placed,
        existing: a.existing ?? false,
        reserved: a.reserved,
        queued: a.queued ?? false,
        comment: a.comment ?? "",
        modified: a.modified ?? false,
        pendingDelete: a.pendingDelete ?? false,
        original: a.original,
      });

      const prefillByBarcode = new Map<string, AliquotEntry[]>();
      const purposeByBarcode = new Map<string, string>();
      await Promise.all(
        payload.stands.map(async (s) => {
          try {
            const registryStands = await standsApi.getAll({ barcode: s.barcode });
            const match = registryStands.find((rs) => rs.barcode === s.barcode);
            if (!match) return;
            const occupancy = await loadStandOccupancy(match.id);
            if (occupancy.aliquots.length > 0) {
              prefillByBarcode.set(s.barcode, occupancy.aliquots);
            }
            if (occupancy.purpose) {
              purposeByBarcode.set(s.barcode, occupancy.purpose);
            }
          } catch (err) {
            console.error("Hydration prefill failed:", err);
          }
        }),
      );

      const rebuiltStands: Stand[] = payload.stands.map((s) => {
        const prefilled = prefillByBarcode.get(s.barcode) ?? [];
        const persistedAliquots = s.aliquots.map(reconcileAliquot);
        const persistedExistingDbIds = new Set(
          persistedAliquots
            .filter((a) => a.existing && a.dbId)
            .map((a) => a.dbId),
        );
        const freshPrefilled = prefilled.filter(
          (a) => !persistedExistingDbIds.has(a.dbId),
        );
        const standBatch = s.batch ?? EMPTY_BATCH;
        return {
          id: s.clientId,
          barcode: s.barcode,
          standTypeId: s.standTypeId,
          rows: s.rows,
          columns: s.columns,
          batch: {
            biomaterial_type_id: reconcileId(
              standBatch.biomaterial_type_id,
              validBio,
            ),
            location_id: reconcileId(standBatch.location_id, validLoc),
            biobank_storage_id: reconcileId(
              standBatch.biobank_storage_id,
              validStorage,
            ),
            shelf: standBatch.shelf,
            rack: standBatch.rack,
            cell: standBatch.cell,
            temperature: standBatch.temperature,
          },
          purpose: s.purpose ?? "",
          originalPurpose: purposeByBarcode.get(s.barcode) ?? "",
          aliquots: [...freshPrefilled, ...persistedAliquots],
        };
      });

      const isAutoStand = (s: Stand) => s.barcode.startsWith("AUTO-");
      const validStands = rebuiltStands.filter((s) => !isAutoStand(s));
      const autoStands = rebuiltStands.filter(isAutoStand);
      const autoStandAliquots: AliquotEntry[] = autoStands.flatMap(
        (s) => s.aliquots,
      );

      const legacyUnplaced = (payload.unplaced ?? []).map(reconcileAliquot);
      const toRelocate: AliquotEntry[] = [
        ...legacyUnplaced,
        ...autoStandAliquots,
      ];

      const resolvedActiveStandId =
        payload.activeStandClientId &&
        validStands.some((s) => s.id === payload.activeStandClientId)
          ? payload.activeStandClientId
          : (validStands[0]?.id ?? "");

      let finalStands = validStands;
      if (toRelocate.length > 0) {
        const targetStandId = resolvedActiveStandId || null;

        let placedCount = 0;
        if (targetStandId) {
          finalStands = validStands.map((s) => {
            if (s.id !== targetStandId) return s;
            let current = s;
            for (const aliquot of toRelocate) {
              const coord = nextFreeCoordinate(current);
              if (coord === null) break;
              current = {
                ...current,
                aliquots: [
                  ...current.aliquots,
                  { ...aliquot, coordinate: coord, placed: true, queued: true },
                ],
              };
              placedCount++;
            }
            return current;
          });
        }

        const remaining = toRelocate.length - placedCount;
        if (remaining > 0) {
          toast.warning(`${remaining} аликвот не удалось разместить`);
        }
      }

      draft.dispatch({
        type: "HYDRATE",
        body: {
          project_id: reconcileId(payload.project_id ?? "", validProject),
          batch: {
            biomaterial_type_id: reconcileId(
              payload.batch.biomaterial_type_id,
              validBio,
            ),
            location_id: reconcileId(payload.batch.location_id, validLoc),
            biobank_storage_id: reconcileId(
              payload.batch.biobank_storage_id,
              validStorage,
            ),
            shelf: payload.batch.shelf,
            rack: payload.batch.rack,
            cell: payload.batch.cell,
            temperature: payload.batch.temperature,
          },
          stands: finalStands,
          activeStandId: resolvedActiveStandId,
        },
      });
      draft.consumeRestoredPayload();
    })();
  }, [draft, referenceData, dictionariesLoaded, storages]);
}
