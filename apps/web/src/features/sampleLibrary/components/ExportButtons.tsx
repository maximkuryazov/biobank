"use client";

import { Button, HStack, Spinner } from "@chakra-ui/react";
import { Download } from "lucide-react";
import { useState } from "react";
import { toaster } from "@/components/ui/toaster";
import type { SampleFilters } from "@/lib/api/samples";
import { buildXlsxFilename, downloadSamplesXlsx } from "../lib/exportXlsx";

interface ExportButtonsProps {
  currentFilters: SampleFilters;
  total: number;
  filteredTotal: number;
  hasActiveFilters: boolean;
}

export const ExportButtons = ({
  currentFilters,
  total,
  filteredTotal,
  hasActiveFilters,
}: ExportButtonsProps) => {
  const [exportingAll, setExportingAll] = useState(false);
  const [exportingFiltered, setExportingFiltered] = useState(false);

  const handleExport = async (
    filters: SampleFilters,
    prefix: string,
    setBusy: (v: boolean) => void,
  ) => {
    setBusy(true);
    try {
      await downloadSamplesXlsx(filters, buildXlsxFilename(prefix));
      toaster.create({
        title: "Экспорт завершён",
        description: "Файл .xlsx скачан",
        type: "success",
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Не удалось выполнить экспорт";
      toaster.create({
        title: "Ошибка экспорта",
        description: message,
        type: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <HStack gap="2" flexWrap="wrap">
      <Button
        size="sm"
        variant="outline"
        onClick={() => handleExport({}, "samples_all", setExportingAll)}
        disabled={exportingAll || exportingFiltered}
      >
        {exportingAll ? <Spinner size="xs" /> : <Download size={16} />}
        {exportingAll ? "Экспорт…" : `Скачать всё (${total})`}
      </Button>
      {hasActiveFilters && (
        <Button
          size="sm"
          variant="outline"
          colorPalette="teal"
          onClick={() =>
            handleExport(
              currentFilters,
              "samples_filtered",
              setExportingFiltered,
            )
          }
          disabled={exportingAll || exportingFiltered}
        >
          {exportingFiltered ? <Spinner size="xs" /> : <Download size={16} />}
          {exportingFiltered
            ? "Экспорт…"
            : `Скачать с фильтрами (${filteredTotal})`}
        </Button>
      )}
    </HStack>
  );
};
