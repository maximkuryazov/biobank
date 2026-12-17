import {
  Badge,
  Box,
  Button,
  Card,
  Field,
  HStack,
  Input,
  NativeSelect,
  Table,
  Text,
  Textarea,
  VStack,
} from "@chakra-ui/react";
import { Plus, Send, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toaster } from "@/components/ui/toaster";
import { locationsApi } from "@/lib/api/locations";
import { projectsApi } from "@/lib/api/projects";
import { type BackendSample, samplesApi } from "@/lib/api/samples";
import {
  type Transfer,
  type TransferFilters,
  transfersApi,
} from "@/lib/api/transfers";
import { formatDate } from "@/utils/sampleUtils";

interface SelectedSample {
  barcode: string;
  sample: BackendSample;
}

interface ProjectOption {
  id: string;
  campaign: string;
}

interface LocationOption {
  id: string;
  name: string;
}

export function MoveAliquots() {
  const [barcodeInput, setBarcodeInput] = useState("");
  const [selectedSamples, setSelectedSamples] = useState<SelectedSample[]>([]);
  const [destination, setDestination] = useState("");
  const [notes, setNotes] = useState("");
  const [isTransferring, setIsTransferring] = useState(false);

  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [transfersTotal, setTransfersTotal] = useState(0);
  const [isLoadingTransfers, setIsLoadingTransfers] = useState(true);

  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [filterProject, setFilterProject] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [filterDestination, setFilterDestination] = useState("");

  const loadProjects = useCallback(async () => {
    const result = await projectsApi.getAll();
    setProjects(result.data.map((p) => ({ id: p.id, campaign: p.campaign })));
  }, []);

  const loadLocations = useCallback(async () => {
    const result = await locationsApi.getAll({ limit: 1000 });
    setLocations(result.data.map((l) => ({ id: l.id, name: l.name })));
  }, []);

  const loadTransfers = useCallback(async () => {
    setIsLoadingTransfers(true);
    const filters: TransferFilters = { limit: 100 };
    if (filterDestination) filters.to_location_id = filterDestination;

    const result = await transfersApi.getAll(filters);

    let filtered = result.data;
    if (filterDate) {
      filtered = filtered.filter((t) => {
        const transferDateStr = new Date(t.transfer_date)
          .toISOString()
          .split("T")[0];
        return transferDateStr === filterDate;
      });
    }
    if (filterProject) {
      filtered = filtered.filter(
        (t) => t.sample?.project_name === filterProject,
      );
    }

    setTransfers(filtered);
    setTransfersTotal(filtered.length);
    setIsLoadingTransfers(false);
  }, [filterProject, filterDate, filterDestination]);

  useEffect(() => {
    loadProjects();
    loadLocations();
    loadTransfers();
  }, [loadProjects, loadLocations, loadTransfers]);

  const handleAddBarcode = async () => {
    const trimmed = barcodeInput.trim();
    if (!trimmed) {
      toaster.create({
        title: "Ошибка",
        description: "Введите код",
        type: "error",
      });
      return;
    }

    if (selectedSamples.some((s) => s.barcode === trimmed)) {
      toaster.create({
        title: "Внимание",
        description: "Этот код уже в списке",
        type: "warning",
      });
      setBarcodeInput("");
      return;
    }

    const result = await samplesApi.getAll({ aliquot_number: trimmed });
    if (result.data.length === 0) {
      toaster.create({
        title: "Ошибка",
        description: "Образец не найден в системе",
        type: "error",
      });
      setBarcodeInput("");
      return;
    }

    const sample = result.data[0];
    if (sample.status_name === "transferred") {
      toaster.create({
        title: "Внимание",
        description: "Образец уже передан",
        type: "warning",
      });
      setBarcodeInput("");
      return;
    }

    setSelectedSamples([...selectedSamples, { barcode: trimmed, sample }]);
    setBarcodeInput("");
  };

  const handleRemoveSample = (barcode: string) => {
    setSelectedSamples(selectedSamples.filter((s) => s.barcode !== barcode));
  };

  const handleTransfer = async () => {
    if (selectedSamples.length === 0) {
      toaster.create({
        title: "Ошибка",
        description: "Добавьте образцы для передачи",
        type: "error",
      });
      return;
    }

    if (!destination) {
      toaster.create({
        title: "Ошибка",
        description: "Выберите место назначения",
        type: "error",
      });
      return;
    }

    setIsTransferring(true);

    const result = await transfersApi.bulkTransfer({
      sample_ids: selectedSamples.map((s) => s.sample.id),
      to_location_id: destination,
      notes: notes || undefined,
    });

    setIsTransferring(false);

    if (result.not_found.length > 0) {
      toaster.create({
        title: "Внимание",
        description: `Не найдены: ${result.not_found.join(", ")}`,
        type: "warning",
      });
    }

    const destName =
      locations.find((l) => l.id === destination)?.name ?? destination;
    toaster.create({
      title: "Успех",
      description: `Передано ${result.transferred} образец(ов) в ${destName}`,
      type: "success",
    });

    setSelectedSamples([]);
    setDestination("");
    setNotes("");
    loadTransfers();
  };

  return (
    <VStack gap={{ base: "4", md: "6" }} width="full" align="start">
      <Card.Root
        width="full"
        borderWidth="1px"
        padding="4"
        borderColor="gray.200"
        boxShadow="sm"
      >
        <Card.Header>
          <VStack align="start" gap="1" width="full">
            <Card.Title>Сканер штрих-кодов</Card.Title>
            <Card.Description>Введите коды образцов</Card.Description>
          </VStack>
        </Card.Header>
        <Card.Body>
          <VStack gap="3" width="full">
            <Field.Root width="full">
              <Field.Label>Код образца</Field.Label>
              <HStack width="full">
                <Input
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleAddBarcode();
                    }
                  }}
                  placeholder="Введите код и нажмите Enter..."
                  size="md"
                />
                <Button
                  onClick={handleAddBarcode}
                  colorPalette="blue"
                  size="md"
                >
                  <Plus size={16} />
                </Button>
              </HStack>
            </Field.Root>

            {selectedSamples.length > 0 && (
              <Box
                width="full"
                borderWidth="1px"
                borderColor="blue.200"
                borderRadius="md"
                padding="3"
                backgroundColor="blue.50"
              >
                <Text
                  fontSize="sm"
                  fontWeight="600"
                  color="blue.700"
                  marginBottom="2"
                >
                  Добавлено образцов: {selectedSamples.length}
                </Text>
                <VStack gap="1" align="start" width="full">
                  {selectedSamples.map((item) => (
                    <HStack
                      key={item.barcode}
                      justify="space-between"
                      width="full"
                      paddingX="2"
                    >
                      <Text fontSize="sm" color="blue.600">
                        {item.barcode}
                      </Text>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => handleRemoveSample(item.barcode)}
                        colorPalette="red"
                      >
                        <Trash2 size={14} />
                      </Button>
                    </HStack>
                  ))}
                </VStack>
              </Box>
            )}
          </VStack>
        </Card.Body>
      </Card.Root>

      {selectedSamples.length > 0 && (
        <Card.Root
          width="full"
          borderWidth="1px"
          padding="4"
          borderColor="gray.200"
          boxShadow="sm"
        >
          <Card.Header>
            <VStack align="start" gap="1" width="full">
              <Card.Title>
                Выбранные образцы ({selectedSamples.length})
              </Card.Title>
              <Card.Description>
                Укажите место назначения для передачи
              </Card.Description>
            </VStack>
          </Card.Header>
          <Card.Body>
            <VStack gap="4" width="full" align="stretch">
              <Box overflowX={{ base: "auto", md: "visible" }} width="full">
                <Table.Root size="sm" striped>
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeader>Код образца</Table.ColumnHeader>
                      <Table.ColumnHeader>Проект</Table.ColumnHeader>
                      <Table.ColumnHeader>Расположение</Table.ColumnHeader>
                      <Table.ColumnHeader>Статус</Table.ColumnHeader>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {selectedSamples.map((item) => (
                      <Table.Row key={item.barcode}>
                        <Table.Cell>{item.sample.aliquot_number}</Table.Cell>
                        <Table.Cell>
                          <Text fontSize="sm" color="gray.700">
                            {item.sample.project_name}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text fontSize="sm" color="gray.700">
                            {item.sample.location_name || "Не указана"}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Badge colorPalette="green" size="sm">
                            {item.sample.status_name || "stored"}
                          </Badge>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              </Box>

              <HStack gap="4" width="full" flexWrap="wrap">
                <Field.Root flex="1" minW="200px">
                  <Field.Label>Куда передать</Field.Label>
                  <NativeSelect.Root>
                    <NativeSelect.Field
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                    >
                      <option value="">Выберите...</option>
                      {locations.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </NativeSelect.Field>
                  </NativeSelect.Root>
                </Field.Root>

                <Field.Root flex="2" minW="300px">
                  <Field.Label>Примечание</Field.Label>
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Комментарий к передаче..."
                    rows={1}
                  />
                </Field.Root>
              </HStack>

              <HStack
                justify="flex-end"
                gap="3"
                width="full"
                paddingTop="4"
                borderTopWidth="1px"
                borderTopColor="gray.200"
              >
                <Button
                  variant="outline"
                  onClick={() => setSelectedSamples([])}
                  size={{ base: "sm", md: "md" }}
                >
                  Очистить
                </Button>
                <Button
                  onClick={handleTransfer}
                  colorPalette="red"
                  size={{ base: "sm", md: "md" }}
                  loading={isTransferring}
                >
                  <Send size={16} />
                  Отправить за пределы лабы
                </Button>
              </HStack>
            </VStack>
          </Card.Body>
        </Card.Root>
      )}

      <Card.Root
        width="full"
        borderWidth="1px"
        padding="4"
        borderColor="gray.200"
        boxShadow="sm"
      >
        <Card.Header>
          <VStack align="start" gap="1" width="full">
            <Card.Title>Переданные образцы ({transfersTotal})</Card.Title>
            <Card.Description>
              История передачи образцов за пределы лаборатории
            </Card.Description>
          </VStack>
        </Card.Header>
        <Card.Body>
          <VStack gap="4" width="full" align="stretch">
            <Box
              width="full"
              borderWidth="1px"
              borderColor="gray.200"
              borderRadius="md"
              padding="4"
              backgroundColor="gray.50"
            >
              <Text
                fontSize="sm"
                fontWeight="600"
                color="gray.700"
                marginBottom="3"
              >
                Фильтры
              </Text>
              <HStack
                width="full"
                gap="3"
                align="flex-start"
                flexWrap={{ base: "wrap", md: "nowrap" }}
              >
                <Field.Root
                  width={{ base: "full", md: "auto" }}
                  flex="1"
                  minW="200px"
                >
                  <Field.Label fontSize="xs">Проект</Field.Label>
                  <NativeSelect.Root>
                    <NativeSelect.Field
                      value={filterProject}
                      onChange={(e) => setFilterProject(e.target.value)}
                    >
                      <option value="">Все проекты</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.campaign}>
                          {p.campaign}
                        </option>
                      ))}
                    </NativeSelect.Field>
                  </NativeSelect.Root>
                </Field.Root>

                <Field.Root
                  width={{ base: "full", md: "auto" }}
                  flex="1"
                  minW="200px"
                >
                  <Field.Label fontSize="xs">Дата</Field.Label>
                  <Input
                    type="date"
                    value={filterDate}
                    onChange={(e) => setFilterDate(e.target.value)}
                  />
                </Field.Root>

                <Field.Root
                  width={{ base: "full", md: "auto" }}
                  flex="1"
                  minW="200px"
                >
                  <Field.Label fontSize="xs">Куда передан</Field.Label>
                  <NativeSelect.Root>
                    <NativeSelect.Field
                      value={filterDestination}
                      onChange={(e) => setFilterDestination(e.target.value)}
                    >
                      <option value="">Все места</option>
                      {locations.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </NativeSelect.Field>
                  </NativeSelect.Root>
                </Field.Root>

                <Button
                  onClick={() => {
                    setFilterProject("");
                    setFilterDate("");
                    setFilterDestination("");
                  }}
                  variant="outline"
                  size="sm"
                  alignSelf="flex-end"
                >
                  Сброс
                </Button>
              </HStack>
            </Box>

            {isLoadingTransfers ? (
              <Box
                width="full"
                padding="8"
                textAlign="center"
                backgroundColor="gray.50"
                borderRadius="md"
              >
                <Text fontSize="sm" color="gray.500">
                  Загрузка...
                </Text>
              </Box>
            ) : transfers.length > 0 ? (
              <Box overflowX={{ base: "auto", md: "visible" }} width="full">
                <Table.Root size="sm" striped>
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeader>Код образца</Table.ColumnHeader>
                      <Table.ColumnHeader>Проект</Table.ColumnHeader>
                      <Table.ColumnHeader>
                        Расположение (последнее)
                      </Table.ColumnHeader>
                      <Table.ColumnHeader>Куда передан</Table.ColumnHeader>
                      <Table.ColumnHeader>Дата передачи</Table.ColumnHeader>
                      <Table.ColumnHeader>Кто передал</Table.ColumnHeader>
                      <Table.ColumnHeader>Статус</Table.ColumnHeader>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {transfers.map((transfer) => (
                      <Table.Row key={transfer.id}>
                        <Table.Cell>
                          <Text fontSize="sm" fontWeight="600" color="gray.700">
                            {transfer.sample?.aliquot_number || "—"}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text fontSize="sm" color="gray.600">
                            {transfer.sample?.project_name || "—"}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text fontSize="sm" color="gray.600">
                            {transfer.from_location_name || "—"}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text fontSize="sm" fontWeight="600" color="blue.700">
                            {transfer.to_location_name}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text fontSize="sm" color="gray.600">
                            {formatDate(transfer.transfer_date)}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text fontSize="sm" color="gray.600">
                            {transfer.initiated_by}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Badge colorPalette="purple" size="sm">
                            Передан
                          </Badge>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              </Box>
            ) : (
              <Box
                width="full"
                padding="8"
                textAlign="center"
                backgroundColor="gray.50"
                borderRadius="md"
              >
                <Text fontSize="sm" color="gray.500">
                  Нет переданных образцов
                </Text>
              </Box>
            )}
          </VStack>
        </Card.Body>
      </Card.Root>
    </VStack>
  );
}
