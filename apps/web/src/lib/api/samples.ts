import { apiClient } from "./client";

const SAMPLE_IMPORT_TIMEOUT_MS = 30 * 60_000;

export interface BackendSample {
  id: string;
  project_id: string;
  project_name: string;
  biomaterial_type_id: string;
  biomaterial_type_name: string;
  status_id: string;
  status_name: string;
  location_id: string | null;
  location_name: string | null;
  stand_id: string | null;
  stand_barcode: string | null;
  stand_rows: number | null;
  stand_columns: number | null;
  stand_capacity: number | null;
  biobank_storage_id: string | null;
  biobank_storage_name: string | null;
  aliquot_number: string;
  patient_number: string | null;
  visit_number: string | null;
  lvl: string | null;
  rack_position: string | null;
  cell: string | null;
  shelf: string | null;
  rack: string | null;
  temperature: number | null;
  stand_status: "filling" | "full" | "sealed" | null;
  purpose: string | null;
  comment: string | null;
  is_reserved?: boolean;
  deleted_at?: string | null;
  is_locked?: boolean;
  lock_reason?: string | null;
  locked_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SamplesResponse {
  data: BackendSample[];
  total: number;
  limit: number;
  offset: number;
}

export interface SampleFilters {
  project_id?: string;
  biomaterial_type_id?: string;
  status_id?: string;
  location_id?: string;
  stand_id?: string;
  biobank_storage_id?: string;
  aliquot_number?: string;
  aliquot_numbers?: string[];
  patient_number?: string;
  patient_numbers?: string[];
  lvl?: string;
  lvls?: string[];
  search?: string;
  created_after?: string;
  created_before?: string;
  is_locked?: boolean;
  include_deleted?: boolean;
  include_reserved?: boolean;
  limit?: number;
  offset?: number;
}

export interface CreateSample {
  project_id: string;
  biomaterial_type_id: string;
  status_id: string;
  location_id?: string | null;
  stand_id?: string | null;
  biobank_storage_id?: string | null;
  aliquot_number: string;
  patient_number?: string | null;
  visit_number?: string | null;
  lvl?: string | null;
  rack_position?: string | null;
  cell?: string | null;
  shelf?: string | null;
  rack?: string | null;
  temperature?: number | null;
  purpose?: string | null;
  comment?: string | null;
  is_reserved?: boolean;
}

export type SampleImportJobStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed";

export interface SampleImportJob {
  id: string;
  filename: string;
  status: SampleImportJobStatus;
  total_rows: number;
  processed_rows: number;
  imported_rows: number;
  failed_rows: number;
  duplicate_rows: number;
  error_message: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export const samplesApi = {
  uploadImportFile: (file: File) =>
    apiClient.postFile<SampleImportJob>("/sample-import-jobs", file, {
      timeoutMs: SAMPLE_IMPORT_TIMEOUT_MS,
    }),

  getImportJob: (id: string) =>
    apiClient.get<SampleImportJob>(
      `/sample-import-jobs/${id}`,
      undefined,
      { timeoutMs: SAMPLE_IMPORT_TIMEOUT_MS },
    ),

  downloadImportErrors: (id: string) =>
    apiClient.getBlob(
      `/sample-import-jobs/${id}/errors`,
      SAMPLE_IMPORT_TIMEOUT_MS,
    ),

  getAll: (filters?: SampleFilters) => {
    return apiClient.get<SamplesResponse>("/samples", filters);
  },

  getById: (id: string) => {
    return apiClient.get<BackendSample>(`/samples/${id}`);
  },

  getAliquotNumbers: (projectId: string) =>
    apiClient.get<{ aliquot_numbers: string[] }>("/samples/aliquot-numbers", {
      project_id: projectId,
    }),

  getRequisiteSuggestions: () =>
    apiClient.get<{ racks: string[]; shelves: string[]; cells: string[] }>(
      "/samples/requisite-suggestions",
    ),

  exportSearchResults: (sampleIds: string[], sheetName?: string) =>
    apiClient.postBlob("/samples/export-search.xlsx", {
      sample_ids: sampleIds,
      sheet_name: sheetName,
    }),

  create: (sample: CreateSample) => {
    return apiClient.post<BackendSample>("/samples", sample);
  },

  updateBulk: (samples: Array<{ id: string; data: Partial<CreateSample> }>) => {
    return apiClient.patch<{ updated: number }>("/samples/bulk", { samples });
  },

  update: (id: string, data: Partial<CreateSample>) => {
    return apiClient.patch<BackendSample>(`/samples/${id}`, data);
  },

  delete: (id: string) => {
    return apiClient.delete<void>(`/samples/${id}`);
  },
};
