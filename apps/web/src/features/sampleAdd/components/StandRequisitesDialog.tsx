"use client";

import { Dialog, HStack, Text } from "@chakra-ui/react";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { BiobankStorage } from "@/lib/api/biobank_storages";
import type { BackendLocation } from "@/lib/api/locations";
import type { SaveStandRequisitesResult, StandRequisitesValue } from "../hooks/useStandRequisites";
import { LINEAR } from "../lib/tokens";
import { BatchRequisitesSection } from "./BatchRequisitesSection";

const SAVED_CONFIRMATION_DELAY_MS = 500;

interface StandRequisitesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: StandRequisitesValue;
  saving: boolean;
  suggestions: { racks: string[]; shelves: string[]; cells: string[] };
  locations: BackendLocation[];
  storages: BiobankStorage[];
  onSave: (next: StandRequisitesValue) => Promise<SaveStandRequisitesResult>;
}

export function StandRequisitesDialog({
  open,
  onOpenChange,
  value,
  saving,
  suggestions,
  locations,
  storages,
  onSave,
}: StandRequisitesDialogProps) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(value);
      setError(null);
      setSaved(false);
    }
  }, [open, value]);

  const handleSave = async () => {
    setError(null);
    const result = await onSave(draft);
    if (result.ok) {
      setSaved(true);
      setTimeout(() => onOpenChange(false), SAVED_CONFIRMATION_DELAY_MS);
    } else {
      setError(result.error);
    }
  };

  const fieldsDisabled = saving || saved;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(details) => {
        if (fieldsDisabled) return;
        onOpenChange(details.open);
      }}
      placement="center"
      size="md"
    >
      <Dialog.Backdrop />
      <Dialog.Positioner>
        <Dialog.Content maxW="480px" width="95vw">
          <Dialog.Header>
            <Dialog.Title>Место хранения штатива</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>
            <BatchRequisitesSection
              value={draft}
              suggestions={suggestions}
              locations={locations}
              storages={storages}
              onChange={setDraft}
              disabled={fieldsDisabled}
            />
            {error && (
              <Text fontSize="12px" color={LINEAR.danger} marginTop="3">
                {error}
              </Text>
            )}
            {saved && (
              <HStack gap="2" marginTop="3" color={LINEAR.accent}>
                <Check size={16} />
                <Text fontSize="12px">Сохранено</Text>
              </HStack>
            )}
          </Dialog.Body>
          <Dialog.Footer>
            <HStack gap="3">
              <Button
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={fieldsDisabled}
              >
                Отмена
              </Button>
              <Button
                backgroundColor={LINEAR.accent}
                color="white"
                _hover={{ backgroundColor: LINEAR.accentHover }}
                loading={saving}
                disabled={fieldsDisabled}
                onClick={handleSave}
              >
                Сохранить
              </Button>
            </HStack>
          </Dialog.Footer>
          <Dialog.CloseTrigger />
        </Dialog.Content>
      </Dialog.Positioner>
    </Dialog.Root>
  );
}
