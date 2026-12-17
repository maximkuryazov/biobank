"use client";
import { biomaterialsApi } from "@/lib/api/biomaterials";
import { 
  Badge, 
  Box, 
  HStack, 
  Spinner, 
  Text, 
  VStack, 
  Field, 
  Input, 
  RadioGroup as ChakraRadio, 
  Checkbox as ChakraCheckbox, 
  Textarea 
} from "@chakra-ui/react";
import { 
  FileText, 
  Send, 
  ClipboardCheck, 
  Lock,
  Clock,
  Thermometer
} from "lucide-react";
import { useEffect, useState } from "react";
import { projectsApi, type BackendProject } from "@/lib/api/projects";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";

export interface TransferData {
  general_comment: string | null;
  id: string;
  status_id: string | null;
  status_name: string | null;
  from_location_id: string | null;
  to_location_id: string;
  from_location_name: string | null;
  to_location_name: string | null;
  institution_name: string | null;
  protocol_number: string | null;
  delivery_type: "single" | "bulk";
  temperature_condition: "ambient" | "minus_20" | "frozen";
  estimated_arrival_time: string | null;
  bulk_file_url: string | null;
  transfer_date: string;
  diagnosis: string | null;
  initiated_by: string;
  notes: string | null;
  receive_date: string | null;
  investigator_confirmed: boolean;
  lab_notes: string | null;
  received_by: string | null;
  monitor_checked: boolean;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
  pbmc_count: number;
  serum_count: number;
  blood_count: number;
  patient_number: string | null;
  aliquot_number: string | null; 
  sample_type: string | null; 
  container_type: string | null; 
  sample_volume: string | null;
  sample_ids: string[];
  biomaterial_type_id: string | null;
}

interface DictionaryItem {
  id: string;
  name: string;
}

interface StatusItem {
  description: string | null;
  id: string;
  name: string;
  is_terminal: boolean;
}


const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

const STATUS_COLORS: Record<string, string> = {
  draft: "gray",
  pending_lab: "orange",
  pending_monitor: "blue",
  final_closed: "green",
};

interface GetAllTransfersResponse {
  data: TransferData[];
  total: number;
}

interface LabAcceptPayload {
  status_id: string;
  investigator_confirmed: boolean;
  lab_notes: string;
}

interface MonitorClosePayload {
  status_id: string;
  monitor_checked: boolean;
}

enum TransferStatusName {
  DRAFT = "draft",
  PENDING_LAB = "pending_lab",
  PENDING_MONITOR = "pending_monitor",
  FINAL_CLOSED = "final_closed",
}

const STATUS_LABELS: Record<TransferStatusName, string> = {
  [TransferStatusName.DRAFT]: "Черновик",
  [TransferStatusName.PENDING_LAB]: "Ожидает биобанк (Этап 2)",
  [TransferStatusName.PENDING_MONITOR]: "На проверке монитора (Этап 3)",
  [TransferStatusName.FINAL_CLOSED]: "Форма закрыта",
};

const transfersApi = {
  create: async (data: Omit<TransferData, "id" | "created_at" | "updated_at">): Promise<TransferData> => {
    const response = await fetch(`${API_BASE_URL}/transfers`, {
      method: "POST",
      headers: {
        ...transfersApi.getHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      throw new Error("Create transfer failed");
    }
    return response.json();
  },

  getAll: async (limit: number = 10, offset: number = 0): Promise<GetAllTransfersResponse> => {
    const response = await fetch(`${API_BASE_URL}/transfers?limit=${limit}&offset=${offset}`, {
      method: "GET",
      headers: transfersApi.getHeaders(),
    });
    if (!response.ok) {
      throw new Error("Не удалось загрузить реестр передач");
    }
    return response.json();
  },

  getHeaders: (): Record<string, string> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("auth_token");
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
    return headers;
  },

  getById: async (id: string): Promise<TransferData> => {
    const res = await fetch(`${API_BASE_URL}/transfers/${id}`, { headers: transfersApi.getHeaders() });
    if (!res.ok) {
      throw new Error(`Failed to fetch transfer by id: ${res.status}`);
    }
    return res.json();
  },

  createBulk: async (data: Partial<TransferData>): Promise<TransferData> => {
    const res = await fetch(`${API_BASE_URL}/transfers/bulk`, { 
      method: "POST", 
      headers: transfersApi.getHeaders(), 
      body: JSON.stringify(data) 
    });
    return res.json();
  },

  labAccept: async (id: string, data: LabAcceptPayload): Promise<TransferData> => {
    const response = await fetch(`${API_BASE_URL}/transfers/${id}/lab-accept`, {
      method: "PATCH",
      headers: {
        ...transfersApi.getHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error("Lab accept failed");
    return response.json();
  },

  monitorClose: async (id: string, data: MonitorClosePayload): Promise<TransferData> => {
    const response = await fetch(`${API_BASE_URL}/transfers/${id}/monitor-close`, {
      method: "PATCH",
      headers: {
        ...transfersApi.getHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error("Monitor close failed");
    return response.json();
  },

  getLocations: async (): Promise<DictionaryItem[]> => {
    const res = await fetch(`${API_BASE_URL}/locations`, { headers: transfersApi.getHeaders() });
    if (!res.ok) return [];
    const result = await res.json();
    return Array.isArray(result) ? result : (result?.data || []);
  },

  getStatuses: async (): Promise<StatusItem[]> => {
    const res = await fetch(`${API_BASE_URL}/statuses`, { headers: transfersApi.getHeaders() });
    if (!res.ok) return [];
    const result = await res.json();
    return Array.isArray(result) ? result : (result?.data || []);
  }
};

interface RequisitionFormProps {
  transferId?: string;
  initialSampleIds?: string[];
  initialToLocationId?: string;
  initialNotes?: string;
}

export function RequisitionForm({ 
  transferId,
  initialToLocationId = "",
}: RequisitionFormProps) {
  const [isFormVisible, setIsFormVisible] = useState(false);
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [allTransfers, setAllTransfers] = useState<TransferData[]>([]);
 const [transfersLoading, setTransfersLoading] = useState(true);
 const [totalCount, setTotalCount] = useState(0);
 const [currentPage, setCurrentPage] = useState(1);
 const pageSize = 10;
 const [submitting, setSubmitting] = useState(false);
 const [biomaterialTypes, setBiomaterialTypes] = useState<DictionaryItem[]>([]);
 
  const [isStage1Open, setIsStage1Open] = useState(true);
  const [isStage2Open, setIsStage2Open] = useState(false);
  const [isStage3Open, setIsStage3Open] = useState(false);
  const [locations, setLocations] = useState<DictionaryItem[]>([]);
  const [statuses, setStatuses] = useState<StatusItem[]>([]);
  const [formData, setFormData] = useState<Partial<TransferData> & { biomaterial_type_id?: string | null }>({
    id: "",
    status_id: "",
    status_name: "draft",
    from_location_id: "",
    to_location_id: initialToLocationId,
    institution_name: "",
    protocol_number: "",
    delivery_type: "single",
    temperature_condition: "ambient",
    estimated_arrival_time: "",
    bulk_file_url: "",
    transfer_date: "",
    patient_number: "",
    aliquot_number: "",
    biomaterial_type_id: "",
    container_type: "",
    sample_volume: "",
    diagnosis: "",
    general_comment: "",
    pbmc_count: 1,
    serum_count: 1,
    blood_count: 1,
    receive_date: null,
    investigator_confirmed: false,
    lab_notes: "",
    monitor_checked: false,
    reviewed_by: null,
    received_by: null,
    created_at: "",
    updated_at: ""
  });
  const [projects, setProjects] = useState<BackendProject[]>([]);

  const loadTransfersList = async (page: number = 1) => {
    try {
      setTransfersLoading(true);
      const offset = (page - 1) * pageSize;
      const result = await transfersApi.getAll(pageSize, offset);
      
      setAllTransfers(result.data || []);
      setTotalCount(result.total || 0);
      setCurrentPage(page);
    } catch (error) {
      console.error("Не удалось загрузить реестр передач:", error);
    } finally {
      setTransfersLoading(false);
    }
  };

  useEffect(() => {
    const loadDictionariesAndData = async () => {
      try {
        const [locsData, statusesData, biomaterialTypesResponse, projectsResponse] = await Promise.all([
          transfersApi.getLocations(),
          transfersApi.getStatuses(),
          biomaterialsApi.getAll({ limit: 1000 }),
          projectsApi.getAll({ limit: 1000 })
        ]);
        await loadTransfersList(1);
        setLocations(locsData);
        setStatuses(statusesData);
        setProjects(projectsResponse.data || []);
        setBiomaterialTypes(biomaterialTypesResponse.data || []);
        
        const urlParams = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
        const urlId = urlParams.get("id");
        const currentId = transferId || urlId;

        if (currentId) {
          const data = await transfersApi.getById(currentId);
          
          const formatDateTimeLocal = (dateStr:  string | null | undefined) => {
            if (!dateStr) return "";
            const d = new Date(dateStr);
            if (Number.isNaN(d.getTime())) return "";
            return d.toISOString().slice(0, 16);
          };

          setFormData({
            ...data,
            transfer_date: formatDateTimeLocal(data.transfer_date),
            sample_volume: data.sample_volume !== null && data.sample_volume !== undefined ? String(data.sample_volume) : ""
          });
          
          setIsFormVisible(true);

          const status = data.status_name || "draft";
          setIsStage1Open(status === "draft");
          setIsStage2Open(status === "pending_lab");
          setIsStage3Open(status === "pending_monitor");
        } else {
          const draftStatus = statusesData.find(s => s.name === "draft");
          if (draftStatus) { setFormData(prev => ({ ...prev, status_id: draftStatus.id })); }
          setIsFormVisible(false);
        }
      } catch (error) {
        console.error("Failed to load initial form data:", error);
      } finally {
        setLoading(false);
      }
    };
    loadDictionariesAndData();
  }, [transferId, typeof window !== 'undefined' ? window.location.search : '']);
  useEffect(() => {
    const loadInitialDictionaries = async () => {
      try {
        const [locsData, statusesData, biomaterialTypesResponse] = await Promise.all([
          transfersApi.getLocations(),
          transfersApi.getStatuses(),
          biomaterialsApi.getAll({ limit: 1000 })
        ]);
        setLocations(locsData);
        setStatuses(statusesData);
        setBiomaterialTypes(biomaterialTypesResponse.data || []);
        await loadTransfersList(1);
      } catch (error) {
        console.error("Failed to load initial data:", error);
      } finally {
        setLoading(false);
      }
    };
    loadInitialDictionaries();
  }, []);

  useEffect(() => {
    if (loading) return;
    const loadSelectedTransfer = async () => {
      const urlParams = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
      const urlId = urlParams.get("id");
      const currentId = transferId || urlId;
      if (currentId) {
        try {
          const data = await transfersApi.getById(currentId);
          const formatDateTimeLocal = (dateStr:  string | null | undefined) => {
            if (!dateStr) return "";
            const d = new Date(dateStr);
            if (Number.isNaN(d.getTime())) return "";
            return d.toISOString().slice(0, 16);
          };
          setFormData({
            ...data,
            transfer_date: formatDateTimeLocal(data.transfer_date),
            sample_volume: data.sample_volume !== null && data.sample_volume !== undefined ? String(data.sample_volume) : ""
          });
          setIsFormVisible(true);
          const status = data.status_name || "draft";
          setIsStage1Open(status === "draft");
          setIsStage2Open(status === "pending_lab");
          setIsStage3Open(status === "pending_monitor");
        } catch (error) {
          console.error("Failed to load selected transfer:", error);
        }
      } else {
        const draftStatus = statuses.find(s => s.name === "draft");
        if (draftStatus) { setFormData(prev => ({ ...prev, status_id: draftStatus.id })); }
        setIsFormVisible(false);
      }
    };
    loadSelectedTransfer();
  }, [transferId, loading, typeof window !== 'undefined' ? window.location.search : '']);

  const handleTransferDateChange = (dateValue: string) => {
    if (!dateValue) {
      setFormData({ ...formData, transfer_date: "", estimated_arrival_time: "" });
      return;
    }
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) return;
    date.setMinutes(date.getMinutes() + 80);
 
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    setFormData({
      ...formData,
      transfer_date: dateValue,
      estimated_arrival_time: `${hours}:${minutes}`
    });
  };

  const handleStage1Submit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!formData.from_location_id?.trim()) {
      alert("Пожалуйста, выберите локацию отправки (Откуда).");
      return;
    }
    if (!formData.to_location_id?.trim()) {
      alert("Пожалуйста, выберите локацию назначения (В какой биобанк).");
      return;
    }
    if (!formData.institution_name?.trim()) {
      alert("Пожалуйста, введите наименование Вашего учреждения.");
      return;
    }
    if (!formData.protocol_number?.trim()) {
      alert("Пожалуйста, введите номер протокола (исследования).");
      return;
    }
    if (!formData.transfer_date?.trim()) {
      alert("Пожалуйста, укажите дату и время передачи биоматериала курьеру.");
      return;
    }
    if (!formData.patient_number?.trim()) {
      alert("Пожалуйста, введите номер / ID Пациента.");
      return;
    }
    if (!formData.biomaterial_type_id?.trim()) {
      alert("Пожалуйста, выберите тип образца биоматериала.");
      return;
    }
    if (!formData.container_type?.trim()) {
      alert("Пожалуйста, укажите тип пробирки.");
      return;
    }
    if (!formData.sample_volume?.trim()) {
      alert("Пожалуйста, укажите объем материала для каждой пробирки.");
      return;
    }

    const tubesCount = parseInt(String(formData.pbmc_count), 10) || 1;
    if (tubesCount <= 0) {
      alert("Количество пробирок должно быть больше нуля.");
      return;
    }

    let nextStatus = statuses.find(s => s.name === TransferStatusName.PENDING_MONITOR);
    if (!nextStatus) {
      nextStatus = {
        id: "3165bc7e-d0ee-4dea-9eee-17a55370faea",
        name: "pending_lab",
        description: "Ожидает биобанк (Этап 2)",
        is_terminal: false
      };
    }

    try {
      setSubmitting(true);

      const isSerum = biomaterialTypes.find(b => b.id === formData.biomaterial_type_id)?.name?.toLowerCase().includes("сыворот") || false;
      const isBlood = biomaterialTypes.find(b => b.id === formData.biomaterial_type_id)?.name?.toLowerCase().includes("кров") || false;
      const isPBMC = !isSerum && !isBlood;

      const payload: Omit<TransferData, "id" | "created_at" | "updated_at"> = {
        status_id: nextStatus.id,
        status_name: nextStatus.name,
        from_location_id: formData.from_location_id ?? null,
        to_location_id: formData.to_location_id || "",
        from_location_name: formData.from_location_name ?? null,
        to_location_name: formData.to_location_name ?? null,
        institution_name: formData.institution_name ?? null,
        protocol_number: formData.protocol_number ?? null,
        delivery_type: formData.delivery_type || "single",
        temperature_condition: formData.temperature_condition || "ambient",
        estimated_arrival_time: formData.estimated_arrival_time ?? null,
        bulk_file_url: formData.delivery_type === "single" ? null : (formData.bulk_file_url ?? null),
        transfer_date: formData.transfer_date || "",
        diagnosis: formData.diagnosis ?? null,
        initiated_by: formData.initiated_by || "",
        notes: formData.notes ?? null,
        receive_date: formData.receive_date ?? null,
        investigator_confirmed: !!formData.investigator_confirmed,
        lab_notes: formData.lab_notes ?? null,
        received_by: formData.received_by ?? null,
        monitor_checked: !!formData.monitor_checked,
        reviewed_by: formData.reviewed_by ?? null,
        pbmc_count: isPBMC ? tubesCount : 0,
        serum_count: isSerum ? tubesCount : 0,
        blood_count: isBlood ? tubesCount : 0,
        patient_number: formData.patient_number ?? null,
        aliquot_number: formData.aliquot_number ?? null,
        sample_type: formData.sample_type ?? null,
        container_type: formData.container_type ?? null,
        sample_volume: formData.sample_volume ?? null,
        sample_ids: formData.sample_ids || [],
        biomaterial_type_id: formData.biomaterial_type_id ?? null,
        general_comment: formData.general_comment ?? null,
      };

      const result =
        formData.delivery_type === "single"
          ? await transfersApi.create(payload)
          : await transfersApi.createBulk(payload);

      if (result?.id) {
        setFormData(prev => ({
          ...prev,
          id: result.id,
          status_id: nextStatus.id,
          status_name: "pending_lab",
          created_at: result.created_at,
          updated_at: result.updated_at,
          pbmc_count: isPBMC ? tubesCount : 0,
          serum_count: isSerum ? tubesCount : 0,
          blood_count: isBlood ? tubesCount : 0
        }));
        setIsStage1Open(false);
        setIsStage2Open(true);
        await loadTransfersList(1);
        alert("Заявка успешно создана! Переходим к приемке в биобанке.");
      }
    } catch (error) {
      console.error("Ошибка при сохранении Этапа 1:", error);
      alert("Не удалось отправить заявку в биобанк.");
    } finally {
      setSubmitting(false);
  }
  };

  const handleStage2Submit = async () => {
    if (!formData.id) return;

    if (!formData.investigator_confirmed) {
      alert("Для подтверждения приемки необходимо отметить чекбокс получения информационного согласия.");
      return;
    }

    let nextStatus = statuses.find(s => s.name === TransferStatusName.PENDING_MONITOR);

    if (!nextStatus) {
      nextStatus = {
        id: "ec0caa41-e7c9-4fd8-9240-0f14a540beeb",
        name: "pending_monitor",
        description: "На проверке монитора (Этап 3)",
        is_terminal: false
      };
    }

    try {
      setSubmitting(true);
      const payload = {
        status_id: nextStatus.id,
        investigator_confirmed: true,
        lab_notes: formData.lab_notes || ""
      };

      const result = await transfersApi.labAccept(formData.id, payload);
      if (result) {
        setFormData(prev => ({
          ...prev,
          status_name: "pending_monitor",
          status_id: nextStatus.id,
          investigator_confirmed: true,
          lab_notes: payload.lab_notes,
          receive_date: new Date().toISOString()
        }));

        setIsStage2Open(false);
        setIsStage3Open(true);

        await loadTransfersList(currentPage);
        alert("Приемка образцов подтверждена. Форма передана на проверку монитору.");
      }
    } catch (error) {
      console.error("Ошибка при подтверждении приемки:", error);
      alert("Не удалось сохранить данные приемки лаборанта.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStage3Submit = async () => {
    if (!formData.id) return;

    if (!formData.monitor_checked) {
      alert("Для финализации необходимо отметить чекбокс проверки информационного согласия.");
      return;
    }

    let nextStatus = statuses.find(s => s.name === "final_closed");

    if (!nextStatus) {
      nextStatus = {
        id: "54a3cf45-f2cb-4724-a050-a620600ce2c8",
        name: "final_closed",
        description: "Акт финализирован и закрыт",
        is_terminal: true
      };
    }

    try {
      setSubmitting(true);
      const payload = {
        status_id: nextStatus.id,
        monitor_checked: true
      };

      const result = await transfersApi.monitorClose(formData.id, payload);
      if (result) {
        setFormData(prev => ({
          ...prev,
          status_name: "final_closed",
          status_id: nextStatus.id,
          monitor_checked: true
        }));

        setIsStage3Open(false);

        await loadTransfersList(currentPage);
        alert("Акт успешно утвержден, финализирован и закрыт!");
      }
    } catch (error) {
      console.error("Ошибка при финализации монитором:", error);
      alert("Не удалось финализировать форму.");
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateString?: string | null) => {
    if (!dateString) return "—";
    return new Date(dateString).toLocaleString("ru-RU", {
      day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
    });
  };

  if (loading) {
    return (
      <VStack py="12" width="full" justify="center">
        <Spinner size="xl" />
        <Text color="gray.500">Загрузка бланка заявки и справочников...</Text>
      </VStack>
    );
  }

  const currentStatus = (formData.status_name || "draft") as TransferStatusName;
  const isReadOnlyStage1 = currentStatus !== "draft";
  const isReadOnlyStage2 = currentStatus !== "pending_lab" || (user?.role !== "laborant" && user?.role !== "admin");
  const isReadOnlyStage3 = currentStatus !== "pending_monitor" || user?.role !== "admin";

  return (
    <VStack gap="6" width="full" align="start">
      {isFormVisible && (
        <>
          <Card width="full">
            <CardHeader>
              <HStack justify="space-between" width="full">
                <HStack gap="3">
                  <Box p="2" bg="purple.100" borderRadius="lg">
                    <FileText size={24} className="text-purple-600" />
                  </Box>
                  <VStack align="start" gap="0">
                    <Text fontWeight="semibold" fontSize="lg">
                      Акт приемки-передачи {formData.id ? `№ ${formData.id.slice(0, 8)}` : "(Новый)"}
                    </Text>
                    <Text fontSize="sm" color="gray.500">
                      Создан: {formData.created_at ? new Date(formData.created_at).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"} | Обновлен: {formData.updated_at ? new Date(formData.updated_at).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"}
                    </Text>
                  </VStack>
                </HStack>
                <HStack gap="3">
                <Badge colorPalette={STATUS_COLORS[currentStatus] || "gray"}>
                  {STATUS_LABELS[currentStatus] || currentStatus}
                </Badge>
                <Button 
                  size="sm"
                  variant="outline"
                  colorPalette="red"
                  onClick={() => {
                    window.history.pushState(null, "", "/");
                    setIsFormVisible(false);
                  }}
                >
                  Назад
                </Button>
              </HStack>
              </HStack>
            </CardHeader>
          </Card>

          <Card width="full">
            <CardHeader 
              onClick={() => setIsStage1Open(!isStage1Open)} 
              style={{ cursor: "pointer", userSelect: "none" }}
              _hover={{ bg: "gray.50" }}
            >
              <HStack gap="2" width="full" justify="space-between">
                <HStack gap="2">
                  <Send size={18} className="text-gray-500" />
                  <Text fontWeight="semibold">1 Этап: Информация об отправке (Заполняет Отправитель)</Text>
                </HStack>
                <Text fontSize="xs" color="gray.400" fontWeight="medium">
                  {isStage1Open ? "▲ Свернуть" : "▼ Развернуть"}
                </Text>
              </HStack>
            </CardHeader>
            
            {isStage1Open && (
              <CardContent>
                <fieldset disabled={isReadOnlyStage1} style={{ border: "none", padding: 0, margin: 0, width: "100%" }}>
                  <VStack gap="4" align="start" width="full">
                    <HStack gap="4" width="full">
                      <Field.Root required>
                        <Field.Label>Локация отправки (Откуда)</Field.Label>
                        <select
                          value={formData.from_location_id || ""}
                          onChange={(e) => setFormData({ ...formData, from_location_id: e.target.value })}
                          style={{
                            width: "100%",
                            height: "40px",
                            padding: "0 12px",
                            borderRadius: "6px",
                            border: "1px solid #E2E8F0",
                            backgroundColor: isReadOnlyStage1 ? "#F7FAFC" : "white",
                            cursor: isReadOnlyStage1 ? "not-allowed" : "pointer"
                          }}
                        >
                          <option value="" disabled>Выберите пункт отправления</option>
                          {locations.map((loc) => (
                            <option key={loc.id} value={loc.id}>{loc.name}</option>
                          ))}
                        </select>
                      </Field.Root>

                      <Field.Root required>
                        <Field.Label>Локация назначения (В какой биобанк)</Field.Label>
                        <select
                          value={formData.to_location_id || ""}
                          onChange={(e) => setFormData({ ...formData, to_location_id: e.target.value })}
                          style={{
                            width: "100%",
                            height: "40px",
                            padding: "0 12px",
                            borderRadius: "6px",
                            border: "1px solid #E2E8F0",
                            backgroundColor: isReadOnlyStage1 ? "#F7FAFC" : "white",
                            cursor: isReadOnlyStage1 ? "not-allowed" : "pointer"
                          }}
                        >
                          <option value="" disabled>Выберите пункт назначения</option>
                          {locations.map((loc) => (
                            <option key={loc.id} value={loc.id}>{loc.name}</option>
                          ))}
                        </select>
                      </Field.Root>
                    </HStack>

                    <HStack gap="4" width="full">
                      <Field.Root required>
                        <Field.Label>Наименование Вашего учреждения</Field.Label>
                        <Input 
                          placeholder="Введите название организации"
                          value={formData.institution_name || ""} 
                          onChange={(e) => setFormData({ ...formData, institution_name: e.target.value })}
                        />
                      </Field.Root>
                      <Field.Root required>
                        <Field.Label>Выберите исследование (Номер протокола)</Field.Label>
                          <select
                            value={formData.protocol_number || ""}
                            onChange={(e) => setFormData({ ...formData, protocol_number: e.target.value })}
                            style={{
                              width: "100%",
                              padding: "8px",
                              borderRadius: "6px",
                              border: "1px solid #E2E8F0",
                              backgroundColor: "white",
                              color: "#2D3748"
                            }}
                          >
                            <option value="">Выберите исследование из списка</option>
                            {projects.map((project) => (
                              <option key={project.id} value={project.campaign}>
                                {project.campaign}
                              </option>
                            ))}
                          </select>
                      </Field.Root>
                    </HStack>

                    <HStack gap="4" width="full" align="end">
                      <Field.Root required>
                        <Field.Label>Дата и время передачи биоматериала курьеру</Field.Label>
                        <Input 
                          type="datetime-local"
                          value={formData.transfer_date || ""} 
                          onChange={(e) => handleTransferDateChange(e.target.value)}
                        />
                      </Field.Root>
                      <Field.Root width="220px">
                        <Field.Label>
                          <HStack gap="1">
                            <Clock size={14} />
                            <Text>Время поставки в биобанк</Text>
                          </HStack>
                        </Field.Label>
                        <Input 
                          value={formData.estimated_arrival_time || "—:—"} 
                          fontWeight="bold"
                          bg="gray.50"
                          readOnly
                        />
                      </Field.Root>
                    </HStack>

                    <Field.Root required>
                      <Field.Label>
                        <HStack gap="1">
                          <Thermometer size={14} />
                          <Text>Условия транспортировки передаваемых биообразцов</Text>
                        </HStack>
                      </Field.Label>
                      <ChakraRadio.Root 
                        value={formData.temperature_condition} 
                        onValueChange={(details) => setFormData({ ...formData, temperature_condition: details.value as "ambient" | "minus_20" | "frozen" })}
                      >
                        <HStack gap="4">
                          <ChakraRadio.Item value="ambient">
                            <ChakraRadio.ItemHiddenInput />
                            <ChakraRadio.ItemControl />
                            <ChakraRadio.ItemText fontSize="sm">Комнатная</ChakraRadio.ItemText>
                          </ChakraRadio.Item>
                          <ChakraRadio.Item value="minus_20">
                            <ChakraRadio.ItemHiddenInput />
                            <ChakraRadio.ItemControl />
                            <ChakraRadio.ItemText fontSize="sm">Охлаждение (-20°C)</ChakraRadio.ItemText>
                          </ChakraRadio.Item>
                          <ChakraRadio.Item value="frozen">
                            <ChakraRadio.ItemHiddenInput />
                            <ChakraRadio.ItemControl />
                            <ChakraRadio.ItemText fontSize="sm">Заморозка (Сухой лед)</ChakraRadio.ItemText>
                          </ChakraRadio.Item>
                        </HStack>
                      </ChakraRadio.Root>
                    </Field.Root>
                    <Field.Root required>
                      <Field.Label>Тип внесения данных по образцам</Field.Label>
                      <ChakraRadio.Root 
                        value={formData.delivery_type} 
                        onValueChange={(details) => setFormData({ ...formData, delivery_type: details.value as "single" | "bulk" })}
                      >
                        <HStack gap="4">
                          <ChakraRadio.Item value="single">
                            <ChakraRadio.ItemHiddenInput />
                            <ChakraRadio.ItemControl />
                            <ChakraRadio.ItemText fontSize="sm">Ручной ввод пробирок</ChakraRadio.ItemText>
                          </ChakraRadio.Item>
                          <ChakraRadio.Item value="bulk">
                            <ChakraRadio.ItemHiddenInput />
                            <ChakraRadio.ItemControl />
                            <ChakraRadio.ItemText fontSize="sm">Прикрепить файл реестра</ChakraRadio.ItemText>
                          </ChakraRadio.Item>
                        </HStack>
                      </ChakraRadio.Root>
                    </Field.Root>

                    <Field.Root disabled={formData.delivery_type !== "bulk"} width="full">
                      <Field.Label>Файл реестра ИнВитро (Excel / CSV, до 20 МБ)</Field.Label>
                      <HStack width="full" gap="2">
                        <Input 
                          placeholder={formData.delivery_type === "bulk" ? (formData.bulk_file_url ? "Файл успешно выбран" : "Файл не выбран") : "Поле активно только при массовой отправке"} 
                          value={formData.delivery_type === "bulk" ? (formData.bulk_file_url || "") : ""} 
                          readOnly
                          style={{
                            backgroundColor: "#F7FAFC",
                            cursor: "not-allowed"
                          }}
                        />
                        <input
                          type="file"
                          id="bulk-file-upload"
                          accept=".xlsx,.xls,.csv"
                          disabled={formData.delivery_type !== "bulk" || isReadOnlyStage1}
                          style={{ display: "none" }}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setFormData({ ...formData, bulk_file_url: file.name });
                            }
                          }}
                        />
                        <label
                          htmlFor="bulk-file-upload"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            height: "32px",
                            padding: "0 12px",
                            borderRadius: "6px",
                            border: "1px solid #E2E8F0",
                            fontSize: "14px",
                            fontWeight: 500,
                            backgroundColor: "white",
                            color: "#1A202C",
                            userSelect: "none",
                            cursor: formData.delivery_type === "bulk" && !isReadOnlyStage1 ? "pointer" : "not-allowed",
                            opacity: formData.delivery_type !== "bulk" || isReadOnlyStage1 ? 0.5 : 1,
                            transition: "background-color 0.2s"
                          }}
                          onMouseEnter={(e) => {
                            if (formData.delivery_type === "bulk" && !isReadOnlyStage1) {
                              e.currentTarget.style.backgroundColor = "#F7FAFC";
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (formData.delivery_type === "bulk" && !isReadOnlyStage1) {
                              e.currentTarget.style.backgroundColor = "white";
                            }
                          }}
                        >
                          Обзор...
                        </label>
                      </HStack>
                    </Field.Root>

                    <VStack gap="4" width="full" p="4" bg="gray.50" borderRadius="md" border="1px solid" borderColor="gray.200" align="start">
                      <Text fontWeight="semibold" fontSize="sm" color="gray.700">Информация о биообразцах:</Text>
                      
                      <HStack gap="4" width="full">
                        <Field.Root required>
                          <Field.Label>Номер пациента</Field.Label>
                          <Input 
                            placeholder="Введите номер пациента"
                            type="number" 
                            value={formData.patient_number || ""} 
                            onChange={(e) => setFormData({ ...formData, patient_number: e.target.value })}
                          />
                        </Field.Root>
                        <Field.Root>
                          <Field.Label>Номер ИнВитро / учреждения</Field.Label>
                          <Input 
                            placeholder="Например, № ИнВитро" 
                            value={formData.aliquot_number || ""} 
                            onChange={(e) => setFormData({ ...formData, aliquot_number: e.target.value })}
                          />
                        </Field.Root>
                      </HStack>

                      <HStack gap="4" width="full">
                        <Field.Root required>
                          <Field.Label fontSize="sm" fontWeight="medium">Тип образца</Field.Label>
                          <select
                            value={formData.biomaterial_type_id || ""}
                            onChange={(e) => setFormData({ ...formData, biomaterial_type_id: e.target.value })}
                            style={{ 
                              width: "100%", 
                              height: "40px", 
                              padding: "0 12px", 
                              borderRadius: "6px", 
                              border: "1px solid #E2E8F0",
                              backgroundColor: isReadOnlyStage1 ? "#F7FAFC" : "white",
                              color: "#1A202C",
                              cursor: isReadOnlyStage1 ? "not-allowed" : "pointer"
                            }}
                          >
                            <option value="" disabled>Выберите тип биоматериала</option>
                            {biomaterialTypes.map((type) => (
                              <option key={type.id} value={type.id}>
                                {type.name}
                              </option>
                            ))}
                          </select>
                        </Field.Root>
                        <Field.Root required>
                          <Field.Label>Тип пробирки / транспортного материала</Field.Label>
                          <Input 
                            placeholder="Например, Криопробирка, ЭДТА" 
                            value={formData.container_type || ""} 
                            onChange={(e) => setFormData({ ...formData, container_type: e.target.value })}
                          />
                        </Field.Root>
                      </HStack>

                      <HStack gap="4" width="full">
                        <Field.Root required>
                          <Field.Label>Количество пробирок (шт)</Field.Label>
                          <Input 
                            type="number" 
                            min={1}
                            step="1"
                            placeholder="1"
                            value={formData.pbmc_count || ""} 
                            onChange={(e) => setFormData({ ...formData, pbmc_count: e.target.value ? parseInt(e.target.value, 10) : undefined })}
                          />
                        </Field.Root>
                        <Field.Root required>
                          <Field.Label>Объем материала в одной пробирке (мл)</Field.Label>
                          <Input 
                            type="number"
                            min={0.1}
                            step="0.1"
                            placeholder="Например, 1.5" 
                            value={formData.sample_volume || ""} 
                            onChange={(e) => setFormData({ ...formData, sample_volume: e.target.value })}
                          />
                        </Field.Root>
                      </HStack>

                      <Field.Root width="full">
                        <Field.Label>Диагноз и форма заболевания</Field.Label>
                        <Input 
                          placeholder="Введите диагноз"
                          value={formData.diagnosis || ""} 
                          onChange={(e) => setFormData({ ...formData, diagnosis: e.target.value })}
                        />
                      </Field.Root>
                    </VStack>

                    <Field.Root width="full">
                      <Field.Label>Дополнительные комментарии</Field.Label>
                      <Textarea 
                        placeholder="Любая дополнительная важная информация о поставке..."
                        value={formData.general_comment || ""} 
                        onChange={(e) => setFormData({ ...formData, general_comment: e.target.value })}
                      />
                    </Field.Root>

                    {currentStatus === "draft" && (
                      <Button 
                        type="button" 
                        onClick={(e) => handleStage1Submit(e)} 
                        loading={submitting} 
                        className="mt-2"
                      >
                        Отправить в биобанк
                      </Button>
                    )}
                  </VStack>
                </fieldset>
              </CardContent>
            )}
          </Card>

          <Card width="full">
            <CardHeader 
              onClick={() => {
                const isAllowed = currentStatus === "pending_lab" || currentStatus === "pending_monitor" || currentStatus === "final_closed";
                if (isAllowed) setIsStage2Open(!isStage2Open);
              }} 
              style={{ 
                cursor: (currentStatus === "pending_lab" || currentStatus === "pending_monitor" || currentStatus === "final_closed") ? "pointer" : "not-allowed", 
                userSelect: "none",
                opacity: (currentStatus === "pending_lab" || currentStatus === "pending_monitor" || currentStatus === "final_closed") ? 1 : 0.6
              }}
              _hover={(currentStatus === "pending_lab" || currentStatus === "pending_monitor" || currentStatus === "final_closed") ? { bg: "gray.50" } : undefined}
            >
              <HStack gap="2" width="full" justify="space-between">
                <HStack gap="2">
                  <ClipboardCheck size={18} className="text-gray-500" />
                  <Text fontWeight="semibold">2 Этап: Приемка и верификация (Заполняет Лаборант биобанка)</Text>
                </HStack>
                {(currentStatus === "pending_lab" || currentStatus === "pending_monitor" || currentStatus === "final_closed") && (
                  <Text fontSize="xs" color="gray.400" fontWeight="medium">
                    {isStage2Open ? "▲ Свернуть" : "▼ Развернуть"}
                  </Text>
                )}
              </HStack>
            </CardHeader>
            
            {isStage2Open && (
              <CardContent>
                <fieldset disabled={isReadOnlyStage2} style={{ border: "none", padding: 0, margin: 0, width: "100%" }}>
                  <VStack gap="4" align="start" width="full">
                    <Text fontSize="sm" color="gray.600">
                      Дата получения: {formData.receive_date ? formatDate(formData.receive_date) : "Ожидает приемки"}
                    </Text>
                    
                    <ChakraCheckbox.Root 
                      checked={formData.investigator_confirmed} 
                      onCheckedChange={(details) => setFormData({ ...formData, investigator_confirmed: !!details.checked })}
                    >
                      <ChakraCheckbox.HiddenInput />
                      <ChakraCheckbox.Control />
                      <ChakraCheckbox.Label fontSize="sm">
                        Информационное согласие (ИС) от исследователя/передающего получено
                      </ChakraCheckbox.Label>
                    </ChakraCheckbox.Root>

                    <Field.Root width="full">
                      <Field.Label>Подтверждение получения и замечания лаборанта</Field.Label>
                      <Textarea 
                        placeholder="Укажите замечания по требованиям или целостности пробирок..."
                        value={formData.lab_notes || ""} 
                        onChange={(e) => setFormData({ ...formData, lab_notes: e.target.value })}
                      />
                    </Field.Root>

                    <Button 
                      onClick={handleStage2Submit} 
                      loading={submitting} 
                      className="mt-2"
                    >
                      Подтвердить приемку образцов
                    </Button>
                  </VStack>
                </fieldset>
              </CardContent>
            )}
        </Card>

        <Card width="full">
          <CardHeader 
            onClick={() => {
              const isAllowed = currentStatus === "pending_monitor" || currentStatus === "final_closed";
              if (isAllowed) setIsStage3Open(!isStage3Open);
            }} 
            style={{ 
              cursor: (currentStatus === "pending_monitor" || currentStatus === "final_closed") ? "pointer" : "not-allowed", 
              userSelect: "none",
              opacity: (currentStatus === "pending_monitor" || currentStatus === "final_closed") ? 1 : 0.6
            }}
            _hover={(currentStatus === "pending_monitor" || currentStatus === "final_closed") ? { bg: "gray.50" } : undefined}
          >
            <HStack gap="2" width="full" justify="space-between">
              <HStack gap="2">
                <Lock size={18} className="text-gray-500" />
                <Text fontWeight="semibold">3 Этап: Финализация и закрытие формы (Заполняет Монитор)</Text>
              </HStack>
              {(currentStatus === "pending_monitor" || currentStatus === "final_closed") && (
                <Text fontSize="xs" color="gray.400" fontWeight="medium">
                  {isStage3Open ? "▲ Свернуть" : "▼ Развернуть"}
                </Text>
              )}
            </HStack>
          </CardHeader>
          
          {isStage3Open && (
            <CardContent>
              <fieldset disabled={isReadOnlyStage3} style={{ border: "none", padding: 0, margin: 0, width: "100%" }}>
                <VStack gap="4" align="start" width="full">
                  <ChakraCheckbox.Root 
                    checked={formData.monitor_checked} 
                    onCheckedChange={(details) => setFormData({ ...formData, monitor_checked: !!details.checked })}
                  >
                    <ChakraCheckbox.HiddenInput />
                    <ChakraCheckbox.Control />
                    <ChakraCheckbox.Label fontSize="sm">
                      Информационное согласие (ИС) проверено монитором исследования
                    </ChakraCheckbox.Label>
                  </ChakraCheckbox.Root>

                  <Button 
                    onClick={handleStage3Submit} 
                    loading={submitting} 
                    variant="solid" 
                    colorPalette="red" 
                    className="mt-2"
                  >
                    Утвердить и финализировать форму
                  </Button>
                </VStack>
              </fieldset>
            </CardContent>
          )}
        </Card>
        </>
      )}  
      {!isFormVisible && (
      <Box width="100%" p={6} borderWidth="1px" borderRadius="xl" bg="white" boxShadow="sm" mb={10}>
        <HStack justify="space-between" mb={6}>
          <Box>
            <Text fontSize="lg" fontWeight="semibold" mb={1}>Журнал зарегистрированных передач</Text>
            <Text color="gray.500" fontSize="sm">Всего записей в базе данных: {totalCount}</Text>
          </Box>
          <Button 
            size="sm" 
            onClick={() => {
              setFormData({
                id: "",
                status_id: "",
                status_name: "draft",
                from_location_id: "",
                to_location_id: initialToLocationId,
                institution_name: "",
                protocol_number: "",
                delivery_type: "single",
                temperature_condition: "ambient",
                estimated_arrival_time: "",
                bulk_file_url: "",
                transfer_date: "",
                patient_number: "",
                aliquot_number: "",
                biomaterial_type_id: "",
                container_type: "",
                sample_volume: "",
                diagnosis: "",
                general_comment: "",
                pbmc_count: 1,
                serum_count: 1,
                blood_count: 1,
                receive_date: null,
                investigator_confirmed: false,
                lab_notes: "",
                monitor_checked: false,
                reviewed_by: null,
                received_by: null,
                created_at: "",
                updated_at: ""
              });
              setIsStage1Open(true);
              setIsStage2Open(false);
              setIsStage3Open(false);
              setIsFormVisible(true);
            }}
          >
            + Создать новый акт
          </Button>
        </HStack>
        
        {transfersLoading ? (
          <HStack p={5} justify="center">
            <Spinner size="md" />
            <Text color="gray.500">Загрузка журнала из базы данных...</Text>
          </HStack>
        ) : allTransfers.length === 0 ? (
          <Text color="gray.400" py={6} textAlign="center">В системе пока нет созданных актов передачи.</Text>
        ) : (
          <>
            <Box overflowX="auto" borderWidth="1px" borderRadius="lg" borderColor="gray.200" mb={4}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid #E2E8F0", textAlign: "left", background: "#F8FAFC" }}>
                    <th style={{ padding: "12px 10px" }}>Дата создания</th>
                    <th style={{ padding: "12px 10px" }}>№ Протокола</th>
                    <th style={{ padding: "12px 10px" }}>Учреждение</th>
                    <th style={{ padding: "12px 10px" }}>Тип</th>
                    <th style={{ padding: "12px 10px", textAlign: "center" }}>Пробирки</th>
                    <th style={{ padding: "12px 10px" }}>Текущий статус</th>
                    <th style={{ padding: "12px 10px", textAlign: "right" }}>Действие</th>
                  </tr>
                </thead>
                <tbody>
                  {allTransfers.map((item) => {
                    const urlId = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '').get("id");
                    const isCurrentActive = (transferId || urlId) === item.id;
                    const statusCode = item.status_name || "draft";
                    
                    let badgeColor = "gray";
                    if (statusCode === "draft") badgeColor = "blue";
                    else if (statusCode === "pending_lab") badgeColor = "orange";
                    else if (statusCode === "pending_monitor") badgeColor = "purple";
                    else if (statusCode === "final_closed") badgeColor = "green";
                    else if (statusCode === "stored") badgeColor = "teal";

                    const currentDbStatus = statuses.find(s => s.name === statusCode);
                    const displayRussianText = currentDbStatus ? currentDbStatus.description : statusCode;

                    return (
                      <tr 
                        key={item.id} 
                        style={{ 
                          borderBottom: "1px solid #E2E8F0",
                          background: isCurrentActive ? "#F0FDF4" : "transparent",
                          cursor: "pointer",
                          transition: "background-color 0.2s"
                        }}
                        onMouseEnter={(e) => { if (!isCurrentActive) e.currentTarget.style.backgroundColor = "#F8FAFC"; }}
                        onMouseLeave={(e) => { if (!isCurrentActive) e.currentTarget.style.backgroundColor = "transparent"; }}
                      >
                        <td style={{ padding: "12px 10px" }}>
                          {item.created_at ? new Date(item.created_at).toLocaleDateString("ru-RU") : "—"}
                        </td>
                        <td style={{ padding: "12px 10px", fontWeight: "bold" }}>
                          {item.protocol_number || "—"}
                        </td>
                        <td style={{ padding: "12px 10px" }}>
                          {item.institution_name || "—"}
                        </td>
                        <td style={{ padding: "12px 10px" }}>
                          <Badge variant="outline">
                            {item.delivery_type === "single" ? "Одиночная" : "Массовая"}
                          </Badge>
                        </td>
                        <td style={{ padding: "12px 10px", textAlign: "center", fontWeight: "bold" }}>
                          <Text as="span" color="blue.600">{item.pbmc_count || 0}</Text>
                        </td>
                        <td style={{ padding: "12px 10px" }}>
                          <Badge variant="outline" colorPalette={badgeColor}>
                            {displayRussianText}
                          </Badge>
                        </td>
                        <td style={{ padding: "12px 10px", textAlign: "right" }}>
                          <Button 
                              size="xs"
                              variant={isCurrentActive ? "solid" : "outline"}
                              onClick={async () => {
                                try {
                                  window.history.pushState(null, "", `/?id=${item.id}`);
                                  
                                  const data = await transfersApi.getById(item.id);
                                  
                                  const formatDateTimeLocal = (dateStr:  string | null | undefined) => {
                                    if (!dateStr) return "";
                                    const d = new Date(dateStr);
                                    if (Number.isNaN(d.getTime())) return "";
                                    return d.toISOString().slice(0, 16);
                                  };

                                  setFormData({
                                    ...data,
                                    transfer_date: formatDateTimeLocal(data.transfer_date),
                                    sample_volume: data.sample_volume !== null && data.sample_volume !== undefined ? String(data.sample_volume) : ""
                                  });
                                  
                                  const status = data.status_name || "draft";
                                  setIsStage1Open(status === "draft");
                                  setIsStage2Open(status === "pending_lab");
                                  setIsStage3Open(status === "pending_monitor");
                                  setIsFormVisible(true);
                                  
                                } catch (error) {
                                  console.error("Ошибка при открытии акта:", error);
                                  alert("Не удалось загрузить актуальные данные акта с сервера.");
                                }
                              }}
                            >
                              {isCurrentActive ? "Открыт" : "Открыть акт"}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Box>

            <HStack justify="space-between" align="center" mt={4}>
              <Text fontSize="sm" color="gray.600">
                Страница {currentPage} из {Math.ceil(totalCount / pageSize) || 1}
              </Text>
              <HStack gap={2}>
                <Button
                  onClick={() => loadTransfersList(currentPage - 1)}
                  disabled={currentPage === 1}
                >
                  Назад
                </Button>
                <Button
                  onClick={() => loadTransfersList(currentPage + 1)}
                  disabled={currentPage >= Math.ceil(totalCount / pageSize)}
                >
                  Вперед
                </Button>
              </HStack>
            </HStack>
          </>
        )}
      </Box>
    )}
    </VStack>
  );
}