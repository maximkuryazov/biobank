"use client";

import { Box, HStack, NativeSelect, Text } from "@chakra-ui/react";
import type { BiobankStorage } from "@/lib/api/biobank_storages";
import { LINEAR } from "../lib/tokens";

interface StorageSelectProps {
  storages: BiobankStorage[];
  selected: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}

export function StorageSelect({ storages, selected, onChange, disabled }: StorageSelectProps) {
  if (storages.length === 0) return null;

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
        Хранилище
      </Text>
      <Box flex="1">
        <NativeSelect.Root size="sm" disabled={disabled}>
          <NativeSelect.Field value={selected} onChange={(e) => onChange(e.target.value)}>
            <option value="">— не выбрано —</option>
            {storages.map((storage) => (
              <option key={storage.id} value={storage.id}>
                {storage.name}
              </option>
            ))}
          </NativeSelect.Field>
        </NativeSelect.Root>
      </Box>
    </HStack>
  );
}
