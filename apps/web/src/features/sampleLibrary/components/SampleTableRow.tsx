import { Badge, Button, Table, HStack, Text } from "@chakra-ui/react";
import { Eye } from "lucide-react";
import type { Sample } from "@/types/sample";

interface SampleTableRowProps {
  sample: Sample;
  onViewDetails: (sample: Sample) => void;
}

export const SampleTableRow = ({
  sample,
  onViewDetails,
}: SampleTableRowProps) => {
  const getStatusColor = (status: string) => {
    switch (status) {
      case "stored":
        return "green";
      case "out of stock":
        return "red";
      case "reserved":
        return "orange";
      default:
        return "gray";
    }
  };

  const formatCoordinates = () => {
    const parts = [];

    const locationParts = [];
    locationParts.push(`рэк ${sample.rack || "?"}`);
    locationParts.push(`полка ${sample.shelf || "?"}`);
    locationParts.push(`ячейка ${sample.cell || "?"}`);
    parts.push(locationParts.join(", "));

    const standParts = [];
    standParts.push(`штатив ${sample.stand_barcode || "?"}`);
    standParts.push(`место ${sample.rack_position || "?"}`);
    parts.push(standParts.join(", "));

    return parts.join(" / ");
  };

  const isLocked = (sample as any).is_locked === true;

  return (
    <Table.Row
      backgroundColor={isLocked ? "red.50/40" : undefined}
      _hover={{ backgroundColor: isLocked ? "red.50/70" : "blue.50" }}
      transition="all 0.2s"
      borderBottomWidth="1px"
      borderBottomColor="gray.100"
      borderLeftWidth={isLocked ? "3px" : undefined}
      borderLeftColor={isLocked ? "red.400" : undefined}
    >
      <Table.Cell
        color="gray.600"
        fontSize={{ base: "xs", md: "sm" }}
        whiteSpace="nowrap"
      >
        {sample.project_name}
      </Table.Cell>
      <Table.Cell
        color={isLocked ? "red.800" : "gray.700"}
        fontWeight={isLocked ? "600" : "normal"}
        fontSize={{ base: "xs", md: "sm" }}
        whiteSpace="nowrap"
      >
        {sample.aliquot_number}
      </Table.Cell>
      <Table.Cell
        color="gray.600"
        fontSize={{ base: "xs", md: "sm" }}
        whiteSpace="nowrap"
      >
        {sample.patient_number || "-"}
      </Table.Cell>
      <Table.Cell
        color="gray.600"
        fontSize={{ base: "xs", md: "sm" }}
        whiteSpace="nowrap"
      >
        {sample.visit_number || "-"}
      </Table.Cell>
      <Table.Cell
        color="gray.600"
        fontSize={{ base: "xs", md: "sm" }}
        whiteSpace="nowrap"
      >
        {sample.lvl || "-"}
      </Table.Cell>
      <Table.Cell
        color="gray.600"
        fontSize={{ base: "xs", md: "sm" }}
        whiteSpace="nowrap"
      >
        {sample.biomaterial_type_name}
      </Table.Cell>
      <Table.Cell
        fontFamily="monospace"
        fontSize={{ base: "xs", md: "sm" }}
        color="gray.700"
        whiteSpace="nowrap"
      >
        {formatCoordinates()}
      </Table.Cell>

      <Table.Cell whiteSpace="nowrap">
        {isLocked ? (
          <HStack gap="1" title={`Причина блокировки: ${(sample as any).lock_reason || "Не указана"}`}>
            <Text fontSize="sm">🔒</Text>
            <Badge colorPalette="red" variant="solid" size="sm">
              Заблокирован
            </Badge>
          </HStack>
        ) : (
          <Badge colorPalette={getStatusColor(sample.status_name)} size="sm">
            {sample.status_name}
          </Badge>
        )}
      </Table.Cell>

      <Table.Cell
        color="gray.600"
        fontSize={{ base: "xs", md: "sm" }}
        whiteSpace="nowrap"
      >
        {sample.location_name || "-"}
      </Table.Cell>
      <Table.Cell
        color="gray.600"
        fontSize={{ base: "xs", md: "sm" }}
        whiteSpace="nowrap"
      >
        {sample.biobank_storage_name || "-"}
      </Table.Cell>
      <Table.Cell
        color="gray.600"
        fontSize={{ base: "xs", md: "sm" }}
        whiteSpace="nowrap"
      >
        {sample.purpose || "-"}
      </Table.Cell>
      <Table.Cell
        color="gray.600"
        fontSize={{ base: "xs", md: "sm" }}
        whiteSpace="nowrap"
      >
        {sample.created_at
          ? new Date(sample.created_at).toLocaleDateString("ru-RU")
          : "-"}
      </Table.Cell>
      <Table.Cell textAlign="center" whiteSpace="nowrap">
        <Button
          variant="ghost"
          size={{ base: "xs", md: "sm" }}
          colorPalette={isLocked ? "red" : "blue"}
          onClick={() => onViewDetails(sample)}
          _hover={{ backgroundColor: isLocked ? "red.100" : "blue.100" }}
        >
          <Eye size={16} />
        </Button>
      </Table.Cell>
    </Table.Row>
  );
};