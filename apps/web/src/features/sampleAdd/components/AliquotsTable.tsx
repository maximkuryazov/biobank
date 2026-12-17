"use client";

import { Badge, Box, Table, Text } from "@chakra-ui/react";
import type { AliquotEntry, Stand } from "@/contexts/DraftProvider";
import { previewPatientNumber } from "../lib/patientPreview";
import { isReservedAliquot } from "../lib/reservedCell";
import { existingOccupiedCoords, isAliquotSaveable } from "../lib/seriesCells";
import { LINEAR } from "../lib/tokens";

interface AliquotsTableProps {
  stand: Stand | null;
  readyCount: number;
  biomaterialNameById: Map<string, string>;
  duplicateLvlCoords: Set<string>;
}

interface Row {
  id: string;
  order: number;
  standLabel: string;
  purpose: string | null;
  coord: string | null;
  lvl: string | null;
  csp: string | null;
  patient: string | null;
  biomaterial: string | null;
  isSaveable: boolean;
  existing: boolean;
  pendingDelete: boolean;
}

function isDisplayEntry(a: AliquotEntry): boolean {
  return !a.reserved && !isReservedAliquot(a.manufacturer_code);
}

function toRow(
  entry: AliquotEntry,
  standLabel: string,
  purpose: string | null,
  order: number,
  biomaterialTypeId: string | null,
  biomaterialNameById: Map<string, string>,
  existingCoords: Set<string>,
): Row {
  const resolvedBiomaterialTypeId = entry.biomaterial_type_id || biomaterialTypeId;
  const isSaveable = isAliquotSaveable({
    lvl: entry.lvl || null,
    csp: entry.manufacturer_code || null,
    biomaterialTypeId: resolvedBiomaterialTypeId,
    coordinateOccupiedByExisting: !!entry.coordinate && existingCoords.has(entry.coordinate.toUpperCase()),
  });
  return {
    id: entry.id,
    order,
    standLabel,
    purpose,
    coord: entry.coordinate || null,
    lvl: entry.lvl || null,
    csp: entry.manufacturer_code || null,
    patient: entry.manufacturer_code
      ? previewPatientNumber(entry.manufacturer_code)
      : null,
    biomaterial: entry.biomaterial_type_id
      ? (biomaterialNameById.get(entry.biomaterial_type_id) ?? null)
      : null,
    isSaveable,
    existing: !!entry.existing,
    pendingDelete: !!entry.pendingDelete,
  };
}

function buildRows(stand: Stand | null, biomaterialNameById: Map<string, string>): Row[] {
  if (!stand) return [];
  const rows: Row[] = [];
  const purpose = stand.purpose || null;
  const biomaterialTypeId = stand.batch.biomaterial_type_id || null;
  const existingCoords = existingOccupiedCoords(stand);
  for (const a of stand.aliquots) {
    if (!a.placed || !isDisplayEntry(a)) continue;
    rows.push(
      toRow(a, stand.barcode, purpose, rows.length + 1, biomaterialTypeId, biomaterialNameById, existingCoords),
    );
  }
  return rows;
}

export function AliquotsTable({
  stand,
  readyCount,
  biomaterialNameById,
  duplicateLvlCoords,
}: AliquotsTableProps) {
  const rows = buildRows(stand, biomaterialNameById);

  return (
    <Box backgroundColor={LINEAR.surface} borderWidth="1px" borderColor={LINEAR.hairline} borderRadius="8px" flexShrink={0}>
      <Box paddingX="3.5" paddingY="1.5" borderBottomWidth="1px" borderBottomColor={LINEAR.hairline} display="flex" alignItems="center" gap="2">
        <Text fontSize="12px" fontWeight="700" color={LINEAR.text}>
          Добавленные аликвоты
        </Text>
        <Text fontFamily={LINEAR.mono} fontSize="11px" color={LINEAR.textMuted}>
          {readyCount}
        </Text>
      </Box>

      {rows.length === 0 ? (
        <Text fontSize="12px" color={LINEAR.textFaint} paddingX="3.5" paddingY="2.5">
          Пока нет добавленных аликвот
        </Text>
      ) : (
        <Box>
          <Table.Root size="sm">
            <Table.Header backgroundColor={LINEAR.surface}>
              <Table.Row>
                <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>№</Table.ColumnHeader>
                <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>Штатив</Table.ColumnHeader>
                <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>Назначение</Table.ColumnHeader>
                <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>Ячейка</Table.ColumnHeader>
                <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>ЛВЛ</Table.ColumnHeader>
                <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>ЦСП</Table.ColumnHeader>
                <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>Пациент</Table.ColumnHeader>
                <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>Биоматериал</Table.ColumnHeader>
                <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>Статус</Table.ColumnHeader>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {rows.map((row) => {
                const isDuplicateLvl = !!row.coord && duplicateLvlCoords.has(row.coord.toUpperCase());
                const isReady = row.isSaveable && !isDuplicateLvl;
                const isIncomplete = !row.existing && !isReady;
                const badgeText = isReady ? "Готова к сохранению" : "Ошибка";
                return (
                  <Table.Row
                    key={row.id}
                    opacity={row.pendingDelete ? 0.5 : row.existing ? 0.75 : 1}
                    backgroundColor={isDuplicateLvl || isIncomplete ? LINEAR.dangerSoft : undefined}
                    borderLeftWidth={isDuplicateLvl ? "3px" : undefined}
                    borderLeftColor={isDuplicateLvl ? LINEAR.danger : undefined}
                  >
                    <Table.Cell fontFamily={LINEAR.mono} fontSize="12px" color={LINEAR.textFaint}>
                      {row.order}
                    </Table.Cell>
                    <Table.Cell fontFamily={LINEAR.mono} fontSize="12px" color={LINEAR.textMuted}>
                      {row.standLabel}
                    </Table.Cell>
                    <Table.Cell fontSize="12px" color={row.purpose ? LINEAR.text : LINEAR.textFaint}>
                      {row.purpose ?? "—"}
                    </Table.Cell>
                    <Table.Cell fontFamily={LINEAR.mono} fontSize="12px" fontWeight="700" color={LINEAR.text}>
                      {row.coord ?? "—"}
                    </Table.Cell>
                    <Table.Cell
                      fontFamily={LINEAR.mono}
                      fontSize="12px"
                      fontWeight={isDuplicateLvl ? "700" : undefined}
                      color={isDuplicateLvl ? LINEAR.danger : row.lvl ? LINEAR.accentLvl : LINEAR.textFaint}
                    >
                      {row.lvl ?? "—"}
                    </Table.Cell>
                    <Table.Cell fontFamily={LINEAR.mono} fontSize="12px" color={row.csp ? LINEAR.accentCsp : LINEAR.textFaint}>
                      {row.csp ?? "—"}
                    </Table.Cell>
                    <Table.Cell fontFamily={LINEAR.mono} fontSize="12px" color={row.patient ? LINEAR.text : LINEAR.textFaint}>
                      {row.patient ?? "—"}
                    </Table.Cell>
                    <Table.Cell fontSize="12px" color={row.biomaterial ? LINEAR.text : LINEAR.textFaint}>
                      {row.biomaterial ?? "—"}
                    </Table.Cell>
                    <Table.Cell>
                      {row.pendingDelete ? (
                        <Badge
                          size="sm"
                          backgroundColor={LINEAR.dangerSoft}
                          color={LINEAR.danger}
                          borderWidth="1px"
                          borderColor={LINEAR.dangerBorder}
                        >
                          Будет удалено
                        </Badge>
                      ) : row.existing ? (
                        <Badge
                          size="sm"
                          backgroundColor={LINEAR.surfaceMuted}
                          color={LINEAR.textMuted}
                          borderWidth="1px"
                          borderColor={LINEAR.hairlineStrong}
                        >
                          В базе
                        </Badge>
                      ) : (
                        <Badge
                          size="sm"
                          backgroundColor={isReady ? LINEAR.filledSoft : LINEAR.dangerSoft}
                          color={isReady ? LINEAR.filledText : LINEAR.danger}
                          borderWidth="1px"
                          borderColor={isReady ? LINEAR.filledBorder : LINEAR.dangerBorder}
                        >
                          {badgeText}
                        </Badge>
                      )}
                    </Table.Cell>
                  </Table.Row>
                );
              })}
            </Table.Body>
          </Table.Root>
        </Box>
      )}
    </Box>
  );
}
