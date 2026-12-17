import { useMemo, useState } from "react";
import type { Sample } from "@/types/sample";

export interface SampleFilters {
  searchQuery: string;
  selectedProject: string;
  selectedStatus: string;
}

export const useSampleFilters = (samples: Sample[]) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProject, setSelectedProject] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");

  const filteredSamples = useMemo(() => {
    return samples.filter((sample) => {
      const matchesStatus =
        selectedStatus === "all" || sample.status_name === selectedStatus;
      return matchesStatus;
    });
  }, [samples, selectedStatus]);

  return {
    searchQuery,
    setSearchQuery,
    selectedProject,
    setSelectedProject,
    selectedStatus,
    setSelectedStatus,
    filteredSamples,
  };
};
