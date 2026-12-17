import { apiClient } from "./client";

export interface ActionLog {
  id: string;
  username: string;
  role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface ActionLogsResponse {
  data: ActionLog[];
  total: number;
  limit: number;
  offset: number;
}

export const profileApi = {
  getActions: async (
    params: { limit?: number; offset?: number } = {},
  ): Promise<ActionLogsResponse> => {
    const searchParams = new URLSearchParams();
    if (params.limit) searchParams.set("limit", String(params.limit));
    if (params.offset) searchParams.set("offset", String(params.offset));

    const query = searchParams.toString();
    const url = query ? `/profile/actions?${query}` : "/profile/actions";

    return apiClient.get<ActionLogsResponse>(url);
  },
};
