import { apiClient } from "./client";

export interface BackendStandType {
  id: string;
  name: string;
  manufacturer: string | null;
  rows: number;
  columns: number;
  notes: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export const standTypesApi = {
  getAll: (params?: { include_deleted?: boolean }) =>
    apiClient.get<BackendStandType[]>("/stand-types", params),

  getById: (id: string) =>
    apiClient.get<BackendStandType>(`/stand-types/${id}`),

  create: (payload: {
    name: string;
    manufacturer?: string;
    rows: number;
    columns: number;
    notes?: string;
  }) => apiClient.post<BackendStandType>("/stand-types", payload),

  update: (
    id: string,
    payload: Partial<{
      name: string;
      manufacturer: string;
      rows: number;
      columns: number;
      notes: string;
    }>,
  ) => apiClient.patch<BackendStandType>(`/stand-types/${id}`, payload),

  delete: (id: string) => apiClient.delete<void>(`/stand-types/${id}`),
};
