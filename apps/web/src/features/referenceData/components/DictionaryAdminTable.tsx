"use client";

import {
  Box,
  Heading,
  HStack,
  Spinner,
  Table,
  Text,
  VStack,
} from "@chakra-ui/react";
import { Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";

export interface DictionaryItem {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
}

interface DictionaryAdminTableProps<T extends DictionaryItem> {
  title: string;
  items: T[];
  loading: boolean;
  error: string | null;
  onCreate: (name: string, description: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  extraColumns?: { header: string; cell: (item: T) => ReactNode }[];
  extraCreateFields?: ReactNode;
}

export function DictionaryAdminTable<T extends DictionaryItem>({
  title,
  items,
  loading,
  error,
  onCreate,
  onDelete,
  extraColumns,
  extraCreateFields,
}: DictionaryAdminTableProps<T>) {
  const { can } = useAuth();
  const canManage = can("manage_refs");

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onCreate(name.trim(), description.trim());
      setName("");
      setDescription("");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (deletingId) return;
    if (!window.confirm("Удалить запись?")) return;
    setDeletingId(id);
    try {
      await onDelete(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <VStack align="stretch" gap="3" minWidth="0">
      <Heading as="h2" size="md" color="#0F172A">
        {title}
      </Heading>

      {error && (
        <Box
          padding="3"
          backgroundColor="#FEF2F2"
          borderRadius="md"
          borderWidth="1px"
          borderColor="#FECACA"
        >
          <Text color="#991B1B" fontSize="sm">
            {error}
          </Text>
        </Box>
      )}

      <Box
        borderWidth="1px"
        borderColor="#D8E3EA"
        borderRadius="lg"
        padding="4"
        backgroundColor="white"
        boxShadow="0 8px 24px rgba(15, 23, 42, 0.04)"
      >
        <VStack align="stretch" gap="3">
          <Text fontSize="sm" fontWeight="700" color="#0F766E">
            Добавить новую запись
          </Text>
          <HStack gap="3" align="flex-start" wrap="wrap">
            <Box flex="1" minWidth="180px">
              <Input
                placeholder="Название"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!canManage || submitting}
                size="sm"
                backgroundColor="#F8FAFC"
                borderColor="#D8E3EA"
                _focus={{ borderColor: "#0F766E", boxShadow: "0 0 0 1px #0F766E" }}
              />
            </Box>
            <Box flex="2" minWidth="220px">
              <Input
                placeholder="Описание (опционально)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={!canManage || submitting}
                size="sm"
                backgroundColor="#F8FAFC"
                borderColor="#D8E3EA"
                _focus={{ borderColor: "#0F766E", boxShadow: "0 0 0 1px #0F766E" }}
              />
            </Box>
            {extraCreateFields}
            <Button
              size="sm"
              onClick={handleCreate}
              disabled={!canManage || !name.trim() || submitting}
              backgroundColor="#0F766E"
              color="white"
              _hover={{ backgroundColor: "#0B5F59" }}
            >
              {submitting ? "Создание..." : "Создать"}
            </Button>
          </HStack>
          {!canManage && (
            <Text fontSize="xs" color="#64748B">
              Управление справочниками доступно только администратору
            </Text>
          )}
        </VStack>
      </Box>

      <Box
        borderWidth="1px"
        borderColor="#D8E3EA"
        borderRadius="lg"
        overflow="hidden"
        backgroundColor="white"
        boxShadow="0 8px 24px rgba(15, 23, 42, 0.04)"
      >
        <Box maxHeight="min(430px, calc(100vh - 390px))" overflowY="auto">
          <Table.Root size="sm">
          <Table.Header>
            <Table.Row backgroundColor="#F8FAFC">
              <Table.ColumnHeader color="#475569" fontWeight="700">
                Название
              </Table.ColumnHeader>
              <Table.ColumnHeader color="#475569" fontWeight="700">
                Описание
              </Table.ColumnHeader>
              {extraColumns?.map((col) => (
                <Table.ColumnHeader key={col.header} color="#475569" fontWeight="700">
                  {col.header}
                </Table.ColumnHeader>
              ))}
              <Table.ColumnHeader color="#475569" fontWeight="700">
                Создан
              </Table.ColumnHeader>
              <Table.ColumnHeader width="80px" textAlign="right" color="#475569" fontWeight="700">
                Действия
              </Table.ColumnHeader>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {loading && (
              <Table.Row>
                <Table.Cell colSpan={4 + (extraColumns?.length ?? 0)}>
                  <HStack justify="center" padding="4">
                    <Spinner size="sm" />
                    <Text fontSize="sm" color="#475569">
                      Загрузка...
                    </Text>
                  </HStack>
                </Table.Cell>
              </Table.Row>
            )}

            {!loading && items.length === 0 && (
              <Table.Row>
                <Table.Cell colSpan={4 + (extraColumns?.length ?? 0)}>
                  <Text
                    fontSize="sm"
                    color="#64748B"
                    textAlign="center"
                    padding="4"
                  >
                    Нет записей
                  </Text>
                </Table.Cell>
              </Table.Row>
            )}

            {!loading &&
              items.map((item) => (
                <Table.Row
                  key={item.id}
                  transition="background 0.15s ease, box-shadow 0.15s ease"
                  _hover={{
                    backgroundColor: "#ECFDF5",
                    boxShadow: "inset 3px 0 0 #0F766E",
                  }}
                >
                  <Table.Cell fontWeight="700" color="#0F172A">
                    {item.name}
                  </Table.Cell>
                  <Table.Cell color="#475569">
                    {item.description ?? "—"}
                  </Table.Cell>
                  {extraColumns?.map((col) => (
                    <Table.Cell key={col.header}>{col.cell(item)}</Table.Cell>
                  ))}
                  <Table.Cell color="#64748B" fontSize="xs">
                    {new Date(item.created_at).toLocaleDateString("ru-RU")}
                  </Table.Cell>
                  <Table.Cell textAlign="right">
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => handleDelete(item.id)}
                      disabled={!canManage || deletingId === item.id}
                      color="red.600"
                      _hover={{ backgroundColor: "#FEE2E2" }}
                      aria-label="Удалить"
                    >
                      <Trash2 size={14} />
                    </Button>
                  </Table.Cell>
                </Table.Row>
              ))}
          </Table.Body>
          </Table.Root>
        </Box>
      </Box>
    </VStack>
  );
}
