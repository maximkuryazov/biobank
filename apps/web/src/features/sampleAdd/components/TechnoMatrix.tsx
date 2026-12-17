"use client";

import { Box, Grid, Text } from "@chakra-ui/react";
import { Fragment } from "react";
import type { CellView } from "../lib/seriesCells";
import { FILLED_BOTH_BG, LINEAR, RESERVED_STRIPE_BG } from "../lib/tokens";

interface TechnoMatrixProps {
  rows: number;
  cols: number;
  standBarcode: string | null;
  cells: Map<string, CellView>;
  selectedCoord: string | null;
  isStartSelectable: boolean;
  duplicateLvlCoords: Set<string>;
  onStartCellSelect: (coord: string) => void;
  onCellSelect: (coord: string) => void;
}

const CELL_SIZE = "34px";
const CELL_MIN_WIDTH = "28px";
const HEADER_COL_WIDTH = "22px";
const HEADER_ROW_HEIGHT = "18px";

function cellAppearance(
  cell: CellView | undefined,
  isEmpty: boolean,
  isReserved: boolean,
  isDuplicateLvl: boolean,
): { bg: string; border: string; borderWidth: string; dashed: boolean } {
  if (isDuplicateLvl) return { bg: LINEAR.dangerSoft, border: LINEAR.danger, borderWidth: "2px", dashed: false };
  if (cell?.pendingDelete) return { bg: LINEAR.surfaceMuted, border: LINEAR.hairlineStrong, borderWidth: "1px", dashed: true };
  if (isReserved) return { bg: RESERVED_STRIPE_BG, border: LINEAR.hairline, borderWidth: "1px", dashed: false };
  if (isEmpty) return { bg: LINEAR.surface, border: LINEAR.hairline, borderWidth: "1px", dashed: false };
  const hasLvl = !!cell?.lvl;
  const hasCsp = !!cell?.csp;
  if (hasLvl && hasCsp) return { bg: FILLED_BOTH_BG, border: LINEAR.success, borderWidth: "1px", dashed: false };
  if (hasLvl) return { bg: LINEAR.accentLvlSoft, border: LINEAR.accentLvlBorder, borderWidth: "1px", dashed: false };
  if (hasCsp) return { bg: LINEAR.accentCspSoft, border: LINEAR.accentCspBorder, borderWidth: "1px", dashed: false };
  if (cell?.status === "queued") return { bg: LINEAR.surfaceMuted, border: LINEAR.hairline, borderWidth: "1px", dashed: false };
  return { bg: LINEAR.surface, border: LINEAR.hairline, borderWidth: "1px", dashed: false };
}

export function TechnoMatrix({
  rows,
  cols,
  standBarcode,
  cells,
  selectedCoord,
  isStartSelectable,
  duplicateLvlCoords,
  onStartCellSelect,
  onCellSelect,
}: TechnoMatrixProps) {
  const colHeaders = Array.from({ length: cols }, (_, c) => c + 1);
  const rowHeaders = Array.from({ length: rows }, (_, r) => String.fromCharCode(65 + r));

  return (
    <Box
      backgroundColor={LINEAR.surface}
      borderWidth="1px"
      borderColor={LINEAR.hairline}
      borderRadius="8px"
      padding="1.5"
      display="flex"
      flexDirection="column"
      gap="0.5"
      width="full"
      minWidth="0"
    >
      <Text fontSize="13px" fontWeight="700" lineHeight="1.2" color={LINEAR.text} flexShrink={0}>
        {standBarcode ? `Штатив ${standBarcode} · ${rows}×${cols}` : "Штатив не выбран"}
      </Text>

      <Box overflow="auto" width="full">
        <Grid
          templateColumns={`${HEADER_COL_WIDTH} repeat(${cols}, minmax(${CELL_MIN_WIDTH}, 1fr))`}
          templateRows={`${HEADER_ROW_HEIGHT} repeat(${rows}, ${CELL_SIZE})`}
          gap="1px"
          width="full"
          minWidth={`calc(${HEADER_COL_WIDTH} + ${cols} * ${CELL_MIN_WIDTH})`}
        >
          <Box />
          {colHeaders.map((n) => (
            <Text key={`col-${n}`} textAlign="center" fontSize="10px" color={LINEAR.textFaint}>
              {n}
            </Text>
          ))}

          {rowHeaders.map((letter) => (
            <Fragment key={letter}>
              <Text display="flex" alignItems="center" justifyContent="center" fontSize="10px" color={LINEAR.textFaint}>
                {letter}
              </Text>
              {colHeaders.map((n) => {
                const coord = `${letter}${n}`;
                const cell = cells.get(coord);
                const isReserved = cell?.status === "reserved";
                const isEmptyCell = !cell || cell.status === "empty";
                const isQueuedEmpty = cell?.status === "queued" && !cell.lvl && !cell.csp;
                const isDuplicateLvl = duplicateLvlCoords.has(coord);
                const isPendingDelete = !!cell?.pendingDelete;
                const appearance = cellAppearance(cell, isEmptyCell, isReserved, isDuplicateLvl);
                const isSelected = coord === selectedCoord;

                const isClickableForStart = isStartSelectable && isEmptyCell;
                const isClickableForEdit = !isEmptyCell && !isReserved;
                const isInteractive = isClickableForStart || isClickableForEdit;

                return (
                  <Box
                    key={coord}
                    as="button"
                    title={isPendingDelete ? "Будет удалено при сохранении — ячейка свободна для новой" : undefined}
                    aria-disabled={!isInteractive}
                    onClick={() => {
                      if (isClickableForEdit) {
                        onCellSelect(coord);
                        return;
                      }
                      if (isClickableForStart) onStartCellSelect(coord);
                    }}
                    position="relative"
                    background={appearance.bg}
                    borderWidth={isDuplicateLvl ? appearance.borderWidth : isSelected ? "2.5px" : appearance.borderWidth}
                    borderColor={isDuplicateLvl ? appearance.border : isSelected ? LINEAR.accent : appearance.border}
                    borderStyle={appearance.dashed ? "dashed" : "solid"}
                    boxShadow={isSelected ? `0 0 0 3px ${LINEAR.accentSoft}` : "none"}
                    borderRadius="4px"
                    cursor={isInteractive ? "pointer" : "default"}
                    padding="0"
                    opacity={isPendingDelete ? 0.5 : 1}
                    zIndex={isSelected ? 1 : 0}
                  >
                    {isQueuedEmpty && (
                      <Text position="absolute" inset="0" display="flex" alignItems="center" justifyContent="center" fontSize="10px" fontWeight="700" color={LINEAR.textFaint} pointerEvents="none">
                        ?
                      </Text>
                    )}
                    <Text position="absolute" top="1" left="1.5" fontFamily={LINEAR.mono} fontSize="8px" fontWeight="600" color={LINEAR.textMuted}>
                      {coord}
                    </Text>
                  </Box>
                );
              })}
            </Fragment>
          ))}
        </Grid>
      </Box>
    </Box>
  );
}
