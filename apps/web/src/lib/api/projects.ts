import { apiClient } from "./client";

export interface BackendProject {
  id: string;
  campaign: string;
  description: string | null;
  author: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  proto_count?: number;
}

export interface ProjectsResponse {
  data: BackendProject[];
  total: number;
  limit: number;
  offset: number;
}

export interface ProjectFilters {
  campaign?: string;
  author?: string;
  limit?: number;
  offset?: number;
}

export interface CreateProject {
  campaign: string;
  description?: string;
  author?: string;
}

export const projectsApi = {
  getAll: async (filters?: ProjectFilters): Promise<ProjectsResponse> => {
    const raw = await apiClient.get<ProjectsResponse | BackendProject[]>(
      "/projects",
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
    return apiClient.get<BackendProject>(`/projects/${id}`);
  },

  create: (project: CreateProject) => {
    return apiClient.post<BackendProject>("/projects", project);
  },

  delete: (id: string) => {
    return apiClient.delete<void>(`/projects/${id}`);
  },
};
