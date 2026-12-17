import { Box, Button, HStack, Text, VStack } from "@chakra-ui/react";
import { X } from "lucide-react";
import React from "react";
import type { Stand } from "@/hooks/useAliquotForm";
import { isReservedAliquot } from "../lib/reservedCell";
import { LINEAR } from "../lib/tokens";
import { AliquotMatrix, type CellData } from "./AliquotMatrix";

interface StandCardProps {
  stand: Stand;
  active: boolean;
  queuedCoordinates: Set<string>;
  biomaterialNameById: Map<string, string>;
  onActivate: (standId: string) => void;
  onRemoveReserved?: (coordinate: string) => void;
  onRemove?: (standId: string) => void;
  onDropAliquot?: (from: string, to: string) => void;
}

export const StandCard = React.memo(function StandCard({
  stand,
  active,
  queuedCoordinates,
  biomaterialNameById,
  onActivate,
  onRemoveReserved,
  onRemove,
  onDropAliquot,
}: StandCardProps) {
  const cells = new Map<string, CellData>();
  let reservedCount = 0;
  let placedCount = 0;

  for (const a of stand.aliquots) {
    if (!a.placed || !a.coordinate) continue;
    const coord = a.coordinate.toUpperCase();
    if (a.queued) {
      cells.set(coord, {
        coordinate: coord,
        state: "queued",
        aliquotNumber: a.manufacturer_code || null,
        lvl: a.lvl || null,
        biomaterialName: biomaterialNameById.get(a.biomaterial_type_id) ?? null,
      });
    } else if (isReservedAliquot(a.manufacturer_code)) {
      cells.set(coord, {
        coordinate: coord,
        state: "reserved",
        title: `${coord} · зарезервировано`,
      });
      reservedCount++;
    } else {
      cells.set(coord, {
        coordinate: coord,
        state: "filled",
        aliquotNumber: a.manufacturer_code || null,
        lvl: a.lvl || null,
        biomaterialName: biomaterialNameById.get(a.biomaterial_type_id) ?? null,
      });
      placedCount++;
    }
  }
  for (const coord of queuedCoordinates) {
    if (!cells.has(coord)) {
      cells.set(coord, {
        coordinate: coord,
        state: "queued",
      });
    }
  }

  const capacity = stand.rows * stand.columns;

  return (
    <Box
      borderWidth="1px"
      borderColor={active ? LINEAR.accent : LINEAR.hairline}
      boxShadow={active ? `0 0 0 1px ${LINEAR.accent}` : undefined}
      backgroundColor={active ? "#fcfcff" : LINEAR.surface}
      borderRadius="6px"
      padding="3"
      cursor={active ? "default" : "pointer"}
      transition="border-color 120ms ease"
      onClick={() => !active && onActivate(stand.id)}
      _hover={!active ? { borderColor: LINEAR.hairlineStrong } : undefined}
    >
      <VStack align="stretch" gap="2">
        <HStack justify="space-between" align="start" gap="2">
          <VStack align="start" gap="0">
            <Text fontFamily={LINEAR.mono} fontSize="12px" fontWeight="600">
              {stand.barcode}
            </Text>
            {active ? (
              <Text fontSize="11px" color={LINEAR.accent} fontWeight="600">
                ● активный
              </Text>
            ) : (
              <Text fontSize="11px" color={LINEAR.textMuted}>
                кликни чтобы активировать
              </Text>
            )}
          </VStack>
          <HStack gap="1" align="center">
            <Text
              fontFamily={LINEAR.mono}
              fontSize="10px"
              color={LINEAR.textMuted}
              backgroundColor={LINEAR.bg}
              paddingX="2"
              paddingY="0.5"
              borderRadius="3px"
            >
              {stand.rows} × {stand.columns} · {capacity}
            </Text>
            {onRemove && (
              <Button
                variant="ghost"
                size="xs"
                colorPalette="red"
                height="24px"
                width="24px"
                minWidth="24px"
                padding="0"
                aria-label="Удалить штатив"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(stand.id);
                }}
              >
                <X size={13} />
              </Button>
            )}
          </HStack>
        </HStack>
        <AliquotMatrix
          rows={stand.rows}
          columns={stand.columns}
          cells={cells}
          onCellClick={
            active && onRemoveReserved
              ? (coord) => onRemoveReserved(coord)
              : undefined
          }
          onDropAliquot={active ? onDropAliquot : undefined}
        />
        <Text fontSize="11px" color={LINEAR.textMuted}>
          {placedCount} / {capacity} размещено
          {reservedCount > 0 && ` · ${reservedCount} зарезервировано`}
        </Text>
      </VStack>
    </Box>
  );
});
