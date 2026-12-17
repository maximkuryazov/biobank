"use client";

import { Box, HStack, NativeSelect, Text } from "@chakra-ui/react";
import type { BackendLocation } from "@/lib/api/locations";
import { LINEAR } from "../lib/tokens";

interface LocationSelectProps {
  locations: BackendLocation[];
  selected: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}

export function LocationSelect({ locations, selected, onChange, disabled }: LocationSelectProps) {
  if (locations.length === 0) return null;

  return (
    <HStack gap="2" align="center">
      <Text
        fontSize="11px"
        textTransform="uppercase"
        letterSpacing="0.06em"
        fontWeight="600"
        color={LINEAR.textMuted}
        minWidth="55px"
      >
        Локация
      </Text>
      <Box flex="1">
        <NativeSelect.Root size="sm" disabled={disabled}>
          <NativeSelect.Field value={selected} onChange={(e) => onChange(e.target.value)}>
            <option value="">— не выбрана —</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </NativeSelect.Field>
        </NativeSelect.Root>
      </Box>
    </HStack>
  );
}
