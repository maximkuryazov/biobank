import { apiClient } from "./client";

export interface TransferSample {
  id: string;
  project_name: string;
  biomaterial_type_name: string;
  location_name: string | null;
  aliquot_number: string;
}

export type TransferStatus =
  | "pending"
  | "in_transit"
  | "completed"
  | "cancelled";

export interface Transfer {
  id: string;
  sample_id: string;
  from_location_id: string;
  from_location_name: string;
  to_location_id: string;
  to_location_name: string;
  transfer_date: string;
  status: TransferStatus;
  notes: string | null;
  initiated_by: string;
  created_at: string;
  updated_at: string;
  sample?: TransferSample | null;
}

export interface TransfersResponse {
  data: Transfer[];
  total: number;
  limit: number;
  offset: number;
}

export interface TransferFilters {
  sample_id?: string;
  from_location_id?: string;
  to_location_id?: string;
  status?: string;
  limit?: number;
  offset?: number;
}

export interface CreateTransfer {
  sample_id: string;
  from_location_id: string;
  to_location_id: string;
  notes?: string;
}

export interface BulkTransferRequest {
  sample_ids: string[];
  to_location_id: string;
  notes?: string;
}

export interface BulkTransferResponse {
  transferred: number;
  not_found: string[];
  transfers: Transfer[];
}

export const transfersApi = {
  getAll: (filters?: TransferFilters) => {
    return apiClient.get<TransfersResponse>("/transfers", filters);
  },

  getById: (id: string) => {
    return apiClient.get<Transfer>(`/transfers/${id}`);
  },

  create: (data: CreateTransfer) => {
    return apiClient.post<Transfer>("/transfers", data);
  },

  bulkTransfer: (data: BulkTransferRequest) => {
    return apiClient.post<BulkTransferResponse>("/transfers/bulk", data);
  },

  updateStatus: (id: string, status: TransferStatus, notes?: string) => {
    return apiClient.patch<Transfer>(`/transfers/${id}`, { status, notes });
  },
};
