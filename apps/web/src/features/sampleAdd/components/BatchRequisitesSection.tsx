"use client";

import { Field, HStack, Input, VStack } from "@chakra-ui/react";
import type { BiobankStorage } from "@/lib/api/biobank_storages";
import type { BackendLocation } from "@/lib/api/locations";
import type { StandRequisitesValue } from "../hooks/useStandRequisites";
import { LINEAR } from "../lib/tokens";
import { LocationSelect } from "./LocationSelect";
import { StorageSelect } from "./StorageSelect";

interface BatchRequisitesSectionProps {
  value: StandRequisitesValue;
  suggestions: { racks: string[]; shelves: string[]; cells: string[] };
  locations: BackendLocation[];
  storages: BiobankStorage[];
  onChange: (next: StandRequisitesValue) => void;
  disabled?: boolean;
}

export function BatchRequisitesSection({
  value,
  suggestions,
  locations,
  storages,
  onChange,
  disabled,
}: BatchRequisitesSectionProps) {
  return (
    <VStack align="stretch" gap="3">
      <LocationSelect
        locations={locations}
        selected={value.location_id}
        onChange={(id) => onChange({ ...value, location_id: id })}
        disabled={disabled}
      />
      <StorageSelect
        storages={storages}
        selected={value.biobank_storage_id}
        onChange={(id) => onChange({ ...value, biobank_storage_id: id })}
        disabled={disabled}
      />
      <HStack gap="2" wrap="wrap">
        <Field.Root width="110px">
          <Field.Label fontSize="12px" color={LINEAR.textMuted}>
            Рэк
          </Field.Label>
          <Input
            size="sm"
            list="stand-requisites-racks"
            value={value.rack}
            onChange={(e) => onChange({ ...value, rack: e.target.value })}
            disabled={disabled}
          />
          <datalist id="stand-requisites-racks">
            {suggestions.racks.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </Field.Root>
        <Field.Root width="110px">
          <Field.Label fontSize="12px" color={LINEAR.textMuted}>
            Полка
          </Field.Label>
          <Input
            size="sm"
            list="stand-requisites-shelves"
            value={value.shelf}
            onChange={(e) => onChange({ ...value, shelf: e.target.value })}
            disabled={disabled}
          />
          <datalist id="stand-requisites-shelves">
            {suggestions.shelves.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </Field.Root>
        <Field.Root width="110px">
          <Field.Label fontSize="12px" color={LINEAR.textMuted}>
            Ячейка
          </Field.Label>
          <Input
            size="sm"
            list="stand-requisites-cells"
            value={value.cell}
            onChange={(e) => onChange({ ...value, cell: e.target.value })}
            disabled={disabled}
          />
          <datalist id="stand-requisites-cells">
            {suggestions.cells.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field.Root>
      </HStack>
    </VStack>
  );
}
