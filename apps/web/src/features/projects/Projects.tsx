"use client";

import {
  Box,
  Heading,
  HStack,
  Input,
  Spinner,
  Table,
  Text,
  VStack,
} from "@chakra-ui/react";
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { type BackendProject, projectsApi } from "@/lib/api/projects";

export function Projects() {
  const { user, can } = useAuth();
  const isAdmin = can("delete");

  const [projects, setProjects] = useState<BackendProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newCampaign, setNewCampaign] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [creating, setCreating] = useState(false);

  const loadProjects = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await projectsApi.getAll({ limit: 1000 });
      setProjects(response.data);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Ошибка при загрузке проектов";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const handleCreate = async () => {
    if (!newCampaign.trim() || creating) return;
    try {
      setCreating(true);
      setError(null);
      await projectsApi.create({
        campaign: newCampaign.trim(),
        description: newDescription.trim() || undefined,
        author: user?.username,
      });
      setNewCampaign("");
      setNewDescription("");
      await loadProjects();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Ошибка при создании проекта";
      setError(message);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      setError(null);
      await projectsApi.delete(id);
      await loadProjects();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Ошибка при удалении проекта";
      setError(message);
    }
  };

  return (
    <VStack align="stretch" gap="3">
      <Heading as="h2" size="md" color="#0F172A">
        Проекты ({projects.length})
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

      {isAdmin && (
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
            <HStack gap="2" align="flex-start" wrap="wrap">
              <Box flex="1" minWidth="180px">
                <Input
                  placeholder="Название (например, CLN003)"
                  value={newCampaign}
                  onChange={(e) => setNewCampaign(e.target.value)}
                  disabled={creating}
                  size="sm"
                  backgroundColor="#F8FAFC"
                  borderColor="#D8E3EA"
                  _focus={{ borderColor: "#0F766E", boxShadow: "0 0 0 1px #0F766E" }}
                />
              </Box>
              <Box flex="2" minWidth="220px">
                <Input
                  placeholder="Описание (опционально)"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  disabled={creating}
                  size="sm"
                  backgroundColor="#F8FAFC"
                  borderColor="#D8E3EA"
                  _focus={{ borderColor: "#0F766E", boxShadow: "0 0 0 1px #0F766E" }}
                />
              </Box>
              <Button
                size="sm"
                onClick={handleCreate}
                disabled={!newCampaign.trim() || creating}
                backgroundColor="#0F766E"
                color="white"
                _hover={{ backgroundColor: "#0B5F59" }}
              >
                {creating ? "Создание..." : "Создать"}
              </Button>
            </HStack>
          </VStack>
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
                Описание
              </Table.ColumnHeader>
              <Table.ColumnHeader color="#475569" fontWeight="700">
                Автор
              </Table.ColumnHeader>
              <Table.ColumnHeader textAlign="center" color="#475569" fontWeight="700">
                Кол-во proto
              </Table.ColumnHeader>
              <Table.ColumnHeader color="#475569" fontWeight="700">
                Создан
              </Table.ColumnHeader>
              {isAdmin && (
                <Table.ColumnHeader width="80px" textAlign="right" color="#475569" fontWeight="700">
                  Действия
                </Table.ColumnHeader>
              )}
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {loading && (
              <Table.Row>
                <Table.Cell colSpan={isAdmin ? 6 : 5}>
                  <HStack justify="center" padding="4">
                    <Spinner size="sm" />
                    <Text fontSize="sm" color="#475569">
                      Загрузка...
                    </Text>
                  </HStack>
                </Table.Cell>
              </Table.Row>
            )}

            {!loading && projects.length === 0 && (
              <Table.Row>
                <Table.Cell colSpan={isAdmin ? 6 : 5}>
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
              projects.map((project) => (
                <Table.Row
                  key={project.id}
                  transition="background 0.15s ease, box-shadow 0.15s ease"
                  _hover={{
                    backgroundColor: "#ECFDF5",
                    boxShadow: "inset 3px 0 0 #0F766E",
                  }}
                >
                  <Table.Cell fontWeight="700" color="#0F172A">
                    {project.campaign}
                  </Table.Cell>
                  <Table.Cell color="#475569">
                    {project.description ?? "—"}
                  </Table.Cell>
                  <Table.Cell color="#475569">
                    {project.author ?? "—"}
                  </Table.Cell>
                  <Table.Cell textAlign="center" fontWeight="700" color="#0F766E">
                    {project.proto_count}
                  </Table.Cell>
                  <Table.Cell color="#64748B" fontSize="xs">
                    {new Date(project.created_at).toLocaleDateString("ru-RU")}
                  </Table.Cell>
                  {isAdmin && (
                    <Table.Cell textAlign="right">
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => handleDelete(project.id)}
                        color="#DC2626"
                        _hover={{ backgroundColor: "#FEE2E2" }}
                        aria-label="Удалить"
                        title="Удалить (только пустой проект)"
                      >
                        <Trash2 size={14} />
                      </Button>
                    </Table.Cell>
                  )}
                </Table.Row>
              ))}
          </Table.Body>
        </Table.Root>
      </Box>
    </VStack>
  );
}
