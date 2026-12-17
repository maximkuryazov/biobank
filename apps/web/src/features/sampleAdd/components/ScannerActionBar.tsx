import { Box, HStack, Text } from "@chakra-ui/react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LINEAR } from "../lib/tokens";

interface ScannerActionBarProps {
  readyCount: number;
  reservedCount: number;
  queuedCount: number;
  canSave: boolean;
  isSaving: boolean;
  disabledReason?: string;
  onSave: () => void;
  onClear: () => void;
}

export function ScannerActionBar({
  readyCount,
  reservedCount,
  queuedCount,
  canSave,
  isSaving,
  disabledReason,
  onSave,
  onClear,
}: ScannerActionBarProps) {
  return (
    <Box
      as="footer"
      position="sticky"
      bottom="0"
      zIndex={10}
      backgroundColor={LINEAR.surface}
      borderTopWidth="1px"
      borderTopColor={LINEAR.hairline}
      paddingX="4"
      paddingY="2"
    >
      <HStack justify="space-between" gap="4" flexWrap="wrap">
        <Text fontSize="12px" color={LINEAR.textMuted}>
          Готово к сохранению:{" "}
          <Text as="span" color={LINEAR.text} fontWeight="600">
            {readyCount}
          </Text>
          {queuedCount > 0 && ` · в очереди: ${queuedCount}`}
          {reservedCount > 0 && ` · резерв не считается`}
        </Text>
        <HStack gap="3">
          {!canSave && !isSaving && disabledReason && (
            <Text fontSize="12px" color={LINEAR.danger}>
              {disabledReason}
            </Text>
          )}
          <Button
            variant="ghost"
            colorPalette="red"
            disabled={isSaving || readyCount === 0}
            onClick={onClear}
          >
            Очистить всё
          </Button>
          <Button
            backgroundColor={LINEAR.accent}
            color="white"
            _hover={{ backgroundColor: LINEAR.accentHover }}
            disabled={!canSave || isSaving}
            loading={isSaving}
            onClick={onSave}
            title={!canSave && !isSaving ? disabledReason : undefined}
          >
            <Save size={16} />
            Сохранить ({readyCount})
          </Button>
        </HStack>
      </HStack>
    </Box>
  );
}
