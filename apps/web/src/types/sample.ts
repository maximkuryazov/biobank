export interface Sample {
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
  stand_rows?: number | null;
  stand_columns?: number | null;
  biobank_storage_id: string | null;
  biobank_storage_name: string | null;

  sample_inner_code: string;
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
  is_locked?: boolean;
  lock_reason?: string | null;
  locked_by?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface Project {
  id: string;
  campaign: string;
  description?: string;
  author?: string;
  is_archived?: boolean;
  created_at?: string;
  updated_at?: string;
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
}

export interface WorkflowStep {
  id: string;
  name: string;
  description: string;
  color: string;
}
