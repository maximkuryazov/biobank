"use client";

import { Box, HStack, Input, Text } from "@chakra-ui/react";
import { Button } from "@/components/ui/button";
import type { BackendStand } from "@/lib/api/stands";
import { LINEAR } from "../lib/tokens";

interface StandPickerRowProps {
  value: string;
  onChange: (v: string) => void;
  availableStandsForAdd: BackendStand[];
  isAdding: boolean;
  onAdd: () => void;
  compact?: boolean;
}

export function StandPickerRow({ value, onChange, availableStandsForAdd, isAdding, onAdd, compact }: StandPickerRowProps) {
  const trimmed = value.trim();
  const exact = trimmed
    ? availableStandsForAdd.find((s) => s.barcode.toLowerCase() === trimmed.toLowerCase())
    : null;
  const suggestions =
    trimmed && !exact
      ? availableStandsForAdd.filter((s) => s.barcode.toLowerCase().includes(trimmed.toLowerCase())).slice(0, 5)
      : [];

  return (
    <Box
      backgroundColor={LINEAR.surfaceMuted}
      borderWidth="1px"
      borderColor={LINEAR.hairlineStrong}
      borderRadius="8px"
      padding={compact ? "1.5" : "2"}
      display="flex"
      flexDirection="column"
      gap={compact ? "1" : "1.5"}
    >
      {!compact && (
        <Text fontSize="11px" fontWeight="600" color={LINEAR.textMuted}>
          Штатив ({availableStandsForAdd.length} доступно)
        </Text>
      )}
      <Box position="relative">
        <HStack gap="2">
          <Input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onAdd();
            }}
            placeholder={compact ? `Ещё штатив (${availableStandsForAdd.length} доступно)` : "Сканируй или введи штрихкод штатива"}
            size={compact ? "sm" : "md"}
            fontFamily={LINEAR.mono}
            fontSize="13px"
            flex="1"
            borderColor={exact ? LINEAR.filledBorder : undefined}
          />
          <Button
            size={compact ? "sm" : "md"}
            backgroundColor={trimmed ? LINEAR.accent : LINEAR.surfaceMuted}
            color={trimmed ? "white" : LINEAR.textFaint}
            _hover={{ backgroundColor: trimmed ? LINEAR.accentHover : LINEAR.surfaceMuted }}
            onClick={onAdd}
            loading={isAdding}
            disabled={isAdding || !trimmed}
          >
            Добавить
          </Button>
        </HStack>
        {suggestions.length > 0 && (
          <Box
            position="absolute"
            top="100%"
            left="0"
            right="0"
            marginTop="1"
            borderWidth="1px"
            borderColor={LINEAR.hairline}
            borderRadius="6px"
            backgroundColor={LINEAR.surface}
            boxShadow="0 8px 20px -8px rgba(15,23,42,0.25)"
            zIndex={10}
            overflow="hidden"
          >
            {suggestions.map((s) => (
              <Box
                key={s.id}
                padding="2"
                cursor="pointer"
                fontFamily={LINEAR.mono}
                fontSize="12px"
                color={LINEAR.text}
                _hover={{ backgroundColor: LINEAR.accentSoft }}
                onClick={() => onChange(s.barcode)}
              >
                {s.barcode}
              </Box>
            ))}
          </Box>
        )}
      </Box>
      {trimmed && !exact && suggestions.length === 0 && (
        <Text fontSize="11px" color={LINEAR.textFaint}>
          Штатив не в реестре — после «Добавить» появится диалог выбора типа
        </Text>
      )}
    </Box>
  );
}
