"use client";

import { useState, useEffect, useMemo } from "react";
import type { AliquotEntry, Stand } from "@/contexts/DraftProvider";
import { samplesApi } from "@/lib/api/samples";

interface UseExistingAliquotsProps {
  selectedProject: string;
  unplacedAliquots: AliquotEntry[];
  stands: Stand[];
}

interface UseExistingAliquotsResult {
  existingAliquots: { projectId: string; codes: Set<string> } | null;
  isLoadingExisting: boolean;
  duplicateCodes: Set<string>;
}

export function useExistingAliquots({
  selectedProject,
  unplacedAliquots,
  stands,
}: UseExistingAliquotsProps): UseExistingAliquotsResult {
  const [existingAliquots, setExistingAliquots] = useState<{
    projectId: string;
    codes: Set<string>;
  } | null>(null);
  const [isLoadingExisting, setIsLoadingExisting] = useState(false);

  useEffect(() => {
    if (!selectedProject) {
      setExistingAliquots(null);
      return;
    }
    if (existingAliquots?.projectId === selectedProject) return;
    setIsLoadingExisting(true);
    samplesApi
      .getAliquotNumbers(selectedProject)
      .then((r) => {
        setExistingAliquots({
          projectId: selectedProject,
          codes: new Set(r.aliquot_numbers),
        });
      })
      .catch((err) => {
        console.error("Failed to load aliquot numbers cache:", err);
      })
      .finally(() => {
        setIsLoadingExisting(false);
      });
  }, [selectedProject, existingAliquots?.projectId]);

  const duplicateCodes = useMemo((): Set<string> => {
    const counts = new Map<string, number>();
    const addCode = (code: string) => {
      if (!code || code === "000") return;
      counts.set(code, (counts.get(code) ?? 0) + 1);
    };
    for (const a of unplacedAliquots) {
      if (!a.existing) addCode(a.manufacturer_code);
    }
    for (const stand of stands) {
      for (const a of stand.aliquots) {
        if (!a.existing) addCode(a.manufacturer_code);
      }
    }
    const result = new Set<string>();
    for (const [code, count] of counts) {
      if (count >= 2) result.add(code);
    }
    if (existingAliquots) {
      for (const code of counts.keys()) {
        if (existingAliquots.codes.has(code)) result.add(code);
      }
    }
    return result;
  }, [unplacedAliquots, stands, existingAliquots]);

  return { existingAliquots, isLoadingExisting, duplicateCodes };
}
