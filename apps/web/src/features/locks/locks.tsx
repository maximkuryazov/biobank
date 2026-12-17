"use client";

import {
  Box,
  Button,
  Card,
  Input,
  Table,
  Text,
  VStack,
  HStack,
  Badge,
  IconButton,
  Spinner,
} from "@chakra-ui/react";
import { ShieldBan, Calendar, User, FileText, Trash2, Folder } from "lucide-react";
import { useEffect, useState, useCallback } from "react";
import { formatDateTime } from "@/utils/sampleUtils";
import { useAuth } from "@/contexts/AuthContext";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export interface LockItem {
  aliquot_number: string;
  id: string;
  locked_by: string;
  reason: string;
  sample_id: string | null;
  project_id: string | null;
  project_name: string | null;
  patient_number: string | null;
  biomaterial_type_id: string | null;
  created_at: string;
}

interface SampleFoundInfo {
  id: string;
  aliquot_number: string;
  project_id: string;
  project_name: string | null;
  biomaterial_type_id: string | null;
  biomaterial_name: string | null;
  location_id: string | null;
  location_name: string | null;
  patient_number: string | null;
  visit_number: string | null;
  lvl: string | number | null;
  rack_position: string | number | null;
  isLocked: boolean;
  lockReason: string | null;
  lockedBy: string | null;
}

export interface LogDetails {
  reason?: string;
  lock_reason?: string;
  unlock_reason?: string;
}

export interface AuditLogItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: LogDetails;
  created_at: string;
}

export const locksApi = {

  getLogs: async (page: number = 1, limit: number = 10) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;

    const response = await fetch(`${API_BASE_URL}/locks/logs?page=${page}&limit=${limit}`, {
      method: "GET",
      headers: {
        ...(token ? { "Authorization": `Bearer ${token}` } : {}),
      }
    });
    if (!response.ok) throw new Error("Failed to fetch logs");

    const totalCountHeader = response.headers.get("X-Total-Count");
    const totalCount = totalCountHeader ? parseInt(totalCountHeader, 10) : 0;

    const data = await response.json();
    return { data, totalCount };
  },

  create: async (data: {
    reason: string;
    sample_id?: string | null;
    sample_ids?: string[];
    patient_number?: string | null;
    patient_numbers?: string[];
    project_campaigns?: string[];
  }) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;

    const response = await fetch(`${API_BASE_URL}/locks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { "Authorization": `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || "Failed to create lock");
    }
    return response.json();
  },

  getAll: async (page: number = 1, limit: number = 10) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;

    const response = await fetch(`${API_BASE_URL}/locks?page=${page}&limit=${limit}`, {
      method: "GET",
      headers: {
        ...(token ? { "Authorization": `Bearer ${token}` } : {}),
      }
    });
    if (!response.ok) throw new Error("Failed to fetch locks");

    const totalCountHeader = response.headers.get("X-Total-Count");
    const totalCount = totalCountHeader ? parseInt(totalCountHeader, 10) : 0;

    const data = await response.json();
    return { data, totalCount };
  },
  
  delete: async (payload: {
    ids?: string[];
    aliquot_numbers?: string[];
    patient_numbers?: string[];
    project_campaigns?: string[];
    reason: string;
  }) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
    const response = await fetch(`${API_BASE_URL}/locks`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { "Authorization": `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || "Не удалось снять блокировку");
    }
    const result = await response.json();
    return result.count;
  }
};

export const BlocksPage = () => {

  const { user } = useAuth();
  
  const [activeTab, setActiveTab] = useState<"active" | "audit">("active");
  const [locks, setLocks] = useState<LockItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const [searchType, setSearchType] = useState<"barcode" | "patient" | "project">("barcode");
  const [isLoading, setIsLoading] = useState(false);
  const [isTableLoading, setIsTableLoading] = useState(false);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);

  const [reason, setReason] = useState("");
  const [patientNumber, setPatientNumber] = useState("");
  const [aliquotNumber, setAliquotNumber] = useState("");
  const [projectId, setProjectId] = useState("");

  const [foundSamples, setFoundSamples] = useState<SampleFoundInfo[]>([]);
  const [selectedSampleIds, setSelectedSampleIds] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchLocks = useCallback(async () => {
    setIsTableLoading(true);
    setLoadError(null);
    try {
      const resp = await locksApi.getAll(currentPage, pageSize);
      setLocks(resp.data);
      setTotalCount(resp.totalCount);

      const maxPage = Math.max(Math.ceil(resp.totalCount / pageSize), 1);
      if (currentPage > maxPage) {
        setCurrentPage(maxPage);
      }
    } catch (err) {
      console.error("Не удалось загрузить блокировки:", err);
      setLoadError("Не удалось загрузить блокировки");
    } finally {
      setIsTableLoading(false);
    }
  }, [currentPage, pageSize]);

  const fetchAuditLogs = useCallback(async () => {
    setIsTableLoading(true);
    setLoadError(null);
    try {
      const resp = await locksApi.getLogs(currentPage, pageSize);
      setAuditLogs(resp.data);
      setTotalCount(resp.totalCount);

      const maxPage = Math.max(Math.ceil(resp.totalCount / pageSize), 1);
      if (currentPage > maxPage) {
        setCurrentPage(maxPage);
      }
    } catch (err) {
      console.error("Не удалось загрузить журнал аудита:", err);
      setLoadError("Не удалось загрузить журнал аудита");
    } finally {
      setIsTableLoading(false);
    }
  }, [currentPage, pageSize]);

  useEffect(() => {
    if (activeTab === "active") {
      fetchLocks();
    } else {
      fetchAuditLogs();
    }
  }, [activeTab, currentPage, fetchLocks, fetchAuditLogs]);

  const extractUnlockReason = (details: LogDetails) => {
    if (details.unlock_reason) return details.unlock_reason;
    if (details.reason) return details.reason;
    return "Не указана";
  };

  const extractLockReason = (details: LogDetails) => {
    if (details.lock_reason) return details.lock_reason;
    return "—";
  };

  const handleBulkUnlock = async (e: React.FormEvent) => {
    if (!reason.trim()) return;
    e.preventDefault();
    
    if (searchType === "barcode" && !aliquotNumber.trim()) return;
    if (searchType === "patient" && !patientNumber.trim()) return;
    if (searchType === "project" && !projectId.trim()) return;
    
    const isConfirmed = window.confirm(
      "Вы уверены, что хотите массово снять блокировки по всем указанным критериям?"
    );
    if (!isConfirmed) return;
    
    const unlockReason = reason.trim();
    setIsLoading(true);
    let unlockedCount = 0;
    
    try {
      if (searchType === "project") {
        const projectIds = projectId
          .split(/[,\s\n]+/)
          .map((p) => p.trim())
          .filter((p) => p.length > 0);
        if (projectIds.length === 0) {
          setIsLoading(false);
          return;
        }
        unlockedCount = await locksApi.delete({
          project_campaigns: projectIds,
          reason: unlockReason
        });
      } else if (searchType === "patient") {
        const patientNumbers = patientNumber
          .split(/[,\s\n]+/)
          .map((p) => p.trim())
          .filter((p) => p.length > 0);
        if (patientNumbers.length === 0) {
          setIsLoading(false);
          return;
        }
        unlockedCount = await locksApi.delete({
          patient_numbers: patientNumbers,
          reason: unlockReason
        });
      } else {
        const aliquotNumbers = aliquotNumber
          .split(/[,\s\n]+/)
          .map((a) => a.trim())
          .filter((a) => a.length > 0);
        if (aliquotNumbers.length === 0) {
          setIsLoading(false);
          return;
        }
        unlockedCount = await locksApi.delete({
          aliquot_numbers: aliquotNumbers,
          reason: unlockReason
        });
      }
      
      setAliquotNumber("");
      setPatientNumber("");
      setProjectId("");
      setReason("");
      setFoundSamples([]);
      setSelectedSampleIds([]);
      fetchLocks();
      
      alert(`Успешно снято блокировок: ${unlockedCount}`);
    } catch (err: unknown) {
      const error = err as Error;
      alert(error.message || "Ошибка при массовой разблокировке.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    if (searchType === "barcode" && !aliquotNumber.trim()) return;
    if (searchType === "patient" && !patientNumber.trim()) return;
    if (searchType === "project" && !projectId.trim()) return;
    setIsLoading(true);
    
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      let createdLocks: LockItem[] = [];
      
      if (searchType === "project") {
        const projectCampaigns = projectId
          .split(/[,\s\n]+/)
          .map((p) => p.trim())
          .filter((p) => p.length > 0);
        if (projectCampaigns.length === 0) {
          setIsLoading(false);
          return;
        }
        createdLocks = await locksApi.create({
          reason: reason.trim(),
          project_campaigns: projectCampaigns,
        });
      } else if (searchType === "patient") {
        const patientNumbers = patientNumber
          .split(/[,\s\n]+/)
          .map((p) => p.trim())
          .filter((p) => p.length > 0);
        if (patientNumbers.length === 0) {
          setIsLoading(false);
          return;
        }
        createdLocks = await locksApi.create({
          reason: reason.trim(),
          patient_numbers: patientNumbers,
        });
      } else {
        const aliquotNumbers = aliquotNumber
          .split(/[,\s\n]+/)
          .map((a) => a.trim())
          .filter((a) => a.length > 0);
        if (aliquotNumbers.length === 0) {
          setIsLoading(false);
          return;
        }
        const isBulkMode = aliquotNumbers.length > 1;
        
        if (foundSamples.length === 0) {
          const allFoundSamples: SampleFoundInfo[] = [];
          for (const num of aliquotNumbers) {
            try {
              const checkResp = await fetch(
                `${API_BASE_URL}/locks/check-barcodes?aliquot_number=${encodeURIComponent(num)}`,
                {
                  method: "GET",
                  headers: { ...(token ? { "Authorization": `Bearer ${token}` } : {}) }
                }
              );
              if (checkResp.ok) {
                const samplesData: SampleFoundInfo[] = await checkResp.json();
                if (!isBulkMode) {
                  if (samplesData.length === 0) {
                    alert(`Образец со штрихкодом "${num}" не найден в системе`);
                    setIsLoading(false);
                    return;
                  }
                  if (samplesData.some(s => s.isLocked)) {
                    alert(`Образец с номером аликвоты "${num}" уже заблокирован`);
                    setIsLoading(false);
                    return;
                  }
                }
                allFoundSamples.push(...samplesData);
              }
            } catch (err) {
              console.error(err);
            }
          }
          
          const hasDuplicates = aliquotNumbers.some(num => {
            const count = allFoundSamples.filter(s => s.aliquot_number === num).length;
            return count > 1;
          });

          if (hasDuplicates) {
            const allowedSamples = allFoundSamples.filter(s => !s.isLocked);
            if (allowedSamples.length === 0) {
              alert("Доступные для блокировки аликвоты не найдены (все указанные позиции уже заблокированы или отсутствуют)");
              setIsLoading(false);
              return;
            }
            setFoundSamples(allFoundSamples);
            setSelectedSampleIds([]);
            setIsLoading(false);
            return;
          }

          const validSamples = allFoundSamples.filter(s => !s.isLocked);
          if (validSamples.length === 0) {
            alert("Доступные для блокировки аликвоты не найдены (все указанные позиции уже заблокированы или отсутствуют)");
            setIsLoading(false);
            return;
          }
          
          createdLocks = await locksApi.create({
            reason: reason.trim(),
            sample_ids: validSamples.map(s => s.id),
          });
        } else {
          if (selectedSampleIds.length === 0) {
            alert("Выберите хотя бы одну локацию для блокировки");
            setIsLoading(false);
            return;
          }
          createdLocks = await locksApi.create({
            reason: reason.trim(),
            sample_ids: selectedSampleIds,
          });
        }
      }
      
      setReason("");
      setAliquotNumber("");
      setPatientNumber("");
      setProjectId("");
      setFoundSamples([]);
      setSelectedSampleIds([]);
      setCurrentPage(1);
      fetchLocks();
      
      if (createdLocks && typeof createdLocks === "object" && "locked" in createdLocks) {
        alert(`Успешно создано блокировок: ${(createdLocks as any).locked}`);
      } else {
        alert("Успешно заблокировано");
      }
    } catch (err: unknown) {
      const error = err as Error;
      alert(error.message || "Ошибка блокировки. Проверьте правильность введенных данных.");
    } finally {
      setIsLoading(false);
    }
  };

  const toggleSampleSelection = (id: string) => {
    setSelectedSampleIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCancelSelection = () => {
    setFoundSamples([]);
    setSelectedSampleIds([]);
  };

  const handleDeleteLock = async (id: string) => {
    const unlockReason = prompt("Укажите причину снятия блокировки:");

    if (unlockReason === null) return;

    if (!unlockReason.trim()) {
      alert("Причина снятия блокировки не может быть пустой");
      return;
    }

    setIsDeletingId(id);
    try {
      await locksApi.delete({
        ids: [id],
        reason: unlockReason.trim()
      });
      await fetchLocks();
      alert("Блокировка успешно снята");
    } catch {
      alert("Не удалось снять блокировку");
    } finally {
      setIsDeletingId(null);
    }
  };

  const totalPages = Math.max(Math.ceil(totalCount / pageSize), 1);
  const startIndex = (currentPage - 1) * pageSize;

  const getVisiblePages = () => {
    const pages: (number | string)[] = [];
    const start = Math.max(1, currentPage - 1);
    const end = Math.min(totalPages, currentPage + 1);

    if (start > 1) {
      pages.push(1);
      if (start > 2) pages.push("...");
    }

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }

    if (end < totalPages) {
      if (end < totalPages - 1) pages.push("...");
      pages.push(totalPages);
    }

    return pages;
  };

  return (
    <VStack gap="6" width="full" align="stretch">
      <HStack borderBottom="1px solid" borderColor="gray.200" pb="3" gap="2">
        <Button
          size="sm"
          variant={activeTab === "active" ? "solid" : "ghost"}
          bg={activeTab === "active" ? "black" : "transparent"}
          color={activeTab === "active" ? "white" : "gray.600"}
          onClick={() => { setActiveTab("active"); setCurrentPage(1); }}
        >
          Активные блокировки
        </Button>
        <Button
          size="sm"
          variant={activeTab === "audit" ? "solid" : "ghost"}
          bg={activeTab === "audit" ? "black" : "transparent"}
          color={activeTab === "audit" ? "white" : "gray.600"}
          onClick={() => { setActiveTab("audit"); setCurrentPage(1); }}
        >
          Журнал аудита
        </Button>
      </HStack>

      {activeTab === "active" ? (
        <Card.Root padding="5" boxShadow="sm">
          <Card.Header pb="3">
            <VStack align="stretch" gap="3" width="full">
              <HStack gap="2" justify="space-between" width="full">
                <HStack gap="2">
                  <ShieldBan size={20} color="black" />
                  <Card.Title fontSize="lg">Блокировка</Card.Title>
                </HStack>
                <HStack border="1px solid" borderColor="gray.200" borderRadius="md" p="1" gap="1">
                  <Button
                    size="xs"
                    variant={searchType === "barcode" ? "solid" : "ghost"}
                    bg={searchType === "barcode" ? "black" : "transparent"}
                    color={searchType === "barcode" ? "white" : "gray.600"}
                    onClick={() => { setSearchType("barcode"); handleCancelSelection(); }}
                  >
                    По штрихкоду
                  </Button>
                  <Button
                    size="xs"
                    variant={searchType === "patient" ? "solid" : "ghost"}
                    bg={searchType === "patient" ? "black" : "transparent"}
                    color={searchType === "patient" ? "white" : "gray.600"}
                    onClick={() => { setSearchType("patient"); handleCancelSelection(); }}
                  >
                    По пациенту
                  </Button>
                  <Button
                    size="xs"
                    variant={searchType === "project" ? "solid" : "ghost"}
                    bg={searchType === "project" ? "black" : "transparent"}
                    color={searchType === "project" ? "white" : "gray.600"}
                    onClick={() => { setSearchType("project"); handleCancelSelection(); }}
                  >
                    По проекту
                  </Button>
                </HStack>
              </HStack>
            </VStack>
          </Card.Header>
          <Card.Body>
            <form onSubmit={handleCreateLock}>
              <HStack gap="4" width="full" align="flex-end" mb="6">
                {searchType === "barcode" && (
                  <Box flex="1">
                    <Text fontSize="xs" fontWeight="600" mb="1">Номера аликвот (Штрихкоды)</Text>
                    <Input
                      size="sm"
                      value={aliquotNumber}
                      onChange={(e) => { setAliquotNumber(e.target.value); handleCancelSelection(); }}
                      placeholder="Например: 00004123, 00004124"
                      disabled={foundSamples.length > 0}
                    />
                  </Box>
                )}
                {searchType === "patient" && (
                  <Box flex="1">
                    <Text fontSize="xs" fontWeight="600" mb="1">Номера пациентов</Text>
                    <Input size="sm" value={patientNumber} onChange={(e) => setPatientNumber(e.target.value)} placeholder="Например: PAT-9952, PAT-9953" />
                  </Box>
                )}
                {searchType === "project" && (
                  <Box flex="1">
                    <Text fontSize="xs" fontWeight="600" mb="1">Название проекта</Text>
                    <Input size="sm" value={projectId} onChange={(e) => setProjectId(e.target.value)} placeholder="Например: CLN002" />
                  </Box>
                )}
                  <Box flex="2">
                  <Text fontSize="xs" fontWeight="600" mb="1">Причина</Text>
                  <Input size="sm" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Причина блокировки / разблокировки" />
                </Box>
                <HStack gap="2">
                  <Button 
                    type="submit" 
                    bg="black" 
                    color="white" 
                    _hover={{ bg: "gray.800" }} 
                    size="sm" 
                    loading={isLoading}
                  >
                    {foundSamples.length > 0 ? "Подтвердить" : "Блокировать"}
                  </Button>
                  {user?.role !== "monitor" && (
                  <Button 
                    type="button" 
                    variant="outline" 
                    borderColor="red.500" 
                    color="red.600" 
                    _hover={{ bg: "red.50" }} 
                    size="sm" 
                    loading={isLoading}
                    onClick={handleBulkUnlock}
                  >
                    Разблокировать
                  </Button>
                  )}
                  {foundSamples.length > 0 && (
                    <Button size="sm" variant="outline" borderColor="gray.300" color="black" onClick={handleCancelSelection}>
                      Сбросить
                    </Button>
                  )}
                </HStack>
              </HStack>
            </form>
            {foundSamples.length > 0 && (
              <Box mb="6" p="4" bg="red.50" borderRadius="md" border="1px solid" borderColor="red.200">
                <Text fontSize="xs" fontWeight="700" mb="3" color="red.800">
                  Внимание! Найдено несколько разных образцов с номером "{aliquotNumber}". Отметьте позиции для изоляции:
                </Text>
                <VStack align="stretch" gap="2">
                  {foundSamples.map((sample, index) => (
                    <label key={`${sample.id}-${index}`} style={{ width: "100%", cursor: "pointer" }}>
                      <HStack gap="4" p="3" bg="white" borderRadius="md" boxShadow="sm" justify="space-between" border="1px solid" borderColor={selectedSampleIds.includes(sample.id) ? "black" : "transparent"}>
                        <HStack gap="4" width="full">
                          <input
                            type="checkbox"
                            style={{ width: "18px", height: "18px", accentColor: "black", cursor: "pointer" }}
                            checked={selectedSampleIds.includes(sample.id)}
                            onChange={() => toggleSampleSelection(sample.id)}
                          />
                          <HStack gap="5" wrap="wrap" align="center" width="full">

                            <Box minW="160px">
                              <Text fontSize="10px" color="gray.400" fontWeight="700" letterSpacing="wider">АДРЕС ХРАНЕНИЯ</Text>
                              <Text fontWeight="600" color="black" fontSize="sm">
                                {sample.location_name || "Локация не указана"}
                              </Text>
                              <HStack gap="2" mt="0.5">
                                <Badge colorPalette="cyan" size="xs">Уровень: {sample.lvl ?? "—"}</Badge>
                                <Badge colorPalette="teal" size="xs">Позиция: {sample.rack_position ?? "—"}</Badge>
                              </HStack>
                            </Box>

                            <Box minW="100px">
                              <Text fontSize="10px" color="gray.400" fontWeight="700" letterSpacing="wider">ПАЦИЕНТ</Text>
                              <Text fontWeight="600" fontSize="sm" color="gray.800">
                                {sample.patient_number ? `№ ${sample.patient_number}` : "Анонимно"}
                              </Text>
                            </Box>

                            <Box minW="80px">
                              <Text fontSize="10px" color="gray.400" fontWeight="700" letterSpacing="wider">ВИЗИТ</Text>
                              <Text fontWeight="600" fontSize="sm" color="gray.800">
                                {sample.visit_number ?? "—"}
                              </Text>
                            </Box>

                            <Box minW="120px">
                              <Text fontSize="10px" color="gray.400" fontWeight="700" letterSpacing="wider">ПРОЕКТ</Text>
                              <Badge colorPalette="purple" variant="outline" size="sm" mt="0.5">
                                {sample.project_name || "Не указан"}
                              </Badge>
                            </Box>

                            <Box minW="140px">
                              <Text fontSize="10px" color="gray.400" fontWeight="700" letterSpacing="wider">ТИП МАТЕРИАЛА</Text>
                              <Badge colorPalette="orange" variant="outline" size="sm" mt="0.5">
                                {sample.biomaterial_name || "Не указан"}
                              </Badge>
                            </Box>

                          </HStack>
                        </HStack>
                      </HStack>
                    </label>
                  ))}
                </VStack>
              </Box>
            )}
            {loadError && (
              <Box mb="4" p="3" bg="red.50" borderRadius="md" color="red.700">
                {loadError}
              </Box>
            )}
            {isTableLoading ? (
              <VStack py="8" width="full" justify="center">
                <Spinner size="lg" color="black" />
                <Text fontSize="sm" color="gray.500">Загрузка данных...</Text>
              </VStack>
            ) : locks.length === 0 ? (
              <Box py="8" textAlign="center" borderTop="1px solid" borderColor="gray.100">
                <Text fontSize="sm" color="gray.500">Список блокировок пуст</Text>
              </Box>
            ) : (
              <>
                {totalPages > 1 && (
                  <Box width="100%" mb="4" pb="4" borderBottom="1px solid" borderColor="gray.100">
                    <HStack width="100%" justifyContent="space-between" alignItems="center">
                      <Text fontSize="xs" color="gray.500" whiteSpace="nowrap">
                        Показано {startIndex + 1}–{Math.min(startIndex + pageSize, totalCount)} из {totalCount}
                      </Text>

                      <HStack gap="1">
                        <Button
                          size="xs"
                          variant="outline"
                          color="black"
                          borderColor="gray.300"
                          onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                          disabled={currentPage === 1}
                        >
                          Назад
                        </Button>

                        {(() => {
                          const pages: (number | string)[] = [];
                          const start = Math.max(1, currentPage - 1);
                          const end = Math.min(totalPages, currentPage + 1);

                          if (start > 1) {
                            pages.push(1);
                            if (start > 2) pages.push("...");
                          }

                          for (let i = start; i <= end; i++) {
                            pages.push(i);
                          }

                          if (end < totalPages) {
                            if (end < totalPages - 1) pages.push("...");
                            pages.push(totalPages);
                          }

                          return pages.map((page, i) => {
                            if (page === "...") {
                              return (
                                <Text key={`dots-${i}`} px="1" color="gray.400" fontSize="xs">
                                  ...
                                </Text>
                              );
                            }
                            return (
                              <Button
                                key={page}
                                size="xs"
                                variant={currentPage === page ? "solid" : "outline"}
                                bg={currentPage === page ? "black" : "transparent"}
                                color={currentPage === page ? "white" : "black"}
                                borderColor={currentPage === page ? "black" : "gray.300"}
                                onClick={() => setCurrentPage(page as number)}
                              >
                                {page}
                              </Button>
                            );
                          });
                        })()}

                        <Button
                          size="xs"
                          variant="outline"
                          color="black"
                          borderColor="gray.300"
                          onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                          disabled={currentPage === totalPages}
                        >
                          Вперед
                        </Button>
                      </HStack>
                    </HStack>
                  </Box>
                )}

                <Table.Root variant="line" size="sm">
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeader width="140px">Дата блокировки</Table.ColumnHeader>
                      <Table.ColumnHeader width="160px">Штрихкод аликвоты</Table.ColumnHeader>
                      <Table.ColumnHeader width="150px">Номер пациента</Table.ColumnHeader>
                      <Table.ColumnHeader width="150px">Проект</Table.ColumnHeader>
                      <Table.ColumnHeader>Причина</Table.ColumnHeader>
                      <Table.ColumnHeader width="160px">Кто заблокировал</Table.ColumnHeader>
                      <Table.ColumnHeader width="80px" textAlign="center">Действия</Table.ColumnHeader>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {locks.map((lock) => (
                      <Table.Row key={lock.id}>
                        <Table.Cell>
                          <HStack gap="1" color="gray.600" fontSize="xs">
                            <Calendar size={14} />
                            <Text>{formatDateTime(lock.created_at)}</Text>
                          </HStack>
                        </Table.Cell>

                        <Table.Cell>
                          {lock.sample_id ? (
                            <Text fontFamily="mono" fontSize="xs" maxW="150px" truncate color="blue.600">
                              {lock.aliquot_number || "—"}
                            </Text>
                          ) : lock.patient_number ? (
                            <Badge colorPalette="gray" variant="solid" size="sm">
                              Весь пациент
                            </Badge>
                          ) : (
                            <Badge colorPalette="purple" variant="solid" size="sm" gap="1">
                              <Folder size={10} /> Весь проект
                            </Badge>
                          )}
                        </Table.Cell>

                        <Table.Cell>
                          {lock.patient_number ? (
                            <Badge colorPalette="gray" variant="outline" size="sm">
                              № {lock.patient_number}
                            </Badge>
                          ) : (
                            <Text color="gray.400" fontSize="xs">—</Text>
                          )}
                        </Table.Cell>

                        <Table.Cell>
                          {lock.project_name ? (
                            <Badge colorPalette="purple" variant="outline" size="sm">
                              {lock.project_name}
                            </Badge>
                          ) : (
                            <Text color="gray.400" fontSize="xs">—</Text>
                          )}
                        </Table.Cell>

                        <Table.Cell>
                          <HStack gap="1" align="start">
                            <FileText size={14} color="var(--chakra-colors-gray-400)" style={{ marginTop: "2px" }} />
                            <Text fontWeight="medium" fontSize="sm">{lock.reason}</Text>
                          </HStack>
                        </Table.Cell>

                        <Table.Cell>
                          <HStack gap="1" color="gray.700" fontSize="xs">
                            <User size={14} />
                            <Text truncate maxW="140px" title={lock.locked_by}>
                              {lock.locked_by}
                            </Text>
                          </HStack>
                        </Table.Cell>

                        <Table.Cell textAlign="center">
                          {user?.role !== "monitor" && (
                          <IconButton
                            aria-label="Снять блокировку"
                            variant="ghost"
                            color="black"
                            _hover={{ bg: "gray.100", color: "red.600" }}
                            size="xs"
                            loading={isDeletingId === lock.id}
                            onClick={() => handleDeleteLock(lock.id)}
                          >
                            <Trash2 size={14} />
                          </IconButton>
                          )}
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              </>
            )}
          </Card.Body>
        </Card.Root>
        ) : (
        <Card.Root padding="5" boxShadow="sm">
          <Card.Header pb="3">
            <HStack gap="2">
              <FileText size={20} color="black" />
              <Card.Title fontSize="lg">История изменений и разблокировок</Card.Title>
            </HStack>
          </Card.Header>
          <Card.Body>
            {loadError && (
              <Box mb="4" p="3" bg="red.50" borderRadius="md" color="red.700">
                {loadError}
              </Box>
            )}
            {isTableLoading ? (
              <VStack py="8" width="full" justify="center">
                <Spinner size="lg" color="black" />
                <Text fontSize="sm" color="gray.500">Загрузка логов...</Text>
              </VStack>
            ) : auditLogs.length === 0 ? (
              <Box py="8" textAlign="center" borderTop="1px solid" borderColor="gray.100">
                <Text fontSize="sm" color="gray.500">Журнал логов пуст</Text>
              </Box>
            ) : (
              <>
                {totalPages > 1 && (
                  <Box width="100%" mb="4" pb="4" borderBottom="1px solid" borderColor="gray.100">
                    <HStack width="100%" justifyContent="space-between" alignItems="center">
                      <Text fontSize="xs" color="gray.500" whiteSpace="nowrap">
                        Показано {startIndex + 1}–{Math.min(startIndex + pageSize, totalCount)} из {totalCount}
                      </Text>
                      <HStack gap="1">
                        <Button
                          size="xs"
                          variant="outline"
                          color="black"
                          borderColor="gray.300"
                          onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                          disabled={currentPage === 1}
                        >
                          Назад
                        </Button>
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                          <Button
                            key={page}
                            size="xs"
                            variant={currentPage === page ? "solid" : "outline"}
                            bg={currentPage === page ? "black" : "transparent"}
                            color={currentPage === page ? "white" : "black"}
                            borderColor={currentPage === page ? "black" : "gray.300"}
                            onClick={() => setCurrentPage(page)}
                          >
                            {page}
                          </Button>
                        ))}
                        <Button
                          size="xs"
                          variant="outline"
                          color="black"
                          borderColor="gray.300"
                          onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                          disabled={currentPage === totalPages}
                        >
                          Вперед
                        </Button>
                      </HStack>
                    </HStack>
                  </Box>
                )}
                <Table.Root variant="line" size="sm">
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeader width="180px">Дата события</Table.ColumnHeader>
                      <Table.ColumnHeader width="150px">Действие</Table.ColumnHeader>
                      <Table.ColumnHeader width="250px">ID Блокировки</Table.ColumnHeader>
                      <Table.ColumnHeader>Причина блокировки</Table.ColumnHeader>
                      <Table.ColumnHeader>Причина снятия (разблокировки)</Table.ColumnHeader>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {auditLogs.map((log) => (
                      <Table.Row key={log.id}>
                        <Table.Cell>
                          <HStack gap="1" color="gray.600" fontSize="xs">
                            <Calendar size={14} />
                            <Text>{formatDateTime(log.created_at)}</Text>
                          </HStack>
                        </Table.Cell>
                        <Table.Cell>
                          <Badge colorPalette={log.action === "sample_unlocked" ? "red" : "green"} variant="solid" size="xs">
                            {log.action === "sample_unlocked" ? "Снятие" : "Блокировка"}
                          </Badge>
                        </Table.Cell>
                        <Table.Cell>
                          <Text fontFamily="mono" fontSize="xs" color="gray.600">
                            {log.entity_id}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text fontSize="sm" color="gray.600">
                            {extractLockReason(log.details)}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text fontWeight="medium" fontSize="sm" color="black">
                            {extractUnlockReason(log.details)}
                          </Text>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              </>
            )}
          </Card.Body>
        </Card.Root>
      )}
    </VStack>
  );
};
