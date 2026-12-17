import { Badge, NativeSelect, Table, Text } from "@chakra-ui/react";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useReferenceData } from "@/contexts/ReferenceDataContext";
import type { StandWithOccupancy } from "@/lib/api/stands";
import { useAssignLocation } from "../hooks/useAssignLocation";
import { useAssignStorage } from "../hooks/useAssignStorage";
import { FillBar } from "./FillBar";

const STATUS_LABELS: Record<StandWithOccupancy["stand_status"], string> = {
  filling: "Заполняется",
  full: "Заполнен",
  sealed: "Опечатан",
};

interface StandRowProps {
  stand: StandWithOccupancy;
  matchLabel?: string;
  onOpenContent: (stand: StandWithOccupancy) => void;
  onLocationChanged: () => void;
  onStorageChanged: () => void;
}

export function StandRow({
  stand,
  matchLabel,
  onOpenContent,
  onLocationChanged,
  onStorageChanged,
}: StandRowProps) {
  const { can } = useAuth();
  const { locations, biobankStorages } = useReferenceData();
  const { assignLocation, saving: savingLocation } =
    useAssignLocation(onLocationChanged);
  const { assignStorage, saving: savingStorage } =
    useAssignStorage(onStorageChanged);

  const sizeLabel =
    stand.rows && stand.columns ? `${stand.rows}×${stand.columns}` : "—";

  return (
    <Table.Row>
      <Table.Cell fontFamily="mono" fontWeight="600">
        {stand.barcode}
        {matchLabel && (
          <Badge ml="2" colorPalette="teal" variant="outline" fontSize="10px">
            {matchLabel}
          </Badge>
        )}
      </Table.Cell>
      <Table.Cell onClick={(e) => e.stopPropagation()}>
        {can("write") ? (
          <NativeSelect.Root
            width="full"
            maxWidth="180px"
            disabled={savingLocation}
          >
            <NativeSelect.Field
              width="full"
              value={stand.location_id ?? ""}
              onChange={(e) =>
                assignLocation(stand.id, e.target.value || null)
              }
              borderWidth="1px"
              borderColor="#D8E3EA"
              borderRadius="md"
              fontSize="sm"
              height="32px"
              paddingX="2"
              backgroundColor="white"
              _focus={{
                borderColor: "#0F766E",
                boxShadow: "0 0 0 1px #0F766E",
              }}
              _hover={{ borderColor: "#94A3B8" }}
            >
              <option value="">— не размещён —</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </NativeSelect.Field>
          </NativeSelect.Root>
        ) : (
          stand.location_name ?? "—"
        )}
      </Table.Cell>
      <Table.Cell onClick={(e) => e.stopPropagation()}>
        {can("write") ? (
          <NativeSelect.Root
            width="full"
            maxWidth="180px"
            disabled={savingStorage}
          >
            <NativeSelect.Field
              width="full"
              value={stand.biobank_storage_id ?? ""}
              onChange={(e) =>
                assignStorage(stand.id, e.target.value || null)
              }
              borderWidth="1px"
              borderColor="#D8E3EA"
              borderRadius="md"
              fontSize="sm"
              height="32px"
              paddingX="2"
              backgroundColor="white"
              _focus={{
                borderColor: "#0F766E",
                boxShadow: "0 0 0 1px #0F766E",
              }}
              _hover={{ borderColor: "#94A3B8" }}
            >
              <option value="">— не размещён —</option>
              {biobankStorages.map((storage) => (
                <option key={storage.id} value={storage.id}>
                  {storage.name}
                </option>
              ))}
            </NativeSelect.Field>
          </NativeSelect.Root>
        ) : (
          stand.biobank_storage_name ?? "—"
        )}
      </Table.Cell>
      <Table.Cell>
        <Text fontSize="sm">{stand.stand_type_name ?? "—"}</Text>
        <Text fontSize="xs" color="#94A3B8">
          {sizeLabel}
        </Text>
      </Table.Cell>
      <Table.Cell>{stand.purpose ?? "—"}</Table.Cell>
      <Table.Cell>
        <FillBar
          occupied={stand.occupied}
          capacity={stand.capacity}
          occupancyPct={stand.occupancy_pct}
        />
      </Table.Cell>
      <Table.Cell>
        <Badge
          colorPalette={
            stand.stand_status === "sealed"
              ? "gray"
              : stand.stand_status === "full"
                ? "orange"
                : "teal"
          }
          variant="subtle"
        >
          {STATUS_LABELS[stand.stand_status]}
        </Badge>
      </Table.Cell>
      <Table.Cell textAlign="center">
        <Button size="xs" variant="outline" onClick={() => onOpenContent(stand)}>
          <Eye size={14} />
          Открыть
        </Button>
      </Table.Cell>
    </Table.Row>
  );
}
