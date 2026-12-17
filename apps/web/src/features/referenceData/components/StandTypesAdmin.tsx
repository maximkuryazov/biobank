"use client";

import {
  Box,
  Dialog,
  Field,
  HStack,
  Input,
  Spinner,
  Table,
  Text,
  VStack,
} from "@chakra-ui/react";
import { Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { toaster } from "@/components/ui/toaster";
import { useAuth } from "@/contexts/AuthContext";
import { useReferenceData } from "@/contexts/ReferenceDataContext";
import { type BackendStandType, standTypesApi } from "@/lib/api/standTypes";

interface FormState {
  name: string;
  manufacturer: string;
  rows: string;
  columns: string;
  notes: string;
}

const EMPTY_FORM: FormState = {
  name: "",
  manufacturer: "",
  rows: "9",
  columns: "9",
  notes: "",
};

export function StandTypesAdmin() {
  const { can } = useAuth();
  const canManage = can("manage_refs");
  const { reload } = useReferenceData();

  const [items, setItems] = useState<BackendStandType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await standTypesApi.getAll();
      setItems(Array.isArray(data) ? data : []);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Не удалось загрузить типы штативов";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (item: BackendStandType) => {
    setEditingId(item.id);
    setForm({
      name: item.name,
      manufacturer: item.manufacturer ?? "",
      rows: String(item.rows),
      columns: String(item.columns),
      notes: item.notes ?? "",
    });
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    if (submitting) return;
    const name = form.name.trim();
    const rows = Number(form.rows);
    const columns = Number(form.columns);
    if (!name) {
      toaster.create({
        title: "Заполните название",
        type: "error",
      });
      return;
    }
    if (!Number.isInteger(rows) || rows <= 0) {
      toaster.create({
        title: "Ряды — целое число больше 0",
        type: "error",
      });
      return;
    }
    if (!Number.isInteger(columns) || columns <= 0) {
      toaster.create({
        title: "Колонки — целое число больше 0",
        type: "error",
      });
      return;
    }
    setSubmitting(true);
    try {
      const manufacturer = form.manufacturer.trim();
      const notes = form.notes.trim();
      if (editingId) {
        await standTypesApi.update(editingId, {
          name,
          manufacturer: manufacturer || undefined,
          rows,
          columns,
          notes: notes || undefined,
        });
        toaster.create({ title: "Тип штатива обновлён", type: "success" });
      } else {
        await standTypesApi.create({
          name,
          manufacturer: manufacturer || undefined,
          rows,
          columns,
          notes: notes || undefined,
        });
        toaster.create({ title: "Тип штатива создан", type: "success" });
      }
      setDialogOpen(false);
      await reload();
      await fetchItems();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Ошибка сохранения";
      toaster.create({
        title: "Не удалось сохранить тип штатива",
        description: message,
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (deletingId) return;
    if (!window.confirm(`Удалить тип штатива "${name}"?`)) return;
    setDeletingId(id);
    try {
      await standTypesApi.delete(id);
      toaster.create({ title: "Тип штатива удалён", type: "success" });
      await reload();
      await fetchItems();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Ошибка удаления";
      toaster.create({
        title: "Не удалось удалить тип штатива",
        description: message,
        type: "error",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <VStack align="stretch" gap="3">
      <HStack justify="space-between" align="center">
        <Text fontSize="lg" fontWeight="700" color="#0F172A">
          Типы штативов ({items.length})
        </Text>
        <Button
          backgroundColor="#0F766E"
          color="white"
          _hover={{ backgroundColor: "#0B5F59" }}
          size="sm"
          onClick={openCreate}
          disabled={!canManage}
        >
          + Создать тип
        </Button>
      </HStack>

      {!canManage && (
        <Text fontSize="xs" color="#64748B">
          Управление справочниками доступно только администратору
        </Text>
      )}

      {error && (
        <Box
          padding="3"
          backgroundColor="#FEF2F2"
          borderRadius="md"
          borderWidth="1px"
          borderColor="#FECACA"
          color="#991B1B"
        >
          {error}
        </Box>
      )}

      <Box
        borderWidth="1px"
        borderColor="#D8E3EA"
        borderRadius="lg"
        overflow="hidden"
        backgroundColor="white"
        boxShadow="0 8px 24px rgba(15, 23, 42, 0.04)"
      >
        <Table.Root size="sm">
          <Table.Header>
            <Table.Row backgroundColor="#F8FAFC">
              <Table.ColumnHeader color="#475569" fontWeight="700">
                Название
              </Table.ColumnHeader>
              <Table.ColumnHeader color="#475569" fontWeight="700">
                Производитель
              </Table.ColumnHeader>
              <Table.ColumnHeader color="#475569" fontWeight="700">
                Ряды × Колонки
              </Table.ColumnHeader>
              <Table.ColumnHeader color="#475569" fontWeight="700">
                Заметки
              </Table.ColumnHeader>
              <Table.ColumnHeader width="120px" textAlign="right" color="#475569" fontWeight="700">
                Действия
              </Table.ColumnHeader>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {loading && (
              <Table.Row>
                <Table.Cell colSpan={5}>
                  <HStack justify="center" padding="4">
                    <Spinner size="sm" />
                    <Text color="#475569">Загрузка…</Text>
                  </HStack>
                </Table.Cell>
              </Table.Row>
            )}
            {!loading && items.length === 0 && (
              <Table.Row>
                <Table.Cell colSpan={5}>
                  <Text textAlign="center" color="#64748B" padding="4">
                    Типов штативов нет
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
                    {item.manufacturer ?? "—"}
                  </Table.Cell>
                  <Table.Cell color="#0F766E" fontWeight="700">
                    {item.rows} × {item.columns}
                  </Table.Cell>
                  <Table.Cell color="#475569">{item.notes ?? "—"}</Table.Cell>
                  <Table.Cell textAlign="right">
                    <HStack gap="1" justify="flex-end">
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => openEdit(item)}
                        disabled={!canManage}
                        aria-label="Редактировать"
                      >
                        <Pencil size={14} />
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        color="red.600"
                        _hover={{ backgroundColor: "#FEE2E2" }}
                        onClick={() => handleDelete(item.id, item.name)}
                        disabled={!canManage || deletingId === item.id}
                        aria-label="Удалить"
                      >
                        <Trash2 size={14} />
                      </Button>
                    </HStack>
                  </Table.Cell>
                </Table.Row>
              ))}
          </Table.Body>
        </Table.Root>
      </Box>

      <Dialog.Root
        open={dialogOpen}
        onOpenChange={(details) => {
          if (!details.open) setDialogOpen(false);
        }}
        placement="center"
        size="md"
      >
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content
            maxW="500px"
            width="95vw"
            borderRadius="xl"
            borderWidth="1px"
            borderColor="#D8E3EA"
            boxShadow="0 24px 80px rgba(15, 23, 42, 0.22)"
          >
            <Dialog.Header>
              <Dialog.Title color="#0F172A">
                {editingId ? "Редактировать тип штатива" : "Новый тип штатива"}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <VStack gap="3" align="stretch">
                <Field.Root>
                  <Field.Label>Название *</Field.Label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Например: Matrix 96 1.4 мл"
                    backgroundColor="#F8FAFC"
                    borderColor="#D8E3EA"
                    _focus={{ borderColor: "#0F766E", boxShadow: "0 0 0 1px #0F766E" }}
                  />
                </Field.Root>
                <Field.Root>
                  <Field.Label>Производитель</Field.Label>
                  <Input
                    value={form.manufacturer}
                    onChange={(e) =>
                      setForm({ ...form, manufacturer: e.target.value })
                    }
                    placeholder="Например: Thermo"
                    backgroundColor="#F8FAFC"
                    borderColor="#D8E3EA"
                    _focus={{ borderColor: "#0F766E", boxShadow: "0 0 0 1px #0F766E" }}
                  />
                </Field.Root>
                <HStack gap="3">
                  <Field.Root>
                    <Field.Label>Ряды *</Field.Label>
                    <Input
                      type="number"
                      min="1"
                      value={form.rows}
                      onChange={(e) =>
                        setForm({ ...form, rows: e.target.value })
                      }
                      backgroundColor="#F8FAFC"
                      borderColor="#D8E3EA"
                      _focus={{ borderColor: "#0F766E", boxShadow: "0 0 0 1px #0F766E" }}
                    />
                  </Field.Root>
                  <Field.Root>
                    <Field.Label>Колонки *</Field.Label>
                    <Input
                      type="number"
                      min="1"
                      value={form.columns}
                      onChange={(e) =>
                        setForm({ ...form, columns: e.target.value })
                      }
                      backgroundColor="#F8FAFC"
                      borderColor="#D8E3EA"
                      _focus={{ borderColor: "#0F766E", boxShadow: "0 0 0 1px #0F766E" }}
                    />
                  </Field.Root>
                </HStack>
                <Field.Root>
                  <Field.Label>Заметки</Field.Label>
                  <Input
                    value={form.notes}
                    onChange={(e) =>
                      setForm({ ...form, notes: e.target.value })
                    }
                    backgroundColor="#F8FAFC"
                    borderColor="#D8E3EA"
                    _focus={{ borderColor: "#0F766E", boxShadow: "0 0 0 1px #0F766E" }}
                  />
                </Field.Root>
              </VStack>
            </Dialog.Body>
            <Dialog.Footer>
              <HStack gap="3">
                <Button
                  variant="outline"
                  onClick={() => setDialogOpen(false)}
                  disabled={submitting}
                >
                  Отмена
                </Button>
                <Button
                  backgroundColor="#0F766E"
                  color="white"
                  _hover={{ backgroundColor: "#0B5F59" }}
                  onClick={handleSubmit}
                  loading={submitting}
                  disabled={submitting || !canManage}
                >
                  {editingId ? "Сохранить" : "Создать"}
                </Button>
              </HStack>
            </Dialog.Footer>
            <Dialog.CloseTrigger />
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>
    </VStack>
  );
}
