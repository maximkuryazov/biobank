"use client";

import { Box, Dialog, Grid, HStack, Text, VStack } from "@chakra-ui/react";
import { MessageSquare, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cardStatus, type CardStatus, type CellView } from "../lib/seriesCells";
import { numberRowCoords } from "../lib/seriesRow";
import { LINEAR } from "../lib/tokens";

interface SeriesCardRowProps {
  coords: string[];
  cells: Map<string, CellView>;
  selectedCoord: string | null;
  columns: number;
  duplicateLvlCoords: Set<string>;
  existingOccupiedCoords: Set<string>;
  onSelect: (coord: string) => void;
  onRemove: (coord: string) => void;
  onRemoveAll: () => void;
}

const STATUS_DOT_COLOR: Record<CardStatus, string> = {
  existing: LINEAR.success,
  ready: LINEAR.warning,
  error: LINEAR.danger,
};

const STATUS_DOT_TITLE: Record<CardStatus, string> = {
  existing: "Уже в базе",
  ready: "Внесена, готова к сохранению",
  error: "Ошибка — сохранение невозможно (дубль ЛВЛ, занятая ячейка или нет биоматериала)",
};

function halfAppearance(
  hasCode: boolean,
  isDuplicateLvl: boolean,
  filledBg: string,
  filledBorder: string,
): { bg: string; border: string } {
  if (isDuplicateLvl) return { bg: LINEAR.dangerSoft, border: LINEAR.danger };
  if (hasCode) return { bg: filledBg, border: filledBorder };
  return { bg: LINEAR.surfaceMuted, border: LINEAR.hairline };
}

function SeriesCard({
  coord,
  number,
  cell,
  isSelected,
  isDuplicateLvl,
  isCoordinateOccupiedByExisting,
  onClick,
  onRemove,
}: {
  coord: string;
  number: number;
  cell: CellView | null;
  isSelected: boolean;
  isDuplicateLvl: boolean;
  isCoordinateOccupiedByExisting: boolean;
  onClick: () => void;
  onRemove: () => void;
}) {
  const isExisting = !!cell?.existing;
  const isPendingDelete = !!cell?.pendingDelete;
  const status = cardStatus(cell, isDuplicateLvl, isCoordinateOccupiedByExisting);
  const lvlHalf = halfAppearance(!!cell?.lvl, isDuplicateLvl, LINEAR.accentLvlSoft, LINEAR.accentLvlBorder);
  const cspHalf = halfAppearance(!!cell?.csp, isDuplicateLvl, LINEAR.accentCspSoft, LINEAR.accentCspBorder);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isSelected) {
      ref.current?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    }
  }, [isSelected]);

  return (
    <Box
      ref={ref}
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      width="full"
      minWidth="0"
      backgroundColor={LINEAR.surface}
      borderWidth={isSelected ? "1.5px" : isPendingDelete ? "1.5px" : "1px"}
      borderColor={isSelected ? LINEAR.accent : isPendingDelete ? LINEAR.danger : LINEAR.hairline}
      borderStyle={isPendingDelete ? "dashed" : "solid"}
      boxShadow={isSelected ? `0 0 0 1px ${LINEAR.accent}` : "0 1px 2px rgba(15,23,42,0.06)"}
      borderRadius="6px"
      overflow="hidden"
      cursor="pointer"
      opacity={isPendingDelete ? 0.5 : isExisting ? 0.85 : 1}
      transition="border-color 120ms ease"
    >
      <HStack justify="space-between" gap="1" paddingX="1.5" paddingTop="1.5">
        <Text fontFamily={LINEAR.mono} fontSize="10px" fontWeight="700" color={LINEAR.text}>
          #{number} · {coord}
          {isPendingDelete ? " · будет удалено" : ""}
        </Text>
        <HStack gap="1.5">
          <Box
            width="7px"
            height="7px"
            borderRadius="50%"
            background={STATUS_DOT_COLOR[status]}
            title={STATUS_DOT_TITLE[status]}
          />
          <Box
            as="button"
            aria-label={isExisting ? "Пометить сохранённую аликвоту на удаление" : "Удалить аликвоту"}
            title={
              isPendingDelete
                ? "Уже помечена на удаление"
                : isExisting
                  ? "Пометить на удаление — удалится при сохранении"
                  : "Удалить"
            }
            onClick={(e) => {
              e.stopPropagation();
              if (isPendingDelete) return;
              onRemove();
            }}
            color={LINEAR.textFaint}
            _hover={isPendingDelete ? undefined : { color: LINEAR.danger }}
            cursor={isPendingDelete ? "not-allowed" : "pointer"}
            opacity={isPendingDelete ? 0.4 : 1}
          >
            <X size={11} />
          </Box>
        </HStack>
      </HStack>

      <VStack align="stretch" gap="1px" marginTop="1.5">
        <VStack
          align="stretch"
          gap="0"
          paddingX="1.5"
          paddingY="1"
          backgroundColor={lvlHalf.bg}
          borderTopWidth="1px"
          borderTopColor={lvlHalf.border}
        >
          <Text fontSize="9px" fontWeight="600" color={LINEAR.accentLvl}>
            ЛВЛ
          </Text>
          <Text
            fontFamily={LINEAR.mono}
            fontSize="11px"
            fontWeight="700"
            color={cell?.lvl ? LINEAR.text : LINEAR.textFaint}
            wordBreak="break-all"
          >
            {cell?.lvl ?? "—"}
          </Text>
        </VStack>
        <VStack
          align="stretch"
          gap="0"
          paddingX="1.5"
          paddingY="1"
          backgroundColor={cspHalf.bg}
          borderTopWidth="1px"
          borderTopColor={cspHalf.border}
        >
          <Text fontSize="9px" fontWeight="600" color={LINEAR.accentCsp}>
            ЦСП
          </Text>
          <Text
            fontFamily={LINEAR.mono}
            fontSize="11px"
            fontWeight="700"
            color={cell?.csp ? LINEAR.text : LINEAR.textFaint}
            wordBreak="break-all"
          >
            {cell?.csp ?? "—"}
          </Text>
        </VStack>
      </VStack>

      {cell?.comment && (
        <Box paddingX="1.5" paddingBottom="1.5" marginTop="1" title={cell.comment}>
          <MessageSquare size={11} color={LINEAR.textFaint} />
        </Box>
      )}
    </Box>
  );
}

function RemoveAllButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <Box
      as="button"
      aria-label="Удалить все аликвоты ряда"
      title={disabled ? "Нет аликвот, добавленных в этой сессии" : "Удалить все аликвоты ряда"}
      onClick={disabled ? undefined : onClick}
      flexShrink={0}
      display="flex"
      alignItems="center"
      justifyContent="center"
      width="32px"
      height="32px"
      borderRadius="6px"
      borderWidth="1px"
      borderColor={LINEAR.dangerBorder}
      backgroundColor={LINEAR.dangerSoft}
      color={LINEAR.danger}
      cursor={disabled ? "not-allowed" : "pointer"}
      opacity={disabled ? 0.4 : 1}
      _hover={disabled ? undefined : { backgroundColor: LINEAR.danger, color: "white" }}
      transition="background-color 120ms ease, color 120ms ease"
    >
      <X size={18} />
    </Box>
  );
}

function RemoveAllDialog({
  open,
  count,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  count: number;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(details) => {
        if (!details.open) onCancel();
      }}
      placement="center"
      size="md"
    >
      <Dialog.Backdrop />
      <Dialog.Positioner>
        <Dialog.Content maxW="440px" width="95vw">
          <Dialog.Header>
            <Dialog.Title>Удалить все аликвоты?</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>
            <Text fontSize="13px" color={LINEAR.text}>
              Будут удалены все {count} аликвот этого ряда: новые — сразу, уже сохранённые в базе — при
              нажатии «Сохранить» (пометку можно снять до сохранения).
            </Text>
          </Dialog.Body>
          <Dialog.Footer>
            <HStack gap="3">
              <Button variant="outline" onClick={onCancel}>
                Отмена
              </Button>
              <Button backgroundColor={LINEAR.danger} color="white" _hover={{ backgroundColor: LINEAR.danger }} onClick={onConfirm}>
                Удалить всё
              </Button>
            </HStack>
          </Dialog.Footer>
          <Dialog.CloseTrigger />
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  );
}

export function SeriesCardRow({
  coords,
  cells,
  selectedCoord,
  columns,
  duplicateLvlCoords,
  existingOccupiedCoords,
  onSelect,
  onRemove,
  onRemoveAll,
}: SeriesCardRowProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (coords.length === 0) return null;

  const visible = numberRowCoords(coords);
  const removableCount = visible.filter(({ coord }) => !cells.get(coord)?.pendingDelete).length;

  return (
    <>
      <HStack gap="2" align="flex-start" flexShrink={0} paddingBottom="1">
        <RemoveAllButton onClick={() => setConfirmOpen(true)} disabled={removableCount === 0} />
        <Grid
          templateColumns={`repeat(${Math.max(columns, 1)}, minmax(0, 1fr))`}
          gap="2"
          flex="1"
          minWidth="0"
        >
          {visible.map(({ coord, number }) => (
            <SeriesCard
              key={coord}
              coord={coord}
              number={number}
              cell={cells.get(coord) ?? null}
              isSelected={coord === selectedCoord}
              isDuplicateLvl={duplicateLvlCoords.has(coord)}
              isCoordinateOccupiedByExisting={existingOccupiedCoords.has(coord)}
              onClick={() => onSelect(coord)}
              onRemove={() => onRemove(coord)}
            />
          ))}
        </Grid>
      </HStack>

      <RemoveAllDialog
        open={confirmOpen}
        count={removableCount}
        onConfirm={() => {
          onRemoveAll();
          setConfirmOpen(false);
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
