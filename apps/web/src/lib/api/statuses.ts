import { apiClient } from "./client";

export interface BackendStatus {
  id: string;
  name: string;
  description: string | null;
  is_terminal: boolean;
  created_at: string;
  updated_at: string;
}

export interface StatusesResponse {
  data: BackendStatus[];
  total: number;
  limit: number;
  offset: number;
}

export interface StatusFilters {
  limit?: number;
  offset?: number;
  include_deleted?: boolean;
}

export const statusesApi = {
  getAll: async (filters?: StatusFilters): Promise<StatusesResponse> => {
    const raw = await apiClient.get<StatusesResponse | BackendStatus[]>(
      "/statuses",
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

  create: (payload: {
    name: string;
    description?: string;
    is_terminal?: boolean;
  }): Promise<BackendStatus> => {
    return apiClient.post<BackendStatus>("/statuses", payload);
  },

  delete: (id: string): Promise<void> => {
    return apiClient.delete<void>(`/statuses/${id}`);
  },
};
