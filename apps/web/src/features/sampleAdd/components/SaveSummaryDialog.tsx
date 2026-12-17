"use client";

import { Box, Dialog, HStack, Table, Text, VStack } from "@chakra-ui/react";
import { Button } from "@/components/ui/button";
import type { CommitErrorInfo } from "../lib/commitMapping";
import { LINEAR } from "../lib/tokens";

export interface SaveSummaryChange {
  fieldLabel: string;
  before: string;
  after: string;
}

export interface SaveSummaryChangedAliquot {
  coordinate: string;
  changes: SaveSummaryChange[];
}

export interface SaveSummaryRow {
  id: string;
  coordinate: string;
  lvl: string;
  csp: string;
  biomaterial: string;
  kind: "added" | "changed" | "deleted";
  changes?: SaveSummaryChange[];
}

export interface SaveSummarySuccess {
  created: number;
  changedCount: number;
  skippedCount: number;
  deletedCount: number;
}

interface SaveSummaryDialogProps {
  open: boolean;
  standBarcode: string;
  purpose: string;
  rows: SaveSummaryRow[];
  totalCount: number;
  totalChangedCount: number;
  totalDeletedCount: number;
  isSaving: boolean;
  error: CommitErrorInfo | null;
  success: SaveSummarySuccess | null;
  onCancel: () => void;
  onConfirm: () => void;
  onCloseStand: () => void;
  onKeepStandOpen: () => void;
}

function describeCellConflict(reason: string): string {
  const [kind, coordinate] = reason.split(":");
  if (kind === "cell_occupied") return `Ячейка ${coordinate || "?"} уже занята`;
  if (kind === "duplicate_in_request") return `Ячейка ${coordinate || "?"} повторяется в этом сохранении`;
  return "Ячейка недоступна";
}

function SuccessMessage({ success }: { success: SaveSummarySuccess }) {
  const parts = [`Сохранено ${success.created} аликвот`];
  if (success.changedCount > 0) parts.push(`изменено ${success.changedCount}`);
  if (success.deletedCount > 0) parts.push(`удалено ${success.deletedCount}`);
  if (success.skippedCount > 0) parts.push(`пропущено ${success.skippedCount} (дубли)`);
  return (
    <VStack align="stretch" gap="1.5">
      <Box
        padding="2.5"
        borderRadius="6px"
        backgroundColor={LINEAR.filledSoft}
        borderWidth="1px"
        borderColor={LINEAR.filledBorder}
      >
        <Text fontSize="13px" color={LINEAR.filledText} fontWeight="600">
          {parts.join(", ")}
        </Text>
      </Box>
      <Text fontSize="13px" color={LINEAR.text}>
        Закрыть окно штатива?
      </Text>
    </VStack>
  );
}

function ErrorBlock({ error }: { error: CommitErrorInfo }) {
  return (
    <Box
      marginTop="2.5"
      padding="2.5"
      borderRadius="6px"
      backgroundColor={LINEAR.dangerSoft}
      borderWidth="1px"
      borderColor={LINEAR.dangerBorder}
    >
      <Text fontSize="13px" color={LINEAR.danger} fontWeight="600">
        {error.message}
      </Text>
      {error.barcodes && error.barcodes.length > 0 && (
        <Text fontSize="12px" color={LINEAR.textMuted} marginTop="1">
          {error.barcodes.join(", ")}
        </Text>
      )}
      {error.cellConflicts && error.cellConflicts.length > 0 && (
        <VStack align="stretch" gap="0.5" marginTop="1.5">
          {error.cellConflicts.map((conflict) => (
            <Text key={conflict.row_index} fontSize="12px" color={LINEAR.textMuted}>
              Строка {conflict.row_index + 1}:{" "}
              {conflict.errors.map((e) => describeCellConflict(e.reason)).join(", ")}
            </Text>
          ))}
        </VStack>
      )}
    </Box>
  );
}

export function SaveSummaryDialog({
  open,
  standBarcode,
  purpose,
  rows,
  totalCount,
  totalChangedCount,
  totalDeletedCount,
  isSaving,
  error,
  success,
  onCancel,
  onConfirm,
  onCloseStand,
  onKeepStandOpen,
}: SaveSummaryDialogProps) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(details) => {
        if (details.open || isSaving) return;
        if (success) onKeepStandOpen();
        else onCancel();
      }}
      placement="center"
      size="lg"
    >
      <Dialog.Backdrop />
      <Dialog.Positioner>
        <Dialog.Content maxW="760px" width="95vw">
          <Dialog.Header>
            <Dialog.Title>
              {success
                ? `Штатив ${standBarcode}${purpose ? ` · ${purpose}` : ""}`
                : `Сохранить штатив ${standBarcode}${purpose ? ` · ${purpose}` : ""}?`}
            </Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>
            {success ? (
              <SuccessMessage success={success} />
            ) : rows.length === 0 ? (
              <Text fontSize="13px" color={LINEAR.textFaint}>
                Нет строк для отображения
              </Text>
            ) : (
              <Box maxHeight="60vh" overflowY="auto">
                <Table.Root size="sm">
                  <Table.Header backgroundColor={LINEAR.surface}>
                    <Table.Row>
                      <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>
                        Ячейка
                      </Table.ColumnHeader>
                      <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>
                        Тип
                      </Table.ColumnHeader>
                      <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>
                        ЛВЛ
                      </Table.ColumnHeader>
                      <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>
                        ЦСП
                      </Table.ColumnHeader>
                      <Table.ColumnHeader fontSize="10px" color={LINEAR.textFaint}>
                        Биоматериал
                      </Table.ColumnHeader>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {rows.map((row) => (
                      <Table.Row key={row.id}>
                        <Table.Cell fontFamily={LINEAR.mono} fontSize="13px" fontWeight="700" color={LINEAR.text}>
                          {row.coordinate || "—"}
                        </Table.Cell>
                        <Table.Cell fontSize="12px" color={LINEAR.textMuted}>
                          {row.kind === "added" ? "Добавлено" : row.kind === "deleted" ? "Удалено" : "Изменено"}
                        </Table.Cell>
                        {row.kind === "added" ? (
                          <>
                            <Table.Cell fontFamily={LINEAR.mono} fontSize="12px" color={LINEAR.text}>
                              {row.lvl || "—"}
                            </Table.Cell>
                            <Table.Cell fontFamily={LINEAR.mono} fontSize="12px" color={LINEAR.text}>
                              {row.csp || "—"}
                            </Table.Cell>
                            <Table.Cell fontSize="12px" color={LINEAR.text}>
                              {row.biomaterial || "—"}
                            </Table.Cell>
                          </>
                        ) : row.kind === "deleted" ? (
                          <Table.Cell colSpan={3} fontSize="12px" color={LINEAR.danger}>
                            Аликвота будет удалена из базы
                          </Table.Cell>
                        ) : (
                          <Table.Cell colSpan={3} fontSize="12px" color={LINEAR.textMuted}>
                            {(row.changes ?? []).map((c, idx) => (
                              <Text key={idx} fontSize="12px">
                                {c.fieldLabel}:{" "}
                                <Text as="span" color={LINEAR.textFaint} textDecoration="line-through">
                                  {c.before}
                                </Text>{" "}
                                → <Text as="span" color={LINEAR.text}>{c.after}</Text>
                              </Text>
                            ))}
                          </Table.Cell>
                        )}
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              </Box>
            )}

            {!success && (
              <Text fontSize="13px" fontWeight="600" marginTop="2.5">
                Итого: добавлено {totalCount}
                {totalChangedCount > 0 ? `, изменено ${totalChangedCount}` : ""}
                {totalDeletedCount > 0 ? `, удалено ${totalDeletedCount}` : ""}
              </Text>
            )}

            {error && <ErrorBlock error={error} />}
          </Dialog.Body>
          <Dialog.Footer>
            {success ? (
              <HStack gap="3">
                <Button variant="outline" onClick={onKeepStandOpen} disabled={isSaving}>
                  Нет, оставить
                </Button>
                <Button
                  backgroundColor={LINEAR.accent}
                  color="white"
                  _hover={{ backgroundColor: LINEAR.accentHover }}
                  onClick={onCloseStand}
                  loading={isSaving}
                >
                  Да, закрыть
                </Button>
              </HStack>
            ) : (
              <HStack gap="3">
                <Button variant="outline" onClick={onCancel} disabled={isSaving}>
                  Отмена
                </Button>
                <Button
                  backgroundColor={LINEAR.accent}
                  color="white"
                  _hover={{ backgroundColor: LINEAR.accentHover }}
                  onClick={onConfirm}
                  loading={isSaving}
                >
                  Сохранить
                </Button>
              </HStack>
            )}
          </Dialog.Footer>
          <Dialog.CloseTrigger />
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  );
}
