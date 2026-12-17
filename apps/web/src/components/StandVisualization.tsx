"use client";

import { Badge, Box, Grid, GridItem, HStack, Table, Text } from "@chakra-ui/react";
import { Fragment, type ReactNode } from "react";
import { inferStandSize, inferStandSizeFromCapacity } from "@/lib/standSize";

export interface StandVizSample {
  id: string;
  rack_position: string | null;
  aliquot_number?: string | null;
  lvl?: string | null;
  patient_number?: string | null;
  biomaterial_type_name?: string | null;
  is_reserved?: boolean;
}

export interface StandVisualizationColumn<T extends StandVizSample> {
  key: string;
  header: string;
  render: (sample: T) => ReactNode;
  isMono?: boolean;
}

interface StandVisualizationProps<T extends StandVizSample> {
  standCode: string;
  samples: T[];
  rows: number | null | undefined;
  columns: number | null | undefined;
  capacity?: number | null;
  tableColumns: StandVisualizationColumn<T>[];
}

export function StandVisualization<T extends StandVizSample>({
  standCode,
  samples,
  rows,
  columns,
  capacity,
  tableColumns,
}: StandVisualizationProps<T>) {
  const positions = samples.map((s) => s.rack_position?.toUpperCase());
  const displayStandCode = standCode || "Не указан";

  const fallbackSize = inferStandSize(standCode);
  const capacitySize = inferStandSizeFromCapacity(capacity);
  const rowCount = rows ?? capacitySize?.rows ?? fallbackSize.rows;
  const columnCount = columns ?? capacitySize?.columns ?? fallbackSize.columns;
  const cellSize = columnCount > 9 ? "23px" : "24px";
  const rowLabels = Array.from({ length: rowCount }, (_, i) =>
    String.fromCharCode(65 + i),
  );
  const columnLabels = Array.from({ length: columnCount }, (_, i) => i + 1);

  return (
    <Box
      borderWidth="1px"
      borderColor="#D8E3EA"
      borderRadius="md"
      p="3"
      backgroundColor="#F8FAFC"
    >
      <HStack justify="space-between" mb="3">
        <Text fontWeight="700" fontSize="sm" color="#0F172A">
          Штатив: {displayStandCode}
        </Text>
        <Badge backgroundColor="#E0F2FE" borderColor="#BAE6FD" borderWidth="1px" color="#075985">{samples.length} образцов</Badge>
      </HStack>

      <Box overflowX="hidden">
        <Grid
          templateColumns={`20px repeat(${columnLabels.length}, ${cellSize})`}
          gap="1"
          fontSize="xs"
        >
          <GridItem />
          {columnLabels.map((col) => (
            <GridItem
              key={col}
              textAlign="center"
              color="#64748B"
              fontWeight="600"
            >
              {col}
            </GridItem>
          ))}

          {rowLabels.map((row) => (
            <Fragment key={row}>
              <GridItem
                display="flex"
                alignItems="center"
                color="#64748B"
                fontWeight="600"
              >
                {row}
              </GridItem>
              {columnLabels.map((col) => {
                const pos = `${row}${col}`;
                const isHighlighted = positions.includes(pos);
                const sample = samples.find(
                  (s) => s.rack_position?.toUpperCase() === pos,
                );
                const isReserved = Boolean(sample?.is_reserved);

                return (
                  <GridItem
                    key={col}
                    width={cellSize}
                    height={cellSize}
                    borderRadius="sm"
                    borderWidth="1px"
                    borderColor={
                      isHighlighted
                        ? isReserved
                          ? "#94A3B8"
                          : "#0F766E"
                        : "#D8E3EA"
                    }
                    backgroundColor={
                      isHighlighted
                        ? isReserved
                          ? "#94A3B8"
                          : "#0F766E"
                        : "#FFFFFF"
                    }
                    display="flex"
                    alignItems="center"
                    justifyContent="center"
                    cursor={isHighlighted ? "pointer" : "default"}
                    title={
                      sample
                        ? [
                            `Позиция: ${pos}`,
                            isReserved && "Резерв",
                            sample.aliquot_number && `ШК: ${sample.aliquot_number}`,
                            sample.patient_number &&
                              `Пациент: ${sample.patient_number}`,
                            sample.lvl && `LV-код: ${sample.lvl}`,
                            sample.biomaterial_type_name &&
                              `Тип: ${sample.biomaterial_type_name}`,
                          ]
                            .filter(Boolean)
                            .join("\n")
                        : pos
                    }
                    _hover={
                      isHighlighted
                        ? { backgroundColor: isReserved ? "#64748B" : "#115E59" }
                        : {}
                    }
                  >
                    {isHighlighted && (
                      <Text color="white" fontSize="8px" fontWeight="bold">
                        {isReserved ? "•" : "✓"}
                      </Text>
                    )}
                  </GridItem>
                );
              })}
            </Fragment>
          ))}
        </Grid>
      </Box>

      <Box mt="3" overflowX="auto">
        <Table.Root size="sm" variant="outline">
          <Table.Header>
            <Table.Row>
              {tableColumns.map((col) => (
                <Table.ColumnHeader key={col.key}>
                  {col.header}
                </Table.ColumnHeader>
              ))}
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {samples.map((sample) => (
              <Table.Row key={sample.id}>
                {tableColumns.map((col) => (
                  <Table.Cell
                    key={col.key}
                    fontFamily={col.isMono ? "mono" : undefined}
                  >
                    {col.render(sample)}
                  </Table.Cell>
                ))}
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      </Box>
    </Box>
  );
}
