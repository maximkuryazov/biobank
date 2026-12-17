"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { biobankStoragesApi } from "@/lib/api/biobank_storages";
import { biomaterialsApi } from "@/lib/api/biomaterials";
import { locationsApi } from "@/lib/api/locations";
import { projectsApi } from "@/lib/api/projects";
import { type BackendStandType, standTypesApi } from "@/lib/api/standTypes";
import { statusesApi } from "@/lib/api/statuses";

export interface RefOption {
  id: string;
  name: string;
}

export interface ProjectOption {
  id: string;
  campaign: string;
}

interface ReferenceDataContextType {
  projects: ProjectOption[];
  biomaterials: RefOption[];
  locations: RefOption[];
  statuses: RefOption[];
  standTypes: BackendStandType[];
  biobankStorages: RefOption[];
  isLoading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const ReferenceDataContext = createContext<
  ReferenceDataContextType | undefined
>(undefined);

export function ReferenceDataProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [biomaterials, setBiomaterials] = useState<RefOption[]>([]);
  const [locations, setLocations] = useState<RefOption[]>([]);
  const [statuses, setStatuses] = useState<RefOption[]>([]);
  const [standTypes, setStandTypes] = useState<BackendStandType[]>([]);
  const [biobankStorages, setBiobankStorages] = useState<RefOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [
        projectsResult,
        biomaterialsResult,
        locationsResult,
        statusesResult,
        standTypesResult,
        biobankStoragesResult,
      ] = await Promise.allSettled([
        projectsApi.getAll({ limit: 1000 }),
        biomaterialsApi.getAll({ limit: 1000 }),
        locationsApi.getAll({ limit: 1000 }),
        statusesApi.getAll({ limit: 1000 }),
        standTypesApi.getAll(),
        biobankStoragesApi.getAll({ limit: 1000 }),
      ]);

      if (projectsResult.status === "fulfilled") {
        setProjects(
          projectsResult.value.data.map((p) => ({
            id: p.id,
            campaign: p.campaign,
          })),
        );
      }
      if (biomaterialsResult.status === "fulfilled") {
        setBiomaterials(
          biomaterialsResult.value.data.map((b) => ({
            id: b.id,
            name: b.name,
          })),
        );
      }
      if (locationsResult.status === "fulfilled") {
        setLocations(
          locationsResult.value.data.map((l) => ({ id: l.id, name: l.name })),
        );
      }
      if (statusesResult.status === "fulfilled") {
        setStatuses(
          statusesResult.value.data.map((s) => ({ id: s.id, name: s.name })),
        );
      }
      if (standTypesResult.status === "fulfilled") {
        setStandTypes(
          Array.isArray(standTypesResult.value) ? standTypesResult.value : [],
        );
      } else {
        setStandTypes([]);
      }
      if (biobankStoragesResult.status === "fulfilled") {
        setBiobankStorages(
          biobankStoragesResult.value.data.map((s) => ({
            id: s.id,
            name: s.name,
          })),
        );
      }

      const firstFailure = [
        projectsResult,
        biomaterialsResult,
        locationsResult,
        statusesResult,
        biobankStoragesResult,
      ].find((r) => r.status === "rejected");
      if (firstFailure && firstFailure.status === "rejected") {
        const reason = firstFailure.reason;
        const message =
          reason instanceof Error
            ? reason.message
            : "Ошибка загрузки справочников";
        setError(message);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Ошибка загрузки справочников";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const value = useMemo(
    () => ({
      projects,
      biomaterials,
      locations,
      statuses,
      standTypes,
      biobankStorages,
      isLoading,
      error,
      reload: loadAll,
    }),
    [
      projects,
      biomaterials,
      locations,
      statuses,
      standTypes,
      biobankStorages,
      isLoading,
      error,
      loadAll,
    ],
  );

  return (
    <ReferenceDataContext.Provider value={value}>
      {children}
    </ReferenceDataContext.Provider>
  );
}

export function useReferenceData() {
  const context = useContext(ReferenceDataContext);
  if (context === undefined) {
    throw new Error(
      "useReferenceData must be used within a ReferenceDataProvider",
    );
  }
  return context;
}
