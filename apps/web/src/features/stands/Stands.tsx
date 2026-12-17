"use client";

import { Box, Spinner, Text, VStack } from "@chakra-ui/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  type LocationFilter,
  type OccupancyPreset,
  StandsFilters,
} from "./components/StandsFilters";
import { StandContentDialog } from "./components/StandContentDialog";
import { StandsTable } from "./components/StandsTable";
import { useReferenceData } from "@/contexts/ReferenceDataContext";
import {
  type StandSearchMatch,
  type StandWithOccupancy,
  standsApi,
} from "@/lib/api/stands";

const MATCH_TYPE_LABELS: Record<StandSearchMatch["match_type"], string> = {
  lvl: "ЛВЛ",
  aliquot_number: "ЦСП",
  patient_number: "Пациент",
};

function inOccupancyBucket(pct: number, preset: OccupancyPreset): boolean {
  switch (preset) {
    case "empty":
      return pct === 0;
    case "lt50":
      return pct > 0 && pct < 50;
    case "mid":
      return pct >= 50 && pct <= 90;
    case "full":
      return pct > 90;
    default:
      return true;
  }
}

interface StandsProps {
  onEditStand: (barcode: string) => void;
}

export function Stands({ onEditStand }: StandsProps) {
  const { locations } = useReferenceData();
  const [stands, setStands] = useState<StandWithOccupancy[]>([]);
  const [contentMatches, setContentMatches] = useState<StandSearchMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [occupancyPreset, setOccupancyPreset] = useState<OccupancyPreset>("all");
  const [locationFilter, setLocationFilter] = useState<LocationFilter>("all");

  const [selectedStand, setSelectedStand] = useState<{
    id: string;
    barcode: string;
    location_id: string | null;
    biobank_storage_id: string | null;
    rack: string | null;
    shelf: string | null;
    cell: string | null;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchStands = useCallback(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    const trimmed = debouncedSearchQuery.trim();
    const filters = {
      ...(trimmed ? { barcode: trimmed } : {}),
      ...(locationFilter === "unassigned"
        ? { unassigned: true }
        : locationFilter !== "all"
          ? { location_id: locationFilter }
          : {}),
    };

    Promise.all([
      standsApi.getAll(Object.keys(filters).length ? filters : undefined),
      trimmed ? standsApi.search(trimmed) : Promise.resolve([]),
    ])
      .then(([standsResult, matches]) => {
        if (!isMounted) return;
        setStands(standsResult);
        setContentMatches(matches);
      })
      .catch((err) => {
        if (isMounted) {
          setError(
            err instanceof Error ? err.message : "Ошибка при загрузке штативов",
          );
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [debouncedSearchQuery, locationFilter]);

  useEffect(() => fetchStands(), [fetchStands]);

  const matchLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const match of contentMatches) {
      if (map.has(match.stand.id)) continue;
      const value =
        match.sample.lvl ?? match.sample.aliquot_number ?? match.sample.patient_number;
      map.set(
        match.stand.id,
        `${MATCH_TYPE_LABELS[match.match_type]}: ${value ?? ""}`,
      );
    }
    return map;
  }, [contentMatches]);

  const combinedStands = useMemo(() => {
    const baseIds = new Set(stands.map((s) => s.id));
    const matchedOnly = new Map<string, StandWithOccupancy>();
    for (const match of contentMatches) {
      if (!baseIds.has(match.stand.id)) {
        matchedOnly.set(match.stand.id, match.stand);
      }
    }
    return [...stands, ...matchedOnly.values()];
  }, [stands, contentMatches]);

  const displayStands = useMemo(() => {
    return combinedStands.filter((s) =>
      inOccupancyBucket(s.occupancy_pct, occupancyPreset),
    );
  }, [combinedStands, occupancyPreset]);

  const emptyMessage = debouncedSearchQuery.trim()
    ? "Ничего не найдено — ни по штрихкоду, ни по содержимому"
    : occupancyPreset !== "all"
      ? "Нет штативов в выбранном диапазоне заполненности"
      : "Штативов пока нет";

  if (loading && stands.length === 0 && !error) {
    return (
      <VStack gap="4" width="full" align="center" py="20">
        <Spinner size="xl" />
        <Text>Загрузка штативов...</Text>
      </VStack>
    );
  }

  return (
    <VStack
      gap="2"
      width="full"
      maxWidth="100%"
      minWidth="0"
      overflow="hidden"
      align="start"
    >
      <StandsFilters
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        occupancyPreset={occupancyPreset}
        onOccupancyPresetChange={setOccupancyPreset}
        locations={locations}
        locationFilter={locationFilter}
        onLocationFilterChange={setLocationFilter}
      />

      {error && (
        <Box
          width="full"
          p="4"
          bg="red.50"
          color="red.600"
          borderRadius="md"
          borderLeft="4px solid red"
        >
          <Text fontWeight="bold">Ошибка:</Text>
          <Text>{error}</Text>
        </Box>
      )}

      <StandsTable
        stands={displayStands}
        total={combinedStands.length}
        matchLabels={matchLabels}
        emptyMessage={emptyMessage}
        onOpenContent={(stand) =>
          setSelectedStand({
            id: stand.id,
            barcode: stand.barcode,
            location_id: stand.location_id,
            biobank_storage_id: stand.biobank_storage_id,
            rack: stand.rack,
            shelf: stand.shelf,
            cell: stand.cell,
          })
        }
        onLocationChanged={fetchStands}
        onStorageChanged={fetchStands}
      />

      <StandContentDialog
        standId={selectedStand?.id ?? null}
        standBarcode={selectedStand?.barcode ?? ""}
        standLocationId={selectedStand?.location_id ?? null}
        standBiobankStorageId={selectedStand?.biobank_storage_id ?? null}
        standRack={selectedStand?.rack ?? null}
        standShelf={selectedStand?.shelf ?? null}
        standCell={selectedStand?.cell ?? null}
        onClose={() => setSelectedStand(null)}
        onEditStand={onEditStand}
        onLocationAssigned={fetchStands}
        onStorageAssigned={fetchStands}
      />
    </VStack>
  );
}
