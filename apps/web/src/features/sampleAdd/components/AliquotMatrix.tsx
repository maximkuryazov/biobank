import { Box, Grid, Text, VStack } from "@chakra-ui/react";
import { Fragment, useCallback } from "react";
import { Tooltip } from "@/components/ui/tooltip";
import { LINEAR, RESERVED_STRIPE_BG } from "../lib/tokens";

export type CellState = "empty" | "filled" | "queued" | "reserved";

export interface CellData {
  coordinate: string;
  state: CellState;
  title?: string;
  aliquotNumber?: string | null;
  lvl?: string | null;
  biomaterialName?: string | null;
}

interface AliquotMatrixProps {
  rows: number;
  columns: number;
  cells: Map<string, CellData>;
  onCellClick?: (coordinate: string, state: CellState) => void;
  onDropAliquot?: (from: string, to: string) => void;
}

const stateBackground: Record<CellState, string> = {
  empty: LINEAR.cellEmpty,
  filled: LINEAR.cellFilled,
  queued: LINEAR.cellQueued,
  reserved: LINEAR.cellReserved,
};

function AliquotTooltipContent({ cell }: { cell: CellData }) {
  const barcode = cell.aliquotNumber || null;
  const lvl = cell.lvl || null;
  return (
    <VStack align="start" gap="1" minWidth="110px">
      <Text fontFamily={LINEAR.mono} fontSize="10px" fontWeight="700">
        {cell.coordinate}
      </Text>
      <Text fontFamily={LINEAR.mono} fontSize="10px">
        ШК: {barcode ?? "— (не задан)"}
      </Text>
      <Text fontFamily={LINEAR.mono} fontSize="10px">
        ЛВЛ: {lvl ?? "—"}
      </Text>
      {cell.biomaterialName && (
        <Text fontFamily={LINEAR.mono} fontSize="10px">
          Биомат.: {cell.biomaterialName}
        </Text>
      )}
    </VStack>
  );
}

export function AliquotMatrix({
  rows,
  columns,
  cells,
  onCellClick,
  onDropAliquot,
}: AliquotMatrixProps) {
  const colHeaders = Array.from({ length: columns }, (_, c) => c + 1);
  const rowHeaders = Array.from({ length: rows }, (_, r) =>
    String.fromCharCode(65 + r),
  );

  const handleDragStart = useCallback(
    (e: React.DragEvent<HTMLDivElement>, coord: string) => {
      e.dataTransfer.setData("text/plain", coord);
      e.dataTransfer.effectAllowed = "move";
    },
    [],
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
    },
    [],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>, toCoord: string) => {
      e.preventDefault();
      const fromCoord = e.dataTransfer.getData("text/plain");
      if (fromCoord && fromCoord !== toCoord && onDropAliquot) {
        onDropAliquot(fromCoord, toCoord);
      }
    },
    [onDropAliquot],
  );

  return (
    <Grid
      templateColumns={`auto repeat(${columns}, 1fr)`}
      gap="2px"
      width="full"
      maxWidth="380px"
    >
      <Box />
      {colHeaders.map((n) => (
        <Box
          key={`col-${n}`}
          fontSize="xs"
          color="gray.500"
          textAlign="center"
          lineHeight="1"
          paddingBottom="1"
        >
          {n}
        </Box>
      ))}

      {rowHeaders.map((letter) => (
        <Fragment key={`row-${letter}`}>
          <Box
            fontSize="xs"
            color="gray.500"
            textAlign="center"
            alignSelf="center"
            paddingRight="1"
          >
            {letter}
          </Box>
          {colHeaders.map((n) => {
            const coord = `${letter}${n}`;
            const cell = cells.get(coord);
            const state = cell?.state ?? "empty";
            const isReserved = state === "reserved";
            const isQueued = state === "queued";
            const isFilled = state === "filled";
            const isEmpty = state === "empty";
            const isClickable = isReserved && !!onCellClick;
            const isDraggable = isQueued && !!onDropAliquot;
            const isDropTarget = isEmpty && !!onDropAliquot;
            const isBlocked = !isEmpty && !isQueued && !!onDropAliquot;
            const hasTooltip = (isFilled || isQueued) && !!cell;

            const cellBox = (
              <Box
                data-coordinate={coord}
                position="relative"
                aspectRatio="1 / 1"
                borderRadius="2px"
                background={isReserved ? RESERVED_STRIPE_BG : undefined}
                backgroundColor={
                  isReserved ? undefined : stateBackground[state]
                }
                borderWidth={isQueued ? "1px" : "0"}
                borderColor={isQueued ? LINEAR.cellQueuedBorder : undefined}
                title={isClickable ? "Убрать пустышку" : undefined}
                aria-label={isReserved ? "зарезервированная ячейка" : undefined}
                role={isClickable ? "button" : undefined}
                tabIndex={isClickable ? 0 : undefined}
                cursor={
                  isClickable
                    ? "pointer"
                    : isDraggable
                      ? "grab"
                      : isBlocked
                        ? "not-allowed"
                        : undefined
                }
                draggable={isDraggable}
                onDragStart={
                  isDraggable
                    ? (e) => handleDragStart(e, coord)
                    : undefined
                }
                onDragOver={isDropTarget ? handleDragOver : undefined}
                onDrop={
                  isDropTarget
                    ? (e) => handleDrop(e, coord)
                    : undefined
                }
                onClick={
                  isClickable ? () => onCellClick?.(coord, state) : undefined
                }
                onKeyDown={
                  isClickable
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onCellClick?.(coord, state);
                        }
                      }
                    : undefined
                }
                _hover={
                  isClickable
                    ? { "& .reserved-remove-overlay": { opacity: 1 } }
                    : undefined
                }
              >
                {isClickable && (
                  <Box
                    className="reserved-remove-overlay"
                    position="absolute"
                    inset="0"
                    display="flex"
                    alignItems="center"
                    justifyContent="center"
                    color={LINEAR.danger}
                    fontSize="md"
                    fontWeight="bold"
                    opacity={0}
                    transition="opacity 0.15s ease"
                    pointerEvents="none"
                    aria-hidden="true"
                  >
                    ×
                  </Box>
                )}
              </Box>
            );

            if (hasTooltip) {
              return (
                <Tooltip
                  key={coord}
                  content={<AliquotTooltipContent cell={cell} />}
                  showArrow
                  openDelay={200}
                  closeDelay={0}
                >
                  {cellBox}
                </Tooltip>
              );
            }

            return <Fragment key={coord}>{cellBox}</Fragment>;
          })}
        </Fragment>
      ))}
    </Grid>
  );
}
