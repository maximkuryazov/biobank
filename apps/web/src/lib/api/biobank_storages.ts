import { apiClient } from "./client";

export interface BiobankStorage {
  id: string;
  name: string;
  description: string | null;
  location_id: string | null;
  temperature: number | null;
  created_at: string;
  updated_at: string;
}

export interface BiobankStoragesResponse {
  data: BiobankStorage[];
  total: number;
  limit: number;
  offset: number;
}

export interface BiobankStorageFilters {
  name?: string;
  location_id?: string;
  limit?: number;
  offset?: number;
  include_deleted?: boolean;
}

export const biobankStoragesApi = {
  getAll: async (
    filters?: BiobankStorageFilters,
  ): Promise<BiobankStoragesResponse> => {
    const raw = await apiClient.get<BiobankStoragesResponse | BiobankStorage[]>(
      "/biobank-storages",
      filters,
    );
    if (Array.isArray(raw)) {
      return {
        data: raw,
        total: raw.length,
        limit: filters?.limit ?? raw.length,
        offset: filters?.offset ?? 0,
      };
    }
    return raw;
  },

  getById: (id: string) => {
    return apiClient.get<BiobankStorage>(`/biobank-storages/${id}`);
  },

  create: (payload: {
    name: string;
    description?: string;
    location_id?: string;
    temperature?: number;
  }): Promise<BiobankStorage> => {
    return apiClient.post<BiobankStorage>("/biobank-storages", payload);
  },

  delete: (id: string): Promise<void> => {
    return apiClient.delete<void>(`/biobank-storages/${id}`);
  },
};
