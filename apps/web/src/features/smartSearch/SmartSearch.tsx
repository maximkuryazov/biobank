"use client";

import {
  Badge,
  Box,
  Card,
  Grid,
  GridItem,
  HStack,
  Input,
  NativeSelect,
  Table,
  Text,
  Textarea,
  VStack,
} from "@chakra-ui/react";
import { Download, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { toaster } from "@/components/ui/toaster";
import {
  StandVisualization,
  type StandVisualizationColumn,
} from "@/components/StandVisualization";
import { useReferenceData } from "@/contexts/ReferenceDataContext";
import type { BackendSample, SampleFilters } from "@/lib/api/samples";
import { samplesApi } from "@/lib/api/samples";
import { standsApi } from "@/lib/api/stands";

interface FoundSample {
  id: string;
  aliquot_number: string;
  patient_number: string;
  biomaterial_type_id: string;
  biomaterial_type_name: string;
  project_id: string;
  project_name: string;
  location_id: string;
  location_name: string;
  biobank_storage_id: string;
  biobank_storage_name: string;
  rack: string;
  shelf: string;
  cell: string;
  stand_id: string;
  stand_barcode: string;
  stand_rows: number | null;
  stand_columns: number | null;
  stand_capacity: number | null;
  rack_position: string;
  lvl: string;
  is_reserved: boolean;
}

interface StandGroup {
  standCode: string;
  samples: FoundSample[];
}

interface LocationGroup {
  location: string;
  storage: string;
  rack: string;
  shelf: string;
  cell: string;
  stands: StandGroup[];
}

const smartSearchTableColumns: StandVisualizationColumn<FoundSample>[] = [
  { key: "aliquot", header: "ШК", isMono: true, render: (s) => s.aliquot_number },
  { key: "patient", header: "Пациент", render: (s) => s.patient_number },
  { key: "type", header: "Тип", render: (s) => s.biomaterial_type_name },
  { key: "project", header: "Проект", render: (s) => s.project_name },
  { key: "location", header: "Лаборатория", render: (s) => s.location_name },
  {
    key: "storage",
    header: "Морозильник",
    render: (s) => s.biobank_storage_name,
  },
  { key: "stand", header: "Штатив", isMono: true, render: (s) => s.stand_barcode },
  { key: "position", header: "Позиция", render: (s) => s.rack_position },
];

function LocationStep({
  group,
  stepNumber: _stepNumber,
}: {
  group: LocationGroup;
  stepNumber: number;
}) {
  return (
    <Card.Root
      borderWidth="1px"
      borderColor="#D8E3EA"
      backgroundColor="#F8FAFC"
    >
      <Card.Header pb="2">
        <HStack gap="3">
          <VStack align="start" gap="0">
            <Text fontWeight="bold" fontSize="lg">
              {group.location || "Без локации"}
            </Text>
            <Text fontSize="sm" color="#475569">
              {[
                group.storage,
                `рэк ${group.rack}`,
                `полка ${group.shelf}`,
                `ячейка ${group.cell}`,
              ]
                .filter(Boolean)
                .join(" → ")}
            </Text>
          </VStack>
        </HStack>
      </Card.Header>
      <Card.Body pt="2">
        <VStack gap="4" align="stretch">
          {group.stands.map((stand) => (
            <StandVisualization
              key={stand.standCode}
              standCode={stand.standCode}
              samples={stand.samples}
              rows={stand.samples[0]?.stand_rows}
              columns={stand.samples[0]?.stand_columns}
              capacity={stand.samples[0]?.stand_capacity}
              tableColumns={smartSearchTableColumns}
            />
          ))}
        </VStack>
      </Card.Body>
    </Card.Root>
  );
}

async function downloadSamplesXlsx(
  sampleIds: string[],
  sheetName: string,
  filenamePrefix: string,
) {
  const blob = await samplesApi.exportSearchResults(sampleIds, sheetName);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  link.href = url;
  link.download = `${filenamePrefix}_${ts}.xlsx`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function exportResultsToExcel(groups: LocationGroup[]) {
  const samples = groups.flatMap((g) => g.stands.flatMap((st) => st.samples));
  try {
    await downloadSamplesXlsx(samples.map((s) => s.id), "Поиск", "smart-search");
  } catch {
    toaster.create({
      title: "Ошибка",
      description: "Не удалось скачать файл",
      type: "error",
    });
  }
}

async function exportSuggestedToExcel(samples: FoundSample[]) {
  try {
    await downloadSamplesXlsx(
      samples.map((s) => s.id),
      "Предположительные",
      "suggested",
    );
  } catch {
    toaster.create({
      title: "Ошибка",
      description: "Не удалось скачать файл",
      type: "error",
    });
  }
}

function mapToFound(s: BackendSample): FoundSample {
  return {
    id: s.id,
    aliquot_number: s.aliquot_number,
    patient_number: s.patient_number || "",
    biomaterial_type_id: s.biomaterial_type_id,
    biomaterial_type_name: s.biomaterial_type_name,
    project_id: s.project_id,
    project_name: s.project_name,
    location_id: s.location_id ?? "",
    location_name: s.location_name ?? "",
    biobank_storage_id: s.biobank_storage_id ?? "",
    biobank_storage_name: s.biobank_storage_name ?? "",
    rack: s.rack || "",
    shelf: s.shelf || "",
    cell: s.cell || "",
    stand_id: s.stand_id ?? "",
    stand_barcode: s.stand_barcode ?? "",
    stand_rows: s.stand_rows,
    stand_columns: s.stand_columns,
    stand_capacity: s.stand_capacity,
    rack_position: s.rack_position || "",
    lvl: s.lvl ?? "",
    is_reserved: s.is_reserved ?? false,
  };
}

function groupSamples(samples: FoundSample[]): LocationGroup[] {
  const locationMap = new Map<string, LocationGroup>();

  for (const sample of samples) {
    const key = `${sample.location_name}|${sample.biobank_storage_name}|${sample.rack}|${sample.shelf}|${sample.cell}`;

    if (!locationMap.has(key)) {
      locationMap.set(key, {
        location: sample.location_name,
        storage: sample.biobank_storage_name,
        rack: sample.rack,
        shelf: sample.shelf,
        cell: sample.cell,
        stands: [],
      });
    }

    const group = locationMap.get(key)!;
    const standCode = sample.stand_barcode;
    let standGroup = group.stands.find((s) => s.standCode === standCode);

    if (!standGroup) {
      standGroup = {
        standCode,
        samples: [],
      };
      group.stands.push(standGroup);
    }

    standGroup.samples.push(sample);
  }

  return Array.from(locationMap.values()).sort((a, b) =>
    `${a.location}${a.rack}${a.shelf}`.localeCompare(
      `${b.location}${b.rack}${b.shelf}`,
    ),
  );
}

type SearchMode = "barcode" | "patient" | "lvl" | "stand";

export function SmartSearch() {
  const [searchMode, setSearchMode] = useState<SearchMode>("barcode");
  const [inputValue, setInputValue] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [biomaterialFilter, setBiomaterialFilter] = useState("");
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [includeReserved, setIncludeReserved] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState<LocationGroup[]>([]);
  const [notFound, setNotFound] = useState<string[]>([]);
  const [suggestedSamples, setSuggestedSamples] = useState<FoundSample[]>([]);
  const [suggestedTotal, setSuggestedTotal] = useState(0);

  const { projects, biomaterials, locations } = useReferenceData();
  const [standMap, setStandMap] = useState<Map<string, string>>(new Map());
  const [allStands, setAllStands] = useState<{ id: string; barcode: string }[]>(
    [],
  );
  const [locationFilter, setLocationFilter] = useState("");
  const [standQuery, setStandQuery] = useState("");
  const [selectedStands, setSelectedStands] = useState<string[]>([]);

  useEffect(() => {
    standsApi
      .getAll()
      .then((resp) => {
        const list = Array.isArray(resp) ? resp : [];
        const map = new Map<string, string>();
        for (const s of list) {
          map.set(s.barcode.trim().toLowerCase(), s.id);
        }
        setStandMap(map);
        setAllStands(list.map((s) => ({ id: s.id, barcode: s.barcode })));
      })
      .catch(() => {});
  }, []);

  const standSuggestions = standQuery.trim()
    ? allStands
        .filter(
          (s) =>
            s.barcode.toLowerCase().includes(standQuery.trim().toLowerCase()) &&
            !selectedStands.includes(s.barcode),
        )
        .slice(0, 20)
    : [];

  const addStand = (barcode: string) => {
    if (selectedStands.includes(barcode)) return;
    setSelectedStands((prev) => [...prev, barcode]);
    setStandQuery("");
  };

  const removeStand = (barcode: string) => {
    setSelectedStands((prev) => prev.filter((b) => b !== barcode));
  };

  useEffect(() => {
    const q = standQuery.trim();
    if (!q) return;
    const exactMatch = allStands.find(
      (s) => s.barcode.toLowerCase() === q.toLowerCase(),
    );
    if (exactMatch) {
      addStand(exactMatch.barcode);
    }
  }, [standQuery, allStands]);

  const handleSearch = async () => {
    const codes =
      searchMode === "stand"
        ? selectedStands
        : inputValue
            .split(/[,\n\s]+/)
            .map((c) => c.trim())
            .filter(Boolean);

    if (codes.length === 0) {
      toaster.create({
        title: "Введите данные",
        description:
          searchMode === "barcode"
            ? "Вставьте список штрихкодов"
            : searchMode === "patient"
              ? "Вставьте список номеров пациентов"
              : searchMode === "lvl"
                ? "Вставьте список ЛВЛ-кодов"
                : "Выберите хотя бы один штатив",
        type: "error",
      });
      return;
    }

    setIsSearching(true);
    setResults([]);
    setNotFound([]);
    setSuggestedSamples([]);
    setSuggestedTotal(0);

    try {
      if (searchMode === "barcode") {
        await searchByBarcodes(codes);
      } else if (searchMode === "patient") {
        await searchByPatients(codes);
      } else if (searchMode === "lvl") {
        await searchByLvls(codes);
      } else {
        await searchByStands(codes);
      }
    } catch (_error) {
      toaster.create({
        title: "Ошибка",
        description: "Не удалось выполнить поиск",
        type: "error",
      });
    } finally {
      setIsSearching(false);
    }
  };

  const buildBaseFilters = (): SampleFilters => {
    const filters: SampleFilters = {};
    if (projectFilter) filters.project_id = projectFilter;
    if (biomaterialFilter) filters.biomaterial_type_id = biomaterialFilter;
    if (locationFilter) filters.location_id = locationFilter;
    if (includeDeleted) filters.include_deleted = true;
    if (includeReserved) filters.include_reserved = true;
    return filters;
  };

  const applyClientFilters = (samples: FoundSample[]): FoundSample[] => {
    return samples;
  };

  const searchByBarcodes = async (codes: string[]) => {
    let foundSamples: FoundSample[] = [];
    try {
      const filters: SampleFilters = {
        ...buildBaseFilters(),
        aliquot_numbers: codes,
        limit: 1000,
      };
      const response = await samplesApi.getAll(filters);
      foundSamples = response.data.map(mapToFound);
    } catch {
      setNotFound(codes);
      return;
    }

    const filtered = applyClientFilters(foundSamples);
    const exactFound = filtered.filter((s) => codes.includes(s.aliquot_number));
    const suggested = filtered.filter((s) => !codes.includes(s.aliquot_number));
    const notFoundCodes = codes.filter(
      (code) => !filtered.some((s) => s.aliquot_number.includes(code)),
    );

    if (exactFound.length > 0) {
      setResults(groupSamples(exactFound));
    }

    if (suggested.length > 0) {
      setSuggestedTotal(suggested.length);
      setSuggestedSamples(suggested);
    }

    setNotFound(notFoundCodes);

    if (filtered.length > 0) {
      toaster.create({
        title: "Найдено",
        description: `${filtered.length} из ${codes.length} образцов`,
        type: "success",
      });
    }
  };

  const searchByLvls = async (lvls: string[]) => {
    let foundSamples: FoundSample[] = [];
    try {
      const filters: SampleFilters = {
        ...buildBaseFilters(),
        lvls,
        limit: 1000,
      };
      const response = await samplesApi.getAll(filters);
      foundSamples = response.data.map(mapToFound);
    } catch {
      setNotFound(lvls);
      return;
    }

    const filtered = applyClientFilters(foundSamples);
    const notFoundCodes = lvls.filter(
      (lvl) => !filtered.some((s) => s.lvl === lvl),
    );

    if (filtered.length > 0) {
      setResults(groupSamples(filtered));
      toaster.create({
        title: "Найдено",
        description: `${filtered.length} из ${lvls.length} образцов`,
        type: "success",
      });
    }

    setNotFound(notFoundCodes);
  };

  const searchByStands = async (standBarcodes: string[]) => {
    const allFound: FoundSample[] = [];
    const notFoundCodes: string[] = [];

    for (const barcode of standBarcodes) {
      const standId = standMap.get(barcode.trim().toLowerCase());
      if (!standId) {
        notFoundCodes.push(barcode);
        continue;
      }
      try {
        const filters: SampleFilters = {
          ...buildBaseFilters(),
          stand_id: standId,
          limit: 1000,
        };
        const response = await samplesApi.getAll(filters);
        if (response.data.length > 0) {
          allFound.push(...response.data.map(mapToFound));
        }
      } catch {
        notFoundCodes.push(barcode);
      }
    }

    const filtered = applyClientFilters(allFound);

    if (filtered.length > 0) {
      setResults(groupSamples(filtered));
      toaster.create({
        title: "Найдено",
        description: `${filtered.length} образцов в ${standBarcodes.length - notFoundCodes.length} штативах`,
        type: "success",
      });
    }

    setNotFound(notFoundCodes);
  };

  const searchByPatients = async (patientNumbers: string[]) => {
    let allFound: FoundSample[] = [];
    try {
      const filters: SampleFilters = {
        ...buildBaseFilters(),
        patient_numbers: patientNumbers,
        limit: 1000,
      };
      const response = await samplesApi.getAll(filters);
      allFound = response.data.map(mapToFound);
    } catch {
      setNotFound(patientNumbers);
      return;
    }

    const uniqueMap = new Map<string, FoundSample>();
    for (const s of allFound) {
      uniqueMap.set(s.id, s);
    }
    const unique = applyClientFilters(Array.from(uniqueMap.values()));

    const exact = unique.filter((s) =>
      patientNumbers.includes(s.patient_number),
    );
    const suggested = unique.filter(
      (s) => !patientNumbers.includes(s.patient_number),
    );
    const notFoundCodes = patientNumbers.filter(
      (pn) => !unique.some((s) => s.patient_number.includes(pn)),
    );

    if (exact.length > 0) {
      setResults(groupSamples(exact));
      toaster.create({
        title: "Найдено",
        description: `${exact.length} образцов для ${patientNumbers.length - notFoundCodes.length} пациентов`,
        type: "success",
      });
    }

    if (suggested.length > 0) {
      setSuggestedTotal(suggested.length);
      setSuggestedSamples(suggested);
    }

    setNotFound(notFoundCodes);
  };

  return (
    <VStack gap="3" width="full" align="start">
      <Card.Root
        width="full"
        backgroundColor="#FFFFFF"
        borderColor="#D8E3EA"
        borderWidth="1px"
        boxShadow="0 8px 24px rgba(15, 23, 42, 0.06)"
      >
        <Card.Header backgroundColor="#F8FAFC" pb="3">
          <Card.Title color="#0F172A">
            <HStack gap="2">
              <Box color="#0F766E">
                <Search size={20} />
              </Box>
              <span>Умный поиск</span>
            </HStack>
          </Card.Title>
          <Card.Description color="#475569">
            Поиск по штрихкодам или номерам пациентов. Batch-ввод через запятую
            или с новой строки.
          </Card.Description>
        </Card.Header>
        <Card.Body pt="3">
          <VStack gap="4" align="stretch">
            <HStack gap="3">
              <Button
                variant={searchMode === "barcode" ? "solid" : "outline"}
                colorPalette={searchMode === "barcode" ? "teal" : "gray"}
                size="sm"
                onClick={() => setSearchMode("barcode")}
              >
                По ШК образца
              </Button>
              <Button
                variant={searchMode === "patient" ? "solid" : "outline"}
                colorPalette={searchMode === "patient" ? "teal" : "gray"}
                size="sm"
                onClick={() => setSearchMode("patient")}
              >
                По № пациента
              </Button>
              <Button
                variant={searchMode === "lvl" ? "solid" : "outline"}
                colorPalette={searchMode === "lvl" ? "teal" : "gray"}
                size="sm"
                onClick={() => setSearchMode("lvl")}
              >
                По ЛВЛ
              </Button>
              <Button
                variant={searchMode === "stand" ? "solid" : "outline"}
                colorPalette={searchMode === "stand" ? "teal" : "gray"}
                size="sm"
                onClick={() => setSearchMode("stand")}
              >
                По штативу
              </Button>
            </HStack>

            <Grid templateColumns={{ base: "1fr", md: "1fr 1fr" }} gap="3">
              <GridItem>
                <Text fontSize="xs" color="#64748B" mb="1">
                  Проект
                </Text>
                <NativeSelect.Root size="sm">
                  <NativeSelect.Field
                    value={projectFilter}
                    onChange={(e) => setProjectFilter(e.target.value)}
                    borderColor="#D8E3EA"
                    height="36px"
                    _focus={{
                      borderColor: "#0F766E",
                      boxShadow: "0 0 0 1px #0F766E",
                    }}
                    _hover={{ borderColor: "#94A3B8" }}
                  >
                    <option value="">Все проекты</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.campaign}
                      </option>
                    ))}
                  </NativeSelect.Field>
                </NativeSelect.Root>
              </GridItem>
              <GridItem>
                <Text fontSize="xs" color="#64748B" mb="1">
                  Тип биоматериала
                </Text>
                <NativeSelect.Root size="sm">
                  <NativeSelect.Field
                    value={biomaterialFilter}
                    onChange={(e) => setBiomaterialFilter(e.target.value)}
                    borderColor="#D8E3EA"
                    height="36px"
                    _focus={{
                      borderColor: "#0F766E",
                      boxShadow: "0 0 0 1px #0F766E",
                    }}
                    _hover={{ borderColor: "#94A3B8" }}
                  >
                    <option value="">Все типы</option>
                    {biomaterials.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </NativeSelect.Field>
                </NativeSelect.Root>
              </GridItem>
              <GridItem>
                <Text fontSize="xs" color="#64748B" mb="1">
                  Лаборатория
                </Text>
                <NativeSelect.Root size="sm">
                  <NativeSelect.Field
                    value={locationFilter}
                    onChange={(e) => setLocationFilter(e.target.value)}
                    borderColor="#D8E3EA"
                    height="36px"
                    _focus={{
                      borderColor: "#0F766E",
                      boxShadow: "0 0 0 1px #0F766E",
                    }}
                    _hover={{ borderColor: "#94A3B8" }}
                  >
                    <option value="">Все лаборатории</option>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </NativeSelect.Field>
                </NativeSelect.Root>
              </GridItem>
            </Grid>

            <HStack gap="3">
              <Button
                size="sm"
                variant={includeDeleted ? "solid" : "outline"}
                colorPalette={includeDeleted ? "red" : "gray"}
                onClick={() => setIncludeDeleted((v) => !v)}
              >
                {includeDeleted ? "Удалённые: ВКЛ" : "Показать удалённые"}
              </Button>
              <Button
                size="sm"
                variant={includeReserved ? "solid" : "outline"}
                colorPalette={includeReserved ? "gray" : "gray"}
                onClick={() => setIncludeReserved((v) => !v)}
              >
                {includeReserved ? "Пустышки: ВКЛ" : "Показать пустышки"}
              </Button>
            </HStack>

            {searchMode === "stand" ? (
              <VStack align="stretch" gap="2">
                {selectedStands.length > 0 && (
                  <HStack flexWrap="wrap" gap="1">
                    {selectedStands.map((bc) => (
                      <Badge
                        key={bc}
                        colorPalette="teal"
                        fontFamily="mono"
                        cursor="pointer"
                        onClick={() => removeStand(bc)}
                      >
                        {bc} ×
                      </Badge>
                    ))}
                  </HStack>
                )}
                <Input
                  placeholder="Сканируй или введи штрихкод штатива"
                  value={standQuery}
                  onChange={(e) => setStandQuery(e.target.value)}
                  borderColor="#D8E3EA"
                  fontFamily="mono"
                  _focus={{
                    borderColor: "#0F766E",
                    boxShadow: "0 0 0 1px #0F766E",
                  }}
                  _hover={{ borderColor: "#94A3B8" }}
                />
                {standSuggestions.length > 0 && (
                  <Box
                    borderWidth="1px"
                    borderColor="#D8E3EA"
                    borderRadius="md"
                    maxHeight="200px"
                    overflowY="auto"
                    backgroundColor="#FFFFFF"
                  >
                    {standSuggestions.map((s) => (
                      <Box
                        key={s.id}
                        padding="2"
                        cursor="pointer"
                        fontFamily="mono"
                        fontSize="sm"
                        _hover={{ backgroundColor: "#ECFDF5" }}
                        onClick={() => addStand(s.barcode)}
                      >
                        {s.barcode}
                      </Box>
                    ))}
                  </Box>
                )}
                {standQuery.trim() && standSuggestions.length === 0 && (
                  <Text fontSize="xs" color="red.500">
                    Штатив не найден
                  </Text>
                )}
              </VStack>
            ) : (
              <Textarea
                placeholder={
                  searchMode === "barcode"
                    ? "Вставь список ШК образцов:\n12345678, 87654321, ..."
                    : searchMode === "lvl"
                      ? "Вставь список ЛВЛ-кодов:\nLVL001, LVL002, ..."
                      : "Вставь список № пациентов:\n77098888, 77091234, ..."
                }
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                borderColor="#D8E3EA"
                minHeight="100px"
                fontFamily="mono"
                _focus={{
                  borderColor: "#0F766E",
                  boxShadow: "0 0 0 1px #0F766E",
                }}
                _hover={{ borderColor: "#94A3B8" }}
              />
            )}
            <Button
              onClick={handleSearch}
              colorPalette="teal"
              loading={isSearching}
            >
              <Search size={16} />
              Найти
            </Button>
          </VStack>
        </Card.Body>
      </Card.Root>

      {suggestedTotal > 0 && (
        <Box
          width="full"
          borderWidth="1px"
          borderColor="#FFE89E"
          backgroundColor="#FFF8DC"
          borderRadius="md"
          padding="4"
        >
          <VStack align="stretch" gap="3">
            <HStack justify="space-between">
              <Text fontWeight="600" fontSize="md" color="gray.800">
                Предположительные совпадения ({suggestedTotal})
              </Text>
              {suggestedSamples.length > 0 && (
                <Button
                  size="sm"
                  colorPalette="yellow"
                  variant="outline"
                  onClick={() => exportSuggestedToExcel(suggestedSamples)}
                >
                  <Download size={16} />
                  Скачать в Excel
                </Button>
              )}
            </HStack>
            <Text fontSize="xs" color="#475569">
              {suggestedTotal > 50
                ? `Найдено ${suggestedTotal} — слишком много для таблицы, скачайте в Excel`
                : "Частичные совпадения по запросу"}
            </Text>
            {suggestedSamples.length > 0 && suggestedSamples.length <= 50 && (
              <Box overflowX="auto">
                <Table.Root size="sm" variant="outline">
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeader>ШК</Table.ColumnHeader>
                      <Table.ColumnHeader>Пациент</Table.ColumnHeader>
                      <Table.ColumnHeader>Тип</Table.ColumnHeader>
                      <Table.ColumnHeader>Проект</Table.ColumnHeader>
                      <Table.ColumnHeader>Лаборатория</Table.ColumnHeader>
                      <Table.ColumnHeader>Морозильник</Table.ColumnHeader>
                      <Table.ColumnHeader>Штатив</Table.ColumnHeader>
                      <Table.ColumnHeader>Позиция</Table.ColumnHeader>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {suggestedSamples.map((s) => (
                      <Table.Row key={s.id}>
                        <Table.Cell fontFamily="mono">
                          {s.aliquot_number}
                        </Table.Cell>
                        <Table.Cell>{s.patient_number}</Table.Cell>
                        <Table.Cell>{s.biomaterial_type_name}</Table.Cell>
                        <Table.Cell>{s.project_name}</Table.Cell>
                        <Table.Cell>{s.location_name}</Table.Cell>
                        <Table.Cell>{s.biobank_storage_name}</Table.Cell>
                        <Table.Cell fontFamily="mono">
                          {s.stand_barcode}
                        </Table.Cell>
                        <Table.Cell>{s.rack_position}</Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              </Box>
            )}
          </VStack>
        </Box>
      )}

      {notFound.length > 0 && (
        <Card.Root width="full" borderColor="red.200" backgroundColor="red.50">
          <Card.Header>
            <Card.Title color="red.600">
              Не найдено ({notFound.length})
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <HStack gap="2" flexWrap="wrap">
              {notFound.map((code) => (
                <Badge key={code} colorPalette="red" variant="outline">
                  {code}
                </Badge>
              ))}
            </HStack>
          </Card.Body>
        </Card.Root>
      )}

      {results.length > 0 && (
        <VStack width="full" gap="4" align="stretch">
          <HStack justify="space-between">
            <Text fontWeight="bold" fontSize="lg">
              Маршрут сбора ({results.length} точек,{" "}
              {results.reduce(
                (acc, g) =>
                  acc + g.stands.reduce((a, s) => a + s.samples.length, 0),
                0,
              )}{" "}
              образцов)
            </Text>
            <Button
              size="sm"
              colorPalette="teal"
              onClick={() => exportResultsToExcel(results)}
            >
              <Download size={16} />
              Скачать в Excel
            </Button>
          </HStack>

          {results.map((group, index) => (
            <Box
              key={`${group.location}-${group.rack}-${index}`}
              position="relative"
            >
              {index > 0 && (
                <Box
                  position="absolute"
                  left="16px"
                  top="-16px"
                  width="2px"
                  height="16px"
                  backgroundColor="blue.300"
                />
              )}
              <LocationStep group={group} stepNumber={index + 1} />
            </Box>
          ))}
        </VStack>
      )}
    </VStack>
  );
}
