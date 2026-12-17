"use client";

import { Box, HStack, NativeSelect, Text, VStack } from "@chakra-ui/react";
import type { BackendBiomaterial } from "@/lib/api/biomaterials";
import type { Direction } from "../lib/gridPath";
import type { InputMode } from "../lib/inputMode";
import { LINEAR } from "../lib/tokens";
import { BiomaterialBar } from "./BiomaterialBar";

interface FillModeBarProps {
  direction: Direction;
  inputMode: InputMode;
  activeCoord: string | null;
  onDirectionChange: (v: Direction) => void;
  onInputModeChange: (v: InputMode) => void;
  biomaterials: BackendBiomaterial[];
  selectedBiomaterial: string;
  onBiomaterialChange: (id: string) => void;
}

function GroupSelect<T extends string>({
  value,
  options,
  disabled,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  disabled?: boolean;
  onChange: (v: T) => void;
}) {
  return (
    <NativeSelect.Root size="xs" disabled={disabled} width="full">
      <NativeSelect.Field
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        fontSize="12px"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </NativeSelect.Field>
    </NativeSelect.Root>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <VStack align="stretch" gap="0.5" flexShrink={0}>
      <Text fontSize="11px" lineHeight="1.2" fontWeight="600" color={LINEAR.textMuted} whiteSpace="nowrap">
        {label}
      </Text>
      <HStack gap="1.5" wrap="wrap">
        {children}
      </HStack>
    </VStack>
  );
}

export function FillModeBar({
  direction,
  inputMode,
  activeCoord,
  onDirectionChange,
  onInputModeChange,
  biomaterials,
  selectedBiomaterial,
  onBiomaterialChange,
}: FillModeBarProps) {
  return (
    <VStack
      align="stretch"
      gap="2.5"
      paddingX="2.5"
      paddingY="2"
      borderRadius="8px"
      backgroundColor={LINEAR.surfaceMuted}
      height="full"
    >
      <Group label="Направление">
        <GroupSelect
          value={direction}
          options={[
            { value: "row", label: "По строкам" },
            { value: "col", label: "По столбцам" },
          ]}
          onChange={onDirectionChange}
        />
      </Group>

      <Group label="Ввод кодов">
        <GroupSelect
          value={inputMode}
          options={[
            { value: "both", label: "ЛВЛ + ЦСП" },
            { value: "lvl_only", label: "Только ЛВЛ" },
            { value: "barcode_only", label: "Только ЦСП" },
          ]}
          onChange={onInputModeChange}
        />
      </Group>

      <Group label="Активная ячейка">
        <Text fontFamily={LINEAR.mono} fontSize="13px" lineHeight="1.2" fontWeight="700" color={LINEAR.accent}>
          {activeCoord ?? "кликните ячейку"}
        </Text>
      </Group>

      <Box
        borderTopWidth="1px"
        borderTopColor={LINEAR.hairlineStrong}
        marginTop="auto"
        paddingTop="2.5"
      >
        <Box
          borderWidth="1px"
          borderColor={LINEAR.hairlineStrong}
          borderRadius="6px"
          backgroundColor={LINEAR.surface}
          paddingX="2"
          paddingY="1.5"
        >
          <BiomaterialBar
            types={biomaterials}
            selected={selectedBiomaterial}
            onChange={onBiomaterialChange}
          />
        </Box>
      </Box>
    </VStack>
  );
}
