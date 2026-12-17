import { apiClient } from "./client";

export type StandStatus = "filling" | "full" | "sealed";

export interface BackendStand {
  id: string;
  barcode: string;
  location_id: string | null;
  biobank_storage_id: string | null;
  stand_type_id: string | null;
  capacity: number;
  current_count: number;
  stand_status: StandStatus;
  rows: number | null;
  columns: number | null;
  notes: string | null;
  rack: string | null;
  shelf: string | null;
  cell: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StandWithOccupancy extends BackendStand {
  location_name: string | null;
  biobank_storage_name: string | null;
  stand_type_name: string | null;
  purpose: string | null;
  occupied: number;
  reserved_count: number;
  occupancy_pct: number;
}

export type StandSearchMatchType = "lvl" | "aliquot_number" | "patient_number";

export interface StandSearchMatch {
  match_type: StandSearchMatchType;
  stand: StandWithOccupancy;
  sample: {
    id: string;
    aliquot_number: string | null;
    lvl: string | null;
    patient_number: string | null;
    rack_position: string | null;
  };
}

export interface StandContentSample {
  id: string;
  aliquot_number: string | null;
  lvl: string | null;
  patient_number: string | null;
  rack_position: string | null;
  biomaterial_type_id: string | null;
  biomaterial_type_name: string | null;
  project_name: string | null;
  is_reserved: boolean;
  usage_status: string;
}

export interface StandContent {
  rows: number | null;
  columns: number | null;
  capacity: number;
  occupied: number;
  reserved: number;
  samples: StandContentSample[];
}

export interface StandRequisites {
  rack: string | null;
  shelf: string | null;
  cell: string | null;
  location_id: string | null;
  biobank_storage_id: string | null;
}

export interface StandFilters {
  barcode?: string;
  location_id?: string;
  biobank_storage_id?: string;
  stand_status?: StandStatus;
  include_deleted?: boolean;
  unassigned?: boolean;
}

export const standsApi = {
  getAll: (filters?: StandFilters) => {
    return apiClient.get<StandWithOccupancy[]>("/stands", filters);
  },

  getById: (id: string) => {
    return apiClient.get<BackendStand>(`/stands/${id}`);
  },

  getContent: (id: string, includeReserved?: boolean) => {
    return apiClient.get<StandContent>(`/stands/${id}/content`, {
      include_reserved: includeReserved,
    });
  },

  getRequisites: (id: string) => {
    return apiClient.get<StandRequisites>(`/stands/${id}/requisites`);
  },

  updateRequisites: (
    id: string,
    payload: {
      rack: string | null;
      shelf: string | null;
      cell: string | null;
      location_id: string | null;
      biobank_storage_id: string | null;
    },
  ) => {
    return apiClient.patch<StandRequisites & { samples_updated: number }>(
      `/stands/${id}/requisites`,
      payload,
    );
  },

  search: (code: string) => {
    return apiClient.get<StandSearchMatch[]>("/stands/search", { code });
  },

  create: (payload: {
    barcode: string;
    rows?: number;
    columns?: number;
    capacity?: number;
    location_id?: string;
    biobank_storage_id?: string;
    stand_type_id: string;
    notes?: string;
  }): Promise<BackendStand> => {
    return apiClient.post<BackendStand>("/stands", payload);
  },

  update: (
    id: string,
    payload: { location_id?: string | null; biobank_storage_id?: string | null },
  ): Promise<BackendStand> => {
    return apiClient.patch<BackendStand>(`/stands/${id}`, payload);
  },

  delete: (id: string): Promise<void> => {
    return apiClient.delete<void>(`/stands/${id}`);
  },

  deleteReserved: (id: string): Promise<{ deleted: number }> => {
    return apiClient.delete<{ deleted: number }>(`/stands/${id}/reserved`);
  },
};
