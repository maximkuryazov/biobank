"use client";

import { Dialog, HStack, Text } from "@chakra-ui/react";
import { Button } from "@/components/ui/button";

interface RemoveStandDialogState {
  standId: string;
  barcode: string;
  count: number;
}

interface RemoveStandDialogProps {
  dialog: RemoveStandDialogState | null;
  onClose: () => void;
  onConfirm: (standId: string) => void;
}

export function RemoveStandDialog({
  dialog,
  onClose,
  onConfirm,
}: RemoveStandDialogProps) {
  return (
    <Dialog.Root
      open={!!dialog}
      onOpenChange={(details) => {
        if (!details.open) onClose();
      }}
      placement="center"
      size="md"
    >
      <Dialog.Backdrop />
      <Dialog.Positioner>
        <Dialog.Content maxW="480px" width="95vw">
          <Dialog.Header>
            <Dialog.Title>Удалить штатив?</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>
            <Text fontSize="13px">
              Штатив{" "}
              <Text as="span" fontFamily="mono" fontWeight="600">
                {dialog?.barcode}
              </Text>{" "}
              содержит {dialog?.count} несохранённых аликвот. Они будут удалены
              без возможности восстановить.
            </Text>
          </Dialog.Body>
          <Dialog.Footer>
            <HStack gap="3">
              <Button variant="outline" onClick={onClose}>
                Отмена
              </Button>
              <Button
                colorPalette="red"
                onClick={() => {
                  if (!dialog) return;
                  onConfirm(dialog.standId);
                  onClose();
                }}
              >
                Удалить
              </Button>
            </HStack>
          </Dialog.Footer>
          <Dialog.CloseTrigger />
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  );
}
