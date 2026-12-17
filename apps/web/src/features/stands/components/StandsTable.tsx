import { Box, Card, HStack, Table, Text } from "@chakra-ui/react";
import type { StandWithOccupancy } from "@/lib/api/stands";
import { StandRow } from "./StandRow";

interface StandsTableProps {
  stands: StandWithOccupancy[];
  total: number;
  matchLabels: Map<string, string>;
  emptyMessage: string;
  onOpenContent: (stand: StandWithOccupancy) => void;
  onLocationChanged: () => void;
  onStorageChanged: () => void;
}

export function StandsTable({
  stands,
  total,
  matchLabels,
  emptyMessage,
  onOpenContent,
  onLocationChanged,
  onStorageChanged,
}: StandsTableProps) {
  return (
    <Card.Root
      width="full"
      maxWidth="100%"
      minWidth="0"
      overflow="hidden"
      backgroundColor="#FFFFFF"
      borderColor="#D8E3EA"
      borderWidth="1px"
      borderRadius="lg"
      boxShadow="0 8px 24px rgba(15, 23, 42, 0.06)"
    >
      <Card.Header paddingX="4" paddingY="1.5" backgroundColor="#F8FAFC">
        <HStack justify="space-between" align="center">
          <Card.Title fontSize={{ base: "lg", md: "xl" }} color="#0F172A">
            Штативы ({stands.length}
            {stands.length !== total ? ` из ${total}` : ""})
          </Card.Title>
        </HStack>
      </Card.Header>
      <Card.Body
        paddingX="3"
        paddingTop="0"
        paddingBottom="2"
        width="full"
        maxWidth="100%"
        minWidth="0"
        overflow="hidden"
      >
        {stands.length === 0 ? (
          <Box padding="8" textAlign="center">
            <Text fontSize="sm" color="#64748B">
              {emptyMessage}
            </Text>
          </Box>
        ) : (
          <Box
            width="100%"
            maxWidth="100%"
            minWidth="0"
            overflowX="auto"
            overflowY="auto"
            height={{
              base: "min(440px, 54vh)",
              md: "min(560px, calc(100vh - 325px))",
            }}
          >
            <Table.Root size="sm" minWidth="1100px" width="100%">
              <Table.Header
                backgroundColor="#F8FAFC"
                borderBottomWidth="2px"
                borderBottomColor="#D8E3EA"
                position="sticky"
                top="0"
                zIndex="1"
              >
                <Table.Row>
                  <Table.ColumnHeader
                    fontSize="sm"
                    fontWeight="700"
                    color="#475569"
                    whiteSpace="nowrap"
                  >
                    Штрихкод
                  </Table.ColumnHeader>
                  <Table.ColumnHeader
                    fontSize="sm"
                    fontWeight="700"
                    color="#475569"
                    whiteSpace="nowrap"
                  >
                    Локация
                  </Table.ColumnHeader>
                  <Table.ColumnHeader
                    fontSize="sm"
                    fontWeight="700"
                    color="#475569"
                    whiteSpace="nowrap"
                  >
                    Хранилище
                  </Table.ColumnHeader>
                  <Table.ColumnHeader
                    fontSize="sm"
                    fontWeight="700"
                    color="#475569"
                    whiteSpace="nowrap"
                  >
                    Тип / размер
                  </Table.ColumnHeader>
                  <Table.ColumnHeader
                    fontSize="sm"
                    fontWeight="700"
                    color="#475569"
                    whiteSpace="nowrap"
                  >
                    Назначение
                  </Table.ColumnHeader>
                  <Table.ColumnHeader
                    fontSize="sm"
                    fontWeight="700"
                    color="#475569"
                    whiteSpace="nowrap"
                  >
                    Заполненность
                  </Table.ColumnHeader>
                  <Table.ColumnHeader
                    fontSize="sm"
                    fontWeight="700"
                    color="#475569"
                    whiteSpace="nowrap"
                  >
                    Статус
                  </Table.ColumnHeader>
                  <Table.ColumnHeader
                    fontSize="sm"
                    fontWeight="700"
                    color="#475569"
                    textAlign="center"
                    whiteSpace="nowrap"
                  >
                    Действия
                  </Table.ColumnHeader>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {stands.map((stand) => (
                  <StandRow
                    key={stand.id}
                    stand={stand}
                    matchLabel={matchLabels.get(stand.id)}
                    onOpenContent={onOpenContent}
                    onLocationChanged={onLocationChanged}
                    onStorageChanged={onStorageChanged}
                  />
                ))}
              </Table.Body>
            </Table.Root>
          </Box>
        )}
      </Card.Body>
    </Card.Root>
  );
}
