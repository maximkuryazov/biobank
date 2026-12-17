import { apiClient } from "./client";

export interface BackendBiomaterial {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface BiomaterialsResponse {
  data: BackendBiomaterial[];
  total: number;
  limit: number;
  offset: number;
}

export interface BiomaterialFilters {
  name?: string;
  limit?: number;
  offset?: number;
  include_deleted?: boolean;
}

export const biomaterialsApi = {
  getAll: async (
    filters?: BiomaterialFilters,
  ): Promise<BiomaterialsResponse> => {
    const raw = await apiClient.get<
      BiomaterialsResponse | BackendBiomaterial[]
    >("/biomaterial-types", filters);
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
    return apiClient.get<BackendBiomaterial>(`/biomaterial-types/${id}`);
  },

  create: (payload: {
    name: string;
    description?: string;
  }): Promise<BackendBiomaterial> => {
    return apiClient.post<BackendBiomaterial>("/biomaterial-types", payload);
  },

  delete: (id: string): Promise<void> => {
    return apiClient.delete<void>(`/biomaterial-types/${id}`);
  },
};
