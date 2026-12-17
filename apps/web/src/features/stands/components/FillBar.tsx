import { Box, HStack, Text } from "@chakra-ui/react";

interface FillBarProps {
  occupied: number;
  capacity: number;
  occupancyPct: number;
}

function fillColor(pct: number): string {
  if (pct === 0) return "#94A3B8";
  if (pct < 50) return "#0F766E";
  if (pct <= 90) return "#D97706";
  return "#DC2626";
}

export function FillBar({ occupied, capacity, occupancyPct }: FillBarProps) {
  const color = fillColor(occupancyPct);

  return (
    <HStack gap="2" minWidth="160px">
      <Box
        flex="1"
        height="8px"
        borderRadius="full"
        backgroundColor="#E2E8F0"
        overflow="hidden"
      >
        <Box
          height="full"
          width={`${Math.min(occupancyPct, 100)}%`}
          backgroundColor={color}
          borderRadius="full"
          transition="width 0.2s ease"
        />
      </Box>
      <Text fontSize="xs" color="#475569" whiteSpace="nowrap" minWidth="80px">
        {occupied}/{capacity} ({occupancyPct}%)
      </Text>
    </HStack>
  );
}
