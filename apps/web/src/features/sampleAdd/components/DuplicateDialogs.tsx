"use client";

import { Dialog, HStack, Text } from "@chakra-ui/react";
import { Button } from "@/components/ui/button";
import { LINEAR } from "../lib/tokens";

interface CspDuplicateDialogProps {
  open: boolean;
  code: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function CspDuplicateDialog({ open, code, onConfirm, onCancel }: CspDuplicateDialogProps) {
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
            <Dialog.Title>Дубль ЦСП</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>
            <Text fontSize="13px" color={LINEAR.text} marginBottom="2">
              Штрих-код уже встречался:
            </Text>
            <Text
              fontFamily={LINEAR.mono}
              fontSize="14px"
              color={LINEAR.warningText}
              backgroundColor={LINEAR.warningSoft}
              borderWidth="1px"
              borderColor={LINEAR.warningBorder}
              borderRadius="6px"
              paddingX="3"
              paddingY="2"
              marginBottom="2"
            >
              {code}
            </Text>
            <Text fontSize="12px" color={LINEAR.textMuted}>
              ЦСП может повторяться — это нормально для нескольких пробирок одной аликвоты. Подтвердите, что
              намеренно добавляете дубликат.
            </Text>
          </Dialog.Body>
          <Dialog.Footer>
            <HStack gap="3">
              <Button variant="outline" onClick={onCancel}>
                Отмена
              </Button>
              <Button
                backgroundColor={LINEAR.warningText}
                color="white"
                _hover={{ backgroundColor: LINEAR.warningText }}
                onClick={onConfirm}
              >
                Да, добавить дубль
              </Button>
            </HStack>
          </Dialog.Footer>
          <Dialog.CloseTrigger />
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  );
}
