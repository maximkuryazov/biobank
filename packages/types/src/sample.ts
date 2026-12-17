import type { Transfer } from "./transfer";

// Backend-совместимые типы
export interface Sample {
  id: string;
  lvl: string | null;
  aliquot_number: string; // sample_inner_code
  project: string; // project_id
  biomaterial_type: string;
  patient_number: string | null;
  visit_number: string | null;

  // Размещение
  rack_position: string | null; // coordinate
  stand_status: string | null;
  stand_id: string | null;

  cell: string | null;
  shelf: string | null;
  rack: string | null;
  location: string | null; // kelvinator
  biobank_storage: string | null; // kelvinator_segment
  temperature: number | null;
  purpose: string | null;

  status: "stored" | "in_use" | "transferred" | "disposed";

  created_at: string;
  updated_at: string;
}

export interface SampleInsert
  extends Omit<Sample, "id" | "created_at" | "updated_at"> {}

// Frontend-специфичные расширения
export interface SampleWithRelations extends Sample {
  project_name?: string; // Из join с projects
  stand_barcode?: string; // Из join с stands
  transfer_info?: Transfer; // Из join с transfers
}

export interface SampleFilters {
  project?: string;
  status?: string;
  location?: string;
  limit?: number;
  offset?: number;
}

export interface SampleStats {
  total: number;
  by_status: Record<string, number>;
  by_project: Array<{ project_id: string; count: number }>;
  by_location: Array<{ location: string; count: number }>;
}
