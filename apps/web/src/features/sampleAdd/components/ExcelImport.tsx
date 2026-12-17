"use client";

import {
  Badge,
  Box,
  Card,
  HStack,
  Spinner,
  Text,
  VStack,
} from "@chakra-ui/react";
import { Check, Download, Upload } from "lucide-react";
import { type ChangeEvent, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import { samplesApi } from "@/lib/api/samples";

const TEMPLATE_COLUMNS = [
  { key: "project", label: "Проект" },
  { key: "biomaterial_type", label: "Тип образца" },
  { key: "patient_number", label: "Номер пациента" },
  { key: "visit_number", label: "Номер визита" },
  { key: "lvl", label: "lv-код криопробирки" },
  { key: "aliquot_number", label: "№ аликвоты" },
  { key: "rack_position", label: "Позиция в штативе" },
  { key: "stand", label: "№ штатива" },
  { key: "stand_status", label: "Статус штатива" },
  { key: "cell", label: "Ячейка" },
  { key: "shelf", label: "Полка" },
  { key: "rack", label: "Рэк" },
  { key: "biobank_storage", label: "Биобанк (хранилище)" },
  { key: "temperature", label: "Температурный режим" },
  { key: "location", label: "Локация" },
  { key: "purpose", label: "Назначение" },
  { key: "comment", label: "Комментарий" },
] as const;

const TEMPLATE_EXAMPLE_VALUES: Record<string, string> = {
  project: "CLN002",
  biomaterial_type: "Кровь цельная",
  patient_number: "P-001",
  visit_number: "V-01",
  lvl: "LV-12345",
  aliquot_number: "A-001",
  rack_position: "A1",
  stand: "STD-001",
  stand_status: "активный",
  cell: "1",
  shelf: "1",
  rack: "R1",
  biobank_storage: "Шкаф №1",
  temperature: "-20",
  location: "Лаборатория А",
  purpose: "Хранение",
  comment: "",
};

type ImportProgress = {
  total: number;
  processed: number;
  imported: number;
  duplicate: number;
  failed: number;
};

type ImportState =
  | ({ status: "processing"; jobId: string | null } & ImportProgress)
  | ({ status: "completed"; jobId: string } & ImportProgress)
  | ({
      status: "failed";
      jobId: string | null;
      message: string;
    } & ImportProgress);

const EMPTY_PROGRESS: ImportProgress = {
  total: 0,
  processed: 0,
  imported: 0,
  duplicate: 0,
  failed: 0,
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Не удалось обработать Excel-файл";
}

function waitForNextImportPoll() {
  return new Promise<void>((resolve) => window.setTimeout(resolve, 1000));
}

export function ExcelImport() {
  const [importState, setImportState] = useState<ImportState | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const downloadTemplate = () => {
    const headers = TEMPLATE_COLUMNS.map((column) => column.label);
    const exampleRow = TEMPLATE_COLUMNS.map(
      (column) => TEMPLATE_EXAMPLE_VALUES[column.key] ?? "",
    );
    const worksheet = XLSX.utils.aoa_to_sheet([headers, exampleRow]);
    worksheet["!cols"] = headers.map((header) => ({
      wch: Math.max(header.length + 2, 15),
    }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Шаблон");
    XLSX.writeFile(workbook, "biobank_import_template.xlsx");
  };

  const runFileImport = async (file: File) => {
    let jobId: string | null = null;
    setImportState({
      status: "processing",
      jobId,
      ...EMPTY_PROGRESS,
    });

    try {
      let job = await samplesApi.uploadImportFile(file);
      jobId = job.id;

      while (job.status === "pending" || job.status === "processing") {
        setImportState({
          status: "processing",
          jobId,
          total: job.total_rows,
          processed: job.processed_rows,
          imported: job.imported_rows,
          duplicate: job.duplicate_rows,
          failed: job.failed_rows,
        });
        await waitForNextImportPoll();
        job = await samplesApi.getImportJob(jobId);
      }

      const progress = {
        total: job.total_rows,
        processed: job.processed_rows,
        imported: job.imported_rows,
        duplicate: job.duplicate_rows,
        failed: job.failed_rows,
      };

      if (job.status === "failed") {
        setImportState({
          status: "failed",
          jobId,
          ...progress,
          message:
            job.error_message ?? "Не удалось завершить импорт Excel-файла",
        });
        return;
      }

      setImportState({ status: "completed", jobId, ...progress });
    } catch (error) {
      setImportState((current) => ({
        status: "failed",
        jobId,
        total: current?.total ?? 0,
        processed: current?.processed ?? 0,
        imported: current?.imported ?? 0,
        duplicate: current?.duplicate ?? 0,
        failed: current?.failed ?? 0,
        message: getErrorMessage(error),
      }));
    }
  };

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) await runFileImport(file);
  };

  const downloadImportErrors = async (jobId: string) => {
    try {
      const blob = await samplesApi.downloadImportErrors(jobId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `biobank_import_errors_${jobId}.xlsx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      setImportState((current) => ({
        status: "failed",
        jobId,
        total: current?.total ?? 0,
        processed: current?.processed ?? 0,
        imported: current?.imported ?? 0,
        duplicate: current?.duplicate ?? 0,
        failed: current?.failed ?? 0,
        message: getErrorMessage(error),
      }));
    }
  };

  const isProcessing = importState?.status === "processing";

  return (
    <Card.Root
      width="full"
      minWidth="0"
      overflow="hidden"
      backgroundColor="white"
      borderColor="#D8E3EA"
      borderRadius="lg"
      boxShadow="0 8px 24px rgba(15, 23, 42, 0.04)"
    >
      <Card.Header>
        <Card.Title color="#0F172A">Импорт из Excel</Card.Title>
        {!importState && (
          <Card.Description color="#475569">
            Выберите Excel-файл для импорта образцов
          </Card.Description>
        )}
      </Card.Header>

      <Card.Body>
        <VStack gap="5" align="stretch">
          {!importState && (
            <HStack gap="3" flexWrap="wrap">
              <Button variant="outline" onClick={downloadTemplate}>
                <Download size={16} />
                Скачать шаблон
              </Button>
              <Button onClick={() => fileInputRef.current?.click()}>
                <Upload size={16} />
                Выбрать файл
              </Button>
            </HStack>
          )}

          {importState?.status === "processing" && (
            <Box
              borderWidth="1px"
              borderColor="#D8E3EA"
              backgroundColor="#F8FAFC"
              p="6"
            >
              <VStack gap="3">
                <Spinner size="lg" color="teal.600" />
                <Text fontWeight="semibold">Импорт выполняется...</Text>
                {importState.total > 0 && (
                  <Text color="#475569">
                    Обработано: {importState.processed} из {importState.total}
                  </Text>
                )}
              </VStack>
            </Box>
          )}

          {importState?.status === "completed" && (
            <Box
              borderWidth="1px"
              borderColor="#D8E3EA"
              backgroundColor="#F8FAFC"
              p="6"
            >
              <VStack gap="4">
                <HStack gap="3" flexWrap="wrap" justify="center">
                  <Badge colorPalette="green" size="lg" px="3" py="1">
                    <Check size={14} /> Загружено: {importState.imported}
                  </Badge>
                  <Badge colorPalette="yellow" size="lg" px="3" py="1">
                    Дубликаты: {importState.duplicate}
                  </Badge>
                  <Badge colorPalette="red" size="lg" px="3" py="1">
                    Ошибки: {importState.failed}
                  </Badge>
                </HStack>
                {importState.failed > 0 && (
                  <Box
                    width="full"
                    borderWidth="1px"
                    borderColor="red.200"
                    backgroundColor="red.50"
                    color="red.700"
                    p="4"
                  >
                    <Text fontWeight="bold">
                      Внимание: следующие данные не были импортированы.
                    </Text>
                    <Text>Строк с ошибками: {importState.failed}.</Text>
                  </Box>
                )}
                <HStack gap="3" flexWrap="wrap" justify="center">
                  {(importState.duplicate > 0 || importState.failed > 0) && (
                    <Button
                      variant="outline"
                      onClick={() => downloadImportErrors(importState.jobId)}
                    >
                      <Download size={16} />
                      Скачать файл с ошибками
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={16} />
                    Другой файл
                  </Button>
                </HStack>
              </VStack>
            </Box>
          )}

          {importState?.status === "failed" && (
            <Box
              borderWidth="1px"
              borderColor="red.200"
              backgroundColor="red.50"
              color="red.700"
              p="4"
            >
              <VStack align="stretch" gap="3">
                <Text fontWeight="bold">Не удалось выполнить импорт.</Text>
                <Text>{importState.message}</Text>
                <Button
                  alignSelf="start"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={16} />
                  Другой файл
                </Button>
              </VStack>
            </Box>
          )}
        </VStack>
      </Card.Body>

      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls"
        onChange={handleFileUpload}
        disabled={isProcessing}
        hidden
      />
    </Card.Root>
  );
}
