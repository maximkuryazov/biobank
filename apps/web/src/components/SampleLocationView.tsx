import {
  Badge,
  Box,
  Grid,
  GridItem,
  HStack,
  Text,
  VStack,
} from "@chakra-ui/react";
import { Fragment } from "react";
import { inferStandSize } from "@/lib/standSize";
import type { Sample } from "../types/sample";

interface SampleLocationViewProps {
  sample: Sample;
}

export function SampleLocationView({ sample }: SampleLocationViewProps) {
  const fallbackSize = inferStandSize(sample.stand_barcode ?? "");
  const rowCount = sample.stand_rows ?? fallbackSize.rows;
  const columnCount = sample.stand_columns ?? fallbackSize.columns;
  const rowLabels = Array.from({ length: rowCount }, (_, index) =>
    String.fromCharCode(65 + index),
  );
  const columnLabels = Array.from(
    { length: columnCount },
    (_, index) => index + 1,
  );
  const activePosition = sample.rack_position?.trim().toUpperCase() ?? "";

  return (
    <Grid templateColumns={{ base: "1fr", md: "1fr 1fr" }} gap="6">
      {/* Левый столбец - информация */}
      <GridItem>
        <VStack gap="4" align="stretch">
          {/* Основное */}
          <VStack gap="2" align="stretch">
            <HStack justify="space-between">
              <Text fontSize="xs" color="gray.500">
                Внутренний код
              </Text>
              <Text fontSize="xs" fontFamily="monospace" color="gray.700">
                {sample.sample_inner_code}
              </Text>
            </HStack>
            <HStack justify="space-between">
              <Text fontSize="xs" color="gray.500">
                ШК образца
              </Text>
              <Text fontSize="sm" fontFamily="monospace" fontWeight="500">
                {sample.aliquot_number}
              </Text>
            </HStack>
            <HStack justify="space-between">
              <Text fontSize="xs" color="gray.500">
                LVL
              </Text>
              <Text fontSize="sm" fontFamily="monospace" fontWeight="500">
                {sample.lvl || "—"}
              </Text>
            </HStack>
            <HStack justify="space-between">
              <Text fontSize="xs" color="gray.500">
                Проект
              </Text>
              <Text fontSize="sm" fontWeight="500">
                {sample.project_name}
              </Text>
            </HStack>
            <HStack justify="space-between">
              <Text fontSize="xs" color="gray.500">
                Номер пациента
              </Text>
              <Text fontSize="sm">{sample.patient_number || "—"}</Text>
            </HStack>
            <HStack justify="space-between">
              <Text fontSize="xs" color="gray.500">
                Номер визита
              </Text>
              <Text fontSize="sm">{sample.visit_number || "—"}</Text>
            </HStack>
            <HStack justify="space-between">
              <Text fontSize="xs" color="gray.500">
                Штатив
              </Text>
              <Text fontSize="sm">{sample.stand_barcode || "—"}</Text>
            </HStack>
            <HStack justify="space-between">
              <Text fontSize="xs" color="gray.500">
                Статус штатива
              </Text>
              <Text fontSize="sm">{sample.stand_status || "—"}</Text>
            </HStack>
          </VStack>

          {/* Физическое расположение */}
          <Box borderTopWidth="1px" borderColor="gray.100" pt="3">
            <Text fontSize="xs" color="gray.500" mb="2">
              Физическое расположение
            </Text>
            <VStack gap="1" align="stretch">
              <HStack justify="space-between">
                <Text fontSize="xs" color="gray.500">
                  Рэк
                </Text>
                <Text fontSize="sm">{sample.rack || "—"}</Text>
              </HStack>
              <HStack justify="space-between">
                <Text fontSize="xs" color="gray.500">
                  Полка
                </Text>
                <Text fontSize="sm">{sample.shelf || "—"}</Text>
              </HStack>
              <HStack justify="space-between">
                <Text fontSize="xs" color="gray.500">
                  Ячейка
                </Text>
                <Text fontSize="sm">{sample.cell || "—"}</Text>
              </HStack>
            </VStack>
          </Box>

          {/* О хранении */}
          <Box borderTopWidth="1px" borderColor="gray.100" pt="3">
            <Text fontSize="xs" color="gray.500" mb="2">
              О хранении
            </Text>
            <VStack gap="1" align="stretch">
              <HStack justify="space-between">
                <Text fontSize="xs" color="gray.500">
                  Тип материала
                </Text>
                <Text fontSize="sm">{sample.biomaterial_type_name}</Text>
              </HStack>
              {sample.temperature !== null && (
                <HStack justify="space-between">
                  <Text fontSize="xs" color="gray.500">
                    Температура
                  </Text>
                  <Text fontSize="sm">{sample.temperature}°C</Text>
                </HStack>
              )}
              <HStack justify="space-between">
                <Text fontSize="xs" color="gray.500">
                  Локация
                </Text>
                <Text fontSize="sm">{sample.location_name || "—"}</Text>
              </HStack>
              <HStack justify="space-between">
                <Text fontSize="xs" color="gray.500">
                  Назначение
                </Text>
                <Text fontSize="sm">{sample.purpose || "—"}</Text>
              </HStack>
              <HStack justify="space-between">
                <Text fontSize="xs" color="gray.500">
                  Статус
                </Text>
                <Badge colorPalette="blue" size="sm">
                  {sample.status_name}
                </Badge>
              </HStack>
            </VStack>
          </Box>
        </VStack>
      </GridItem>

      {/* Правый столбец - матрица */}
      <GridItem>
        <VStack gap="3" align="stretch">
          <HStack justify="space-between">
            <Text fontSize="xs" color="gray.500">
              Координаты
            </Text>
            <Text fontSize="lg" fontFamily="monospace" fontWeight="600">
              {sample.rack_position || "—"}
            </Text>
          </HStack>

          <Box>
            <Text fontSize="xs" color="gray.500" mb="2">
              Позиция в матрице
            </Text>
            <Grid
              templateColumns={`24px repeat(${columnCount}, 32px)`}
              gap="1"
              overflowX="auto"
            >
              <Box />
              {columnLabels.map((column) => (
                <Text
                  key={column}
                  width="32px"
                  textAlign="center"
                  fontSize="xs"
                  color="gray.500"
                >
                  {column}
                </Text>
              ))}
              {rowLabels.map((rowLabel) => (
                <Fragment key={rowLabel}>
                  <Text
                    width="24px"
                    height="32px"
                    display="flex"
                    alignItems="center"
                    fontSize="xs"
                    color="gray.500"
                  >
                    {rowLabel}
                  </Text>
                  {columnLabels.map((column) => {
                    const coord = `${rowLabel}${column}`;
                    const isActive = coord === activePosition;
                    return (
                      <GridItem
                        key={coord}
                        width="32px"
                        height="32px"
                        display="flex"
                        alignItems="center"
                        justifyContent="center"
                        borderWidth="1px"
                        borderColor={isActive ? "blue.600" : "gray.200"}
                        backgroundColor={isActive ? "blue.600" : "gray.50"}
                        fontSize="xs"
                        fontWeight={isActive ? "600" : "400"}
                        color={isActive ? "white" : "gray.400"}
                      >
                        {coord}
                      </GridItem>
                    );
                  })}
                </Fragment>
              ))}
            </Grid>
          </Box>
        </VStack>
      </GridItem>
    </Grid>
  );
}
