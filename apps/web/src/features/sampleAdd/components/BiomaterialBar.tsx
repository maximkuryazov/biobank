"use client";

import { Box, HStack, NativeSelect, Text } from "@chakra-ui/react";
import type { BackendBiomaterial } from "@/lib/api/biomaterials";
import { LINEAR } from "../lib/tokens";

interface BiomaterialBarProps {
  types: BackendBiomaterial[];
  selected: string;
  onChange: (id: string) => void;
}

export function BiomaterialBar({ types, selected, onChange }: BiomaterialBarProps) {
  if (types.length === 0) return null;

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
        Биоматериал
      </Text>
      <Box flex="1">
        <NativeSelect.Root size="sm">
          <NativeSelect.Field value={selected} onChange={(e) => onChange(e.target.value)}>
            <option value="">— выберите —</option>
            {types.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </NativeSelect.Field>
        </NativeSelect.Root>
      </Box>
    </HStack>
  );
}
