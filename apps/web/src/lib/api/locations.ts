import { apiClient } from "./client";

export interface BackendLocation {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface LocationsResponse {
  data: BackendLocation[];
  total: number;
  limit: number;
  offset: number;
}

export interface LocationFilters {
  name?: string;
  limit?: number;
  offset?: number;
  include_deleted?: boolean;
}

export const locationsApi = {
  getAll: async (filters?: LocationFilters): Promise<LocationsResponse> => {
    const raw = await apiClient.get<LocationsResponse | BackendLocation[]>(
      "/locations",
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
    return apiClient.get<BackendLocation>(`/locations/${id}`);
  },

  create: (payload: {
    name: string;
    description?: string;
  }): Promise<BackendLocation> => {
    return apiClient.post<BackendLocation>("/locations", payload);
  },

  delete: (id: string): Promise<void> => {
    return apiClient.delete<void>(`/locations/${id}`);
  },
};
