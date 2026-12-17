"use client";

import {
  Dialog,
  Field,
  HStack,
  NativeSelect,
  Text,
  VStack,
} from "@chakra-ui/react";
import type { BackendStandType } from "@/lib/api/standTypes";
import { Button } from "@/components/ui/button";
import { LINEAR } from "../lib/tokens";

interface StandTypeDialogProps {
  open: boolean;
  barcode: string | undefined;
  standTypes: BackendStandType[];
  selectedStandTypeId: string;
  isConfirming: boolean;
  onChangeStandTypeId: (id: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export function StandTypeDialog({
  open,
  barcode,
  standTypes,
  selectedStandTypeId,
  isConfirming,
  onChangeStandTypeId,
  onConfirm,
  onCancel,
}: StandTypeDialogProps) {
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
        <Dialog.Content maxW="480px" width="95vw">
          <Dialog.Header>
            <Dialog.Title>Создать новый штатив</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>
            <VStack align="stretch" gap="3">
              <Text fontSize="13px">
                Штатив{" "}
                <Text as="span" fontFamily="mono" fontWeight="600">
                  {barcode}
                </Text>{" "}
                не найден в базе. Выберите тип:
              </Text>
              <Field.Root>
                <Field.Label>Тип штатива *</Field.Label>
                <NativeSelect.Root>
                  <NativeSelect.Field
                    value={selectedStandTypeId}
                    onChange={(e) => onChangeStandTypeId(e.target.value)}
                  >
                    <option value="">— выберите —</option>
                    {standTypes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.rows}×{t.columns})
                      </option>
                    ))}
                  </NativeSelect.Field>
                </NativeSelect.Root>
              </Field.Root>
              {standTypes.length === 0 && (
                <Text fontSize="12px" color={LINEAR.danger}>
                  В справочнике нет ни одного типа. Создайте тип в разделе
                  «Справочники → Типы штативов».
                </Text>
              )}
            </VStack>
          </Dialog.Body>
          <Dialog.Footer>
            <HStack gap="3">
              <Button
                variant="outline"
                onClick={onCancel}
                disabled={isConfirming}
              >
                Отмена
              </Button>
              <Button
                bg={LINEAR.accent}
                color="white"
                _hover={{ bg: LINEAR.accentHover }}
                onClick={onConfirm}
                loading={isConfirming}
                disabled={
                  isConfirming ||
                  !selectedStandTypeId ||
                  standTypes.length === 0
                }
              >
                Создать
              </Button>
            </HStack>
          </Dialog.Footer>
          <Dialog.CloseTrigger />
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  );
}
