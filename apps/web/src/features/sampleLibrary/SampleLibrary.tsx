"use client";

import { Box, Spinner, Text, VStack } from "@chakra-ui/react";
import { useEffect, useMemo, useState } from "react";
import { useReferenceData } from "@/contexts/ReferenceDataContext";
import { mapBackendSampleToFrontend } from "@/lib/api/mappers";
import {
  type SampleFilters as ApiSampleFilters,
  samplesApi,
} from "@/lib/api/samples";
import type { Sample } from "@/types/sample";
import { ExportButtons } from "./components/ExportButtons";
import { SampleFilters } from "./components/SampleFilters";
import { SampleTable } from "./components/SampleTable";

export function SampleLibrary() {
  const { projects, locations, biomaterials, statuses, biobankStorages } =
    useReferenceData();
  const [samples, setSamples] = useState<Sample[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(50);
  const [total, setTotal] = useState(0);
  const [totalAll, setTotalAll] = useState(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [selectedProject, setSelectedProject] = useState<string>("all");
  const [selectedLocation, setSelectedLocation] = useState<string>("all");
  const [selectedStorage, setSelectedStorage] = useState<string>("all");
  const [selectedBiomaterial, setSelectedBiomaterial] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [lockStatus, setLockStatus] = useState<string>("all");
  const [visitNumber, setVisitNumber] = useState("");
  const [debouncedVisitNumber, setDebouncedVisitNumber] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const handleSampleUpdated = (updatedSample: Sample) => {
    setSamples((prev) =>
      prev.map((s) => (s.id === updatedSample.id ? updatedSample : s)),
    );
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 500);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedVisitNumber(visitNumber);
    }, 500);

    return () => clearTimeout(timer);
  }, [visitNumber]);

  useEffect(() => {
    let isMounted = true;
    samplesApi
      .getAll({ limit: 1, offset: 0 })
      .then((totalResp) => {
        if (isMounted) setTotalAll(totalResp.total);
      })
      .catch((err) => {
        console.error("Failed to load total samples count:", err);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const dateError = useMemo<string | undefined>(() => {
    if (dateFrom && dateTo && dateFrom > dateTo) {
      return 'Дата "с" не может быть позже даты "по"';
    }
    return undefined;
  }, [dateFrom, dateTo]);

  const activeFilters = useMemo<ApiSampleFilters>(() => {
    const f: ApiSampleFilters = {};
    if (selectedProject && selectedProject !== "all") {
      f.project_id = selectedProject;
    }
    if (selectedLocation && selectedLocation !== "all") {
      f.location_id = selectedLocation;
    }
    if (selectedStorage && selectedStorage !== "all") {
      f.biobank_storage_id = selectedStorage;
    }
    if (selectedBiomaterial && selectedBiomaterial !== "all") {
      f.biomaterial_type_id = selectedBiomaterial;
    }
    if (selectedStatus && selectedStatus !== "all") {
      f.status_id = selectedStatus;
    }
    if (debouncedSearchQuery?.trim()) {
      f.search = debouncedSearchQuery.trim();
    }
    if (debouncedVisitNumber?.trim()) {
      f.patient_number = debouncedVisitNumber.trim();
    }
    if (lockStatus === "locked") {
      f.is_locked = true;
    } else if (lockStatus === "unlocked") {
      f.is_locked = false;
    }
    if (dateFrom) {
      f.created_after = new Date(`${dateFrom}T00:00:00.000`).toISOString();
    }
    if (dateTo) {
      f.created_before = new Date(`${dateTo}T23:59:59.999`).toISOString();
    }
    return f;
  }, [
    selectedProject,
    selectedLocation,
    selectedStorage,
    selectedBiomaterial,
    selectedStatus,
    lockStatus,
    debouncedSearchQuery,
    debouncedVisitNumber,
    dateFrom,
    dateTo,
  ]);

  const hasActiveFilters = Object.keys(activeFilters).length > 0;

  useEffect(() => {
    if (dateError) return;

    let isMounted = true;

    async function loadData() {
      try {
        setLoading(true);
        setError(null);

        const apiFilters: ApiSampleFilters = {
          ...activeFilters,
          limit: pageSize,
          offset: (currentPage - 1) * pageSize,
        };

        const response = await samplesApi.getAll(apiFilters);

        if (isMounted) {
          const mapped = response.data.map(mapBackendSampleToFrontend);
          setSamples(mapped);
          setTotal(response.total);
        }
      } catch (err) {
        if (isMounted) {
          const message =
            err instanceof Error ? err.message : "Ошибка при загрузке данных";
          console.error("Failed to load samples:", err);
          setError(message);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, [currentPage, pageSize, activeFilters, dateError]);

  if (loading && samples.length === 0) {
    return (
      <VStack gap="4" width="full" align="center" py="20">
        <Spinner size="xl" />
        <Text>Загрузка образцов...</Text>
      </VStack>
    );
  }

  return (
    <VStack
      gap="2"
      width="full"
      maxWidth="100%"
      minWidth="0"
      overflow="hidden"
      align="start"
    >
      <SampleFilters
        searchQuery={searchQuery}
        onSearchChange={(v) => {
          setSearchQuery(v);
          setCurrentPage(1);
        }}
        selectedProject={selectedProject}
        onProjectChange={(v) => {
          setSelectedProject(v);
          setCurrentPage(1);
        }}
        selectedLocation={selectedLocation}
        onLocationChange={(v) => {
          setSelectedLocation(v);
          setCurrentPage(1);
        }}
        selectedStorage={selectedStorage}
        onStorageChange={(v) => {
          setSelectedStorage(v);
          setCurrentPage(1);
        }}
        selectedBiomaterial={selectedBiomaterial}
        onBiomaterialChange={(v) => {
          setSelectedBiomaterial(v);
          setCurrentPage(1);
        }}
        selectedStatus={selectedStatus}
        onStatusChange={(v) => {
          setSelectedStatus(v);
          setCurrentPage(1);
        }}
        lockStatus={lockStatus}
        onLockStatusChange={(v) => {
          setLockStatus(v);
          setCurrentPage(1);
        }}
        visitNumber={visitNumber}
        onVisitNumberChange={(v) => {
          setVisitNumber(v);
          setCurrentPage(1);
        }}
        dateFrom={dateFrom}
        onDateFromChange={(v) => {
          setDateFrom(v);
          setCurrentPage(1);
        }}
        dateTo={dateTo}
        onDateToChange={(v) => {
          setDateTo(v);
          setCurrentPage(1);
        }}
        dateError={dateError}
        projects={projects}
        locations={locations}
        biomaterials={biomaterials}
        statuses={statuses}
        storages={biobankStorages}
      />

      {error && (
        <Box
          width="full"
          p="4"
          bg="red.50"
          color="red.600"
          borderRadius="md"
          borderLeft="4px solid red"
        >
          <Text fontWeight="bold">Ошибка:</Text>
          <Text>{error}</Text>
        </Box>
      )}

      <SampleTable
        samples={samples}
        currentPage={currentPage}
        totalPages={Math.ceil(total / pageSize)}
        total={total}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onSampleUpdated={handleSampleUpdated}
        headerActions={
          <ExportButtons
            currentFilters={activeFilters}
            total={totalAll}
            filteredTotal={total}
            hasActiveFilters={hasActiveFilters}
          />
        }
      />
    </VStack>
  );
}
