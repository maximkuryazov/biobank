"use client";

import {
  Badge,
  Box,
  HStack,
  Spinner,
  Table,
  Text,
  VStack,
} from "@chakra-ui/react";
import { ChevronLeft, ChevronRight, Shield, User } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { type ActionLog, profileApi } from "@/lib/api/profile";
import { formatDateTime } from "@/utils/sampleUtils";

const ACTION_LABELS: Record<string, string> = {
  login: "Вход",
  logout: "Выход",
  create: "Создание",
  update: "Изменение",
  delete: "Удаление",
  view: "Просмотр",
  project_created: "Создан проект",
  sample_created: "Создана аликвота",
  sample_location_changed: "Изменено расположение",
  sample_deleted: "Удалена аликвота",
  sample_transferred: "Передана аликвота",
  sample_updated: "Образец изменен",
};

const ENTITY_LABELS: Record<string, string> = {
  user: "Пользователь",
  sample: "Образец",
  project: "Проект",
  stand: "Штатив",
  transfer: "Передача",
};

const ROLE_LABELS: Record<string, string> = {
  admin: "Администратор",
  laborant: "Лаборант",
  monitor: "Наблюдатель",
};

const ROLE_STYLES: Record<
  string,
  { backgroundColor: string; borderColor: string; color: string }
> = {
  admin: {
    backgroundColor: "#FEE2E2",
    borderColor: "#FECACA",
    color: "#991B1B",
  },
  laborant: {
    backgroundColor: "#E0F2FE",
    borderColor: "#BAE6FD",
    color: "#075985",
  },
  monitor: {
    backgroundColor: "#F1F5F9",
    borderColor: "#CBD5E1",
    color: "#475569",
  },
};

const ACTION_STYLES: Record<
  string,
  { backgroundColor: string; borderColor: string; color: string }
> = {
  sample_updated: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
    color: "#047857",
  },
  sample_created: {
    backgroundColor: "#E0F2FE",
    borderColor: "#BAE6FD",
    color: "#075985",
  },
  sample_deleted: {
    backgroundColor: "#FEE2E2",
    borderColor: "#FECACA",
    color: "#991B1B",
  },
};

const defaultBadgeStyle = {
  backgroundColor: "#F1F5F9",
  borderColor: "#CBD5E1",
  color: "#475569",
};

const getEntityLabel = (action: ActionLog): string => {
  const details = action.details as Record<string, unknown> | null;
  if (!details) return "—";

  if (details.aliquot_number) return String(details.aliquot_number);
  if (details.campaign) return String(details.campaign);

  return "—";
};

export function Profile() {
  const { user } = useAuth();
  const [actions, setActions] = useState<ActionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  useEffect(() => {
    const loadActions = async () => {
      setLoading(true);
      try {
        const response = await profileApi.getActions({
          limit: pageSize,
          offset: (page - 1) * pageSize,
        });
        setActions(response.data);
        setTotal(response.total);
      } catch (error) {
        console.error("Failed to load actions:", error);
      } finally {
        setLoading(false);
      }
    };

    loadActions();
  }, [page]);

  const totalPages = Math.ceil(total / pageSize);
  const roleLabel = user?.role ? ROLE_LABELS[user.role] || user.role : "";
  const roleStyle = user?.role
    ? ROLE_STYLES[user.role] || defaultBadgeStyle
    : defaultBadgeStyle;

  return (
    <VStack gap="3" width="full" maxWidth="100%" align="start">
      <Box
        width="full"
        backgroundColor="#FFFFFF"
        borderColor="#D8E3EA"
        borderRadius="md"
        borderWidth="1px"
        boxShadow="0 8px 24px rgba(15, 23, 42, 0.06)"
        p="4"
      >
        <HStack gap="3" align="center">
          <Box
            p="2.5"
            backgroundColor="#E0F2FE"
            borderColor="#BAE6FD"
            borderRadius="md"
            borderWidth="1px"
            color="#075985"
          >
            <User size={24} />
          </Box>
          <VStack align="start" gap="1">
            <Text fontWeight="700" fontSize="xl" color="#0F172A">
              {user?.username}
            </Text>
            <HStack gap="2">
              <Shield size={14} color="#64748B" />
              <Badge {...roleStyle} borderWidth="1px" size="sm">
                {roleLabel}
              </Badge>
            </HStack>
          </VStack>
        </HStack>
      </Box>

      <Box
        width="full"
        backgroundColor="#FFFFFF"
        borderColor="#D8E3EA"
        borderRadius="md"
        borderWidth="1px"
        boxShadow="0 8px 24px rgba(15, 23, 42, 0.06)"
        overflow="hidden"
      >
        <HStack
          justify="space-between"
          align="center"
          backgroundColor="#F8FAFC"
          px="4"
          py="2.5"
        >
          <Text fontWeight="700" fontSize="xl" color="#0F172A">
            История действий
          </Text>
          <Badge
            backgroundColor="#E0F2FE"
            borderColor="#BAE6FD"
            borderWidth="1px"
            color="#075985"
          >
            {total} записей
          </Badge>
        </HStack>

        <Box px="3" pb="3">
          {loading ? (
            <VStack py="8">
              <Spinner size="lg" color="#0F766E" />
              <Text color="#64748B">Загрузка...</Text>
            </VStack>
          ) : actions.length === 0 ? (
            <Text color="#64748B" textAlign="center" py="8">
              Нет записей
            </Text>
          ) : (
            <>
              <Box
                data-testid="profile-actions-table-scroll"
                overflowX="auto"
                overflowY="auto"
                height="min(505px, calc(100vh - 330px))"
              >
                <Table.Root size="sm" minWidth="900px">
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
                        paddingY="2"
                        color="#475569"
                        fontWeight="700"
                        whiteSpace="nowrap"
                      >
                        Дата
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="2"
                        color="#475569"
                        fontWeight="700"
                        whiteSpace="nowrap"
                      >
                        Действие
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="2"
                        color="#475569"
                        fontWeight="700"
                        whiteSpace="nowrap"
                      >
                        Объект
                      </Table.ColumnHeader>
                      <Table.ColumnHeader
                        paddingY="2"
                        color="#475569"
                        fontWeight="700"
                        whiteSpace="nowrap"
                      >
                        Штрихкод / Название
                      </Table.ColumnHeader>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {actions.map((action) => {
                      const actionStyle =
                        ACTION_STYLES[action.action] || defaultBadgeStyle;
                      return (
                        <Table.Row
                          key={action.id}
                          backgroundColor="#FFFFFF"
                          _even={{ backgroundColor: "#F8FAFC" }}
                          _hover={{
                            backgroundColor: "#ECFDF5",
                            boxShadow: "inset 3px 0 0 #0F766E",
                          }}
                          borderBottomWidth="1px"
                          borderBottomColor="#E2E8F0"
                        >
                          <Table.Cell
                            paddingY="2"
                            color="#475569"
                            whiteSpace="nowrap"
                          >
                            {formatDateTime(action.created_at)}
                          </Table.Cell>
                          <Table.Cell paddingY="2" whiteSpace="nowrap">
                            <Badge
                              {...actionStyle}
                              borderWidth="1px"
                              size="sm"
                            >
                              {ACTION_LABELS[action.action] || action.action}
                            </Badge>
                          </Table.Cell>
                          <Table.Cell
                            paddingY="2"
                            color="#0F172A"
                            fontWeight="600"
                            whiteSpace="nowrap"
                          >
                            {ENTITY_LABELS[action.entity_type] ||
                              action.entity_type}
                          </Table.Cell>
                          <Table.Cell paddingY="2">
                            <Text
                              fontSize="sm"
                              color="#475569"
                              overflowWrap="anywhere"
                            >
                              {getEntityLabel(action)}
                            </Text>
                          </Table.Cell>
                        </Table.Row>
                      );
                    })}
                  </Table.Body>
                </Table.Root>
              </Box>

              <HStack
                justify="space-between"
                mt="2"
                pt="2"
                borderTopWidth="1px"
                borderTopColor="#D8E3EA"
              >
                <Text fontSize="sm" color="#475569">
                  Страница {page} из {totalPages || 1}
                </Text>
                <HStack gap="2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                  >
                    <ChevronLeft size={16} />
                    Предыдущая
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                  >
                    Следующая
                    <ChevronRight size={16} />
                  </Button>
                </HStack>
              </HStack>
            </>
          )}
        </Box>
      </Box>
    </VStack>
  );
}
