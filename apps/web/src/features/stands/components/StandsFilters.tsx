import {
  Badge,
  Box,
  Field,
  HStack,
  Input,
  NativeSelect,
  Text,
} from "@chakra-ui/react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export type OccupancyPreset = "all" | "empty" | "lt50" | "mid" | "full";
export type LocationFilter = "all" | "unassigned" | string;

interface RefOption {
  id: string;
  name: string;
}

const PRESETS: { value: OccupancyPreset; label: string }[] = [
  { value: "all", label: "Все" },
  { value: "empty", label: "Пустые" },
  { value: "lt50", label: "<50%" },
  { value: "mid", label: "50–90%" },
  { value: "full", label: "Полные" },
];

interface StandsFiltersProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  occupancyPreset: OccupancyPreset;
  onOccupancyPresetChange: (value: OccupancyPreset) => void;
  locations: RefOption[];
  locationFilter: LocationFilter;
  onLocationFilterChange: (value: LocationFilter) => void;
}

export function StandsFilters({
  searchQuery,
  onSearchChange,
  occupancyPreset,
  onOccupancyPresetChange,
  locations,
  locationFilter,
  onLocationFilterChange,
}: StandsFiltersProps) {
  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    occupancyPreset !== "all" ||
    locationFilter !== "all";

  const resetAll = () => {
    onSearchChange("");
    onOccupancyPresetChange("all");
    onLocationFilterChange("all");
  };

  const locationFilterLabel =
    locationFilter === "unassigned"
      ? "Неразмещённые"
      : locations.find((l) => l.id === locationFilter)?.name;

  return (
    <Box
      width="full"
      backgroundColor="#FFFFFF"
      borderColor="#D8E3EA"
      borderRadius="md"
      borderWidth="1px"
      boxShadow="0 6px 18px rgba(15, 23, 42, 0.04)"
      p="2.5"
    >
      <HStack gap="3" align="end" flexWrap="wrap">
        <Field.Root minWidth="260px" flex="1">
          <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
            Поиск по штативу или содержимому
          </Field.Label>
          <Box position="relative" width="full">
            <Input
              width="full"
              placeholder="Штрихкод штатива, ЛВЛ, ЦСП или № пациента"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              style={{ paddingLeft: "2.5rem" }}
              borderWidth="1px"
              borderColor="#D8E3EA"
              borderRadius="md"
              fontSize="sm"
              height="36px"
              _focus={{
                borderColor: "#0F766E",
                boxShadow: "0 0 0 1px #0F766E",
              }}
              _hover={{ borderColor: "#94A3B8" }}
            />
            <Search
              style={{
                position: "absolute",
                left: "0.75rem",
                top: "50%",
                transform: "translateY(-50%)",
                width: "1rem",
                height: "1rem",
                color: "#64748B",
                pointerEvents: "none",
              }}
            />
          </Box>
        </Field.Root>

        <Field.Root minWidth="200px">
          <Field.Label fontSize="xs" fontWeight="600" color="#334155" mb="1">
            Локация
          </Field.Label>
          <NativeSelect.Root width="full">
            <NativeSelect.Field
              width="full"
              value={locationFilter}
              onChange={(e) =>
                onLocationFilterChange(e.target.value as LocationFilter)
              }
              borderWidth="1px"
              borderColor="#D8E3EA"
              borderRadius="md"
              fontSize="sm"
              height="36px"
              paddingX="3"
              backgroundColor="white"
              _focus={{
                borderColor: "#0F766E",
                boxShadow: "0 0 0 1px #0F766E",
              }}
              _hover={{ borderColor: "#94A3B8" }}
            >
              <option value="all">Все локации</option>
              <option value="unassigned">Неразмещённые</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </NativeSelect.Field>
          </NativeSelect.Root>
        </Field.Root>

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" height="36px" onClick={resetAll}>
            <X size={14} />
            Сбросить
          </Button>
        )}
      </HStack>

      <HStack gap="2" mt="2.5" flexWrap="wrap">
        {PRESETS.map((preset) => (
          <Button
            key={preset.value}
            size="xs"
            variant={occupancyPreset === preset.value ? "solid" : "outline"}
            colorPalette={occupancyPreset === preset.value ? "teal" : "gray"}
            onClick={() => onOccupancyPresetChange(preset.value)}
          >
            {preset.label}
          </Button>
        ))}
      </HStack>

      {hasActiveFilters && (
        <HStack gap="2" mt="2" flexWrap="wrap">
          <Text fontSize="xs" color="#64748B">
            Активные фильтры:
          </Text>
          {searchQuery.trim() && (
            <Badge colorPalette="teal" variant="outline">
              Поиск: {searchQuery.trim()}
            </Badge>
          )}
          {locationFilter !== "all" && (
            <Badge colorPalette="teal" variant="outline">
              {locationFilterLabel}
            </Badge>
          )}
          {occupancyPreset !== "all" && (
            <Badge colorPalette="teal" variant="outline">
              {PRESETS.find((p) => p.value === occupancyPreset)?.label}
            </Badge>
          )}
        </HStack>
      )}
    </Box>
  );
}
