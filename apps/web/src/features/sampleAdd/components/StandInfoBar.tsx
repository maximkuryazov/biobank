"use client";

import type { ReactNode } from "react";
import { Box, HStack, Input, Text } from "@chakra-ui/react";
import { Trash2 } from "lucide-react";
import { LINEAR } from "../lib/tokens";
import { useState } from 'react';

interface StandCounts {
  filledCount: number;
  freeCount: number;
}

interface StandInfoBarProps {
  barcode: string;
  rows: number;
  cols: number;
  counts: StandCounts;
  purpose: string;
  onPurposeChange: (value: string) => void;
  onRemove?: () => void;
  extra?: ReactNode;
  middleSlot?: ReactNode;
}

export function StandInfoBar({
  barcode,
  rows,
  cols,
  counts,
  purpose,
  onPurposeChange,
  onRemove,
  extra,
  middleSlot,
}: StandInfoBarProps) {
  const [isInvalid, setIsInvalid] = useState(false);
  return (
    <HStack
      gap="2.5"
      wrap="wrap"
      rowGap="1"
      backgroundColor={LINEAR.surfaceMuted}
      borderWidth="1px"
      borderColor={LINEAR.hairline}
      borderRadius="8px"
      paddingX="2.5"
      paddingY="0.5"
      flexShrink={0}
    >
      <Text fontSize="11px" lineHeight="1.2" fontWeight="600" color={LINEAR.textMuted}>
        Штатив
      </Text>
      <Text fontFamily={LINEAR.mono} fontSize="14px" lineHeight="1.2" fontWeight="700" color={LINEAR.accent}>
        {barcode}
      </Text>
      <Text fontSize="12px" lineHeight="1.2" color={LINEAR.textFaint}>
        {rows}×{cols}
      </Text>
      <Text fontSize="11px" lineHeight="1.2" fontWeight="600" color={LINEAR.textMuted}>
        Назначение
      </Text>
      <Input
        value={purpose}
        onChange={(e) => {
          const val = e.target.value;
          const hasInvalidChars = /[^a-zA-Z0-9а-яА-ЯёЁ]/.test(val);
          const isTooLong = val.length > 100; 
            setIsInvalid(hasInvalidChars || isTooLong);
            onPurposeChange(val);
          }}
          placeholder="Назначение"
          size="xs"
          width="140px"
          fontSize="12px"
          backgroundColor={LINEAR.surface}
          borderColor={isInvalid ? "red.500" : LINEAR.hairline}
          _focus={{
            borderColor: isInvalid ? "red.500" : "blue.500"
        }}
      />

      {middleSlot}

      <HStack gap="2" marginLeft="auto" wrap="wrap">
        <HStack
          gap="1.5"
          paddingX="2"
          paddingY="0.5"
          borderRadius="999px"
          backgroundColor={LINEAR.filledSoft}
          borderWidth="1px"
          borderColor={LINEAR.filledBorder}
        >
          <Box width="6px" height="6px" borderRadius="50%" backgroundColor={LINEAR.success} flexShrink={0} />
          <Text fontSize="11px" lineHeight="1.2" color={LINEAR.filledText} fontWeight="600" whiteSpace="nowrap">
            Заполнено
          </Text>
          <Text fontFamily={LINEAR.mono} fontSize="12px" lineHeight="1.2" fontWeight="700" color={LINEAR.filledText}>
            {counts.filledCount}
          </Text>
          <Text fontSize="11px" lineHeight="1.2" color={LINEAR.filledText} fontWeight="600" whiteSpace="nowrap">
            · Свободно
          </Text>
          <Text fontFamily={LINEAR.mono} fontSize="12px" lineHeight="1.2" fontWeight="700" color={LINEAR.filledText}>
            {counts.freeCount}
          </Text>
        </HStack>
        {extra}
        {onRemove && (
          <Box
            as="button"
            aria-label={`Удалить штатив ${barcode}`}
            title="Удалить штатив"
            onClick={onRemove}
            display="flex"
            alignItems="center"
            paddingX="1.5"
            paddingY="0.5"
            borderRadius="6px"
            borderWidth="1px"
            borderColor={LINEAR.hairline}
            backgroundColor={LINEAR.surface}
            color={LINEAR.textFaint}
            _hover={{ color: LINEAR.danger, borderColor: LINEAR.dangerBorder }}
            cursor="pointer"
          >
            <Trash2 size={13} />
          </Box>
        )}
      </HStack>
    </HStack>
  );
}
