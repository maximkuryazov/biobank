import type { Sample } from "@/types/sample";
import type { Transfer as ApiTransfer } from "./transfers";
import type { Transfer as FrontTransfer } from "@/types/sample";
import type { BackendSample, CreateSample } from "./samples";

export function backendSampleToSample(b: BackendSample): Sample {
  return {
    id: b.id,
    project_id: b.project_id,
    project_name: b.project_name,
    biomaterial_type_id: b.biomaterial_type_id,
    biomaterial_type_name: b.biomaterial_type_name,
    status_id: b.status_id,
    status_name: b.status_name,
    location_id: b.location_id,
    location_name: b.location_name,
    stand_id: b.stand_id,
    stand_barcode: b.stand_barcode,
    stand_rows: b.stand_rows,
    stand_columns: b.stand_columns,
    biobank_storage_id: b.biobank_storage_id,
    biobank_storage_name: b.biobank_storage_name,
    sample_inner_code: b.id,
    aliquot_number: b.aliquot_number,
    patient_number: b.patient_number,
    visit_number: b.visit_number,
    lvl: b.lvl,
    rack_position: b.rack_position,
    cell: b.cell,
    shelf: b.shelf,
    rack: b.rack,
    temperature: b.temperature,
    stand_status: b.stand_status,
    purpose: b.purpose,
    is_locked: b.is_locked,
    lock_reason: b.lock_reason,
    locked_by: b.locked_by,
    created_at: b.created_at,
    updated_at: b.updated_at,
  };
}

export const mapBackendSampleToFrontend = backendSampleToSample;

export function sampleToCreateSample(s: Sample): CreateSample {
  return {
    project_id: s.project_id,
    biomaterial_type_id: s.biomaterial_type_id,
    status_id: s.status_id,
    location_id: s.location_id ?? undefined,
    stand_id: s.stand_id ?? undefined,
    biobank_storage_id: s.biobank_storage_id ?? undefined,
    aliquot_number: s.aliquot_number,
    patient_number: s.patient_number ?? undefined,
    visit_number: s.visit_number ?? undefined,
    lvl: s.lvl ?? undefined,
    rack_position: s.rack_position ?? undefined,
    cell: s.cell ?? undefined,
    shelf: s.shelf ?? undefined,
    rack: s.rack ?? undefined,
    temperature: s.temperature ?? undefined,
    purpose: s.purpose ?? undefined,
  };
}

export function mapTransfer(t: ApiTransfer): FrontTransfer {
  return {
    id: t.id,
    sample_id: t.sample_id,
    from_location_id: t.from_location_id,
    from_location_name: t.from_location_name,
    to_location_id: t.to_location_id,
    to_location_name: t.to_location_name,
    transfer_date: t.transfer_date,
    status: t.status,
    notes: t.notes,
    initiated_by: t.initiated_by,
  };
}
