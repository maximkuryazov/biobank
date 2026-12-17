import type { AliquotDraft, AliquotDraftBody } from "@biobank/types";
import { apiClient } from "./client";

export interface PutDraftResponse {
  id: string;
  version: number;
  updated_at: string;
}

export interface CommitStand {
  barcode: string;
  stand_type_id: string;
  capacity: number;
  rows?: number;
  columns?: number;
  location_id?: string;
  biobank_storage_id?: string;
}

export interface CommitSample {
  project_id: string;
  biomaterial_type_id?: string;
  status_id: string;
  location_id?: string;
  stand_barcode?: string;
  biobank_storage_id?: string;
  aliquot_number?: string;
  patient_number?: string;
  visit_number?: string;
  lvl?: string;
  rack_position?: string;
  cell?: string;
  shelf?: string;
  rack?: string;
  temperature?: number;
  purpose?: string;
  comment?: string;
  is_reserved?: boolean;
}

export interface CommittedSample {
  id: string;
  project_id: string;
  biomaterial_type_id: string | null;
  status_id: string;
  location_id: string | null;
  stand_id: string | null;
  biobank_storage_id: string | null;
  aliquot_number: string;
  patient_number: string | null;
  visit_number: string | null;
  lvl: string | null;
  rack_position: string | null;
  cell: string | null;
  shelf: string | null;
  rack: string | null;
  temperature: number | null;
  stand_status: string | null;
  purpose: string | null;
  comment: string | null;
  volume_initial: string | null;
  volume_remaining: string | null;
  is_reserved: boolean;
  usage_status: "full" | "partial" | "depleted" | "unknown";
  created_at: string;
  updated_at: string;
}

export interface CommitDraftResult {
  created: number;
  stands_created: number;
  samples: CommittedSample[];
  skipped: Array<{
    aliquot_number: string;
    project_id: string;
    reason: string;
  }>;
}

export const draftsApi = {
  getMine: () => apiClient.get<AliquotDraft>("/drafts/me"),

  save: (payload: AliquotDraftBody, version: number, signal?: AbortSignal) =>
    apiClient.put<PutDraftResponse>("/drafts/me", { payload, version }, signal),

  remove: () => apiClient.delete<void>("/drafts/me"),

  commit: (body: {
    version: number;
    stands: CommitStand[];
    samples: CommitSample[];
  }) => apiClient.post<CommitDraftResult>("/drafts/me/commit", body),
};
