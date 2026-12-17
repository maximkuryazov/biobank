"use client";

import { useState, useEffect } from "react";
import { toaster } from "@/components/ui/toaster";
import {
  type BiobankStorage,
  biobankStoragesApi,
} from "@/lib/api/biobank_storages";
import {
  type BackendBiomaterial,
  biomaterialsApi,
} from "@/lib/api/biomaterials";
import { type BackendLocation, locationsApi } from "@/lib/api/locations";
import { projectsApi } from "@/lib/api/projects";
import { samplesApi } from "@/lib/api/samples";
import { type BackendStand, standsApi } from "@/lib/api/stands";
import { statusesApi } from "@/lib/api/statuses";
import type { Project } from "@/types/sample";

export type ProjectsLoadError =
  | { kind: "unauthorized" }
  | { kind: "other"; message: string }
  | null;

function extractError(err: unknown): ProjectsLoadError {
  if (err instanceof Error) {
    const m = err.message.toLowerCase();
    if (m.includes("401") || m.includes("unauthor"))
      return { kind: "unauthorized" };
    return { kind: "other", message: err.message };
  }
  return { kind: "other", message: "Не удалось загрузить список проектов" };
}

interface RequisiteSuggestions {
  racks: string[];
  shelves: string[];
  cells: string[];
}

interface ScannerDictionaries {
  projects: Project[];
  locations: BackendLocation[];
  biomaterials: BackendBiomaterial[];
  storages: BiobankStorage[];
  availableStands: BackendStand[];
  defaultStatusId: string;
  projectsLoadError: ProjectsLoadError;
  dictionariesLoaded: boolean;
  requisiteSuggestions: RequisiteSuggestions;
  refreshStands: () => Promise<void>;
  setAvailableStands: React.Dispatch<React.SetStateAction<BackendStand[]>>;
}

export function useScannerDictionaries(): ScannerDictionaries {
  const [projects, setProjects] = useState<Project[]>([]);
  const [locations, setLocations] = useState<BackendLocation[]>([]);
  const [biomaterials, setBiomaterials] = useState<BackendBiomaterial[]>([]);
  const [storages, setStorages] = useState<BiobankStorage[]>([]);
  const [availableStands, setAvailableStands] = useState<BackendStand[]>([]);
  const [defaultStatusId, setDefaultStatusId] = useState("");
  const [projectsLoadError, setProjectsLoadError] =
    useState<ProjectsLoadError>(null);
  const [dictionariesLoaded, setDictionariesLoaded] = useState(false);
  const [requisiteSuggestions, setRequisiteSuggestions] =
    useState<RequisiteSuggestions>({ racks: [], shelves: [], cells: [] });

  useEffect(() => {
    const load = async () => {
      const results = await Promise.allSettled([
        projectsApi.getAll({ limit: 1000 }),
        locationsApi.getAll({ limit: 1000 }),
        biomaterialsApi.getAll({ limit: 1000 }),
        biobankStoragesApi.getAll({ limit: 1000 }),
        statusesApi.getAll({ limit: 1000 }),
        standsApi.getAll(),
        samplesApi.getRequisiteSuggestions(),
      ]);
      const [projRes, locRes, bioRes, bbRes, stRes, sdRes, reqRes] = results;

      const labels = [
        "проекты",
        "локации",
        "биоматериалы",
        "хранилища",
        "статусы",
        "штативы",
        "подсказки реквизитов",
      ];
      results.forEach((r, i) => {
        if (r.status === "rejected") {
          const err = r.reason;
          const msg = err instanceof Error ? err.message : "Ошибка загрузки";
          console.error("Failed to load dictionaries:", err);
          toaster.create({
            title: `Не загрузились: ${labels[i]}`,
            description: msg,
            type: "error",
            duration: 7000,
          });
        }
      });

      if (projRes.status === "fulfilled") {
        setProjects(
          projRes.value.data.map((p) => ({
            id: p.id,
            campaign: p.campaign,
            author: p.author || "",
            description: p.description || "",
          })),
        );
      } else {
        setProjectsLoadError(extractError(projRes.reason));
      }

      if (locRes.status === "fulfilled") setLocations(locRes.value.data);
      if (bioRes.status === "fulfilled") setBiomaterials(bioRes.value.data);
      if (bbRes.status === "fulfilled") setStorages(bbRes.value.data);
      if (sdRes.status === "fulfilled") {
        setAvailableStands(Array.isArray(sdRes.value) ? sdRes.value : []);
      }
      if (stRes.status === "fulfilled") {
        const stored = stRes.value.data.find((s) => s.name === "stored");
        const fallback = stRes.value.data.find((s) => !s.is_terminal);
        setDefaultStatusId(
          stored?.id ?? fallback?.id ?? stRes.value.data[0]?.id ?? "",
        );
      }
      if (reqRes.status === "fulfilled") {
        setRequisiteSuggestions(reqRes.value);
      }
      setDictionariesLoaded(true);
    };
    load();
  }, []);

  const refreshStands = async () => {
    try {
      const fresh = await standsApi.getAll();
      setAvailableStands(Array.isArray(fresh) ? fresh : []);
    } catch (err) {
      console.error("Failed to refresh stands list:", err);
    }
  };

  return {
    projects,
    locations,
    biomaterials,
    storages,
    availableStands,
    defaultStatusId,
    projectsLoadError,
    dictionariesLoaded,
    requisiteSuggestions,
    refreshStands,
    setAvailableStands,
  };
}
