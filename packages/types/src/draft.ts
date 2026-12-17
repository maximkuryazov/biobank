export interface DraftBatchDefaults {
  biomaterial_type_id: string;
  location_id: string;
  biobank_storage_id: string;
  shelf: string;
  rack: string;
  cell: string;
  temperature: string;
}

export interface DraftAliquotOriginal {
  lvl: string;
  manufacturer_code: string;
  biomaterial_type_id: string;
  comment: string;
}

export interface DraftAliquot {
  clientId: string;
  manufacturer_code: string;
  lvl?: string;
  biomaterial_type_id: string;
  location_id: string;
  biobank_storage_id: string;
  temperature: number | null;
  shelf: string;
  rack: string;
  cell: string;
  coordinate: string;
  placed: boolean;
  reserved: boolean;
  queued?: boolean;
  comment?: string;
  existing?: boolean;
  dbId?: string;
  modified?: boolean;
  pendingDelete?: boolean;
  original?: DraftAliquotOriginal;
}

export interface DraftStand {
  clientId: string;
  barcode: string;
  standTypeId: string | null;
  rows: number;
  columns: number;
  batch: DraftBatchDefaults;
  purpose?: string;
  aliquots: DraftAliquot[];
}

export interface AliquotDraftBody {
  project_id: string | null;
  activeStandClientId: string | null;
  batch: DraftBatchDefaults;
  stands: DraftStand[];
  unplaced: DraftAliquot[];
}

export interface AliquotDraft {
  id: string;
  owner_username: string;
  payload: AliquotDraftBody;
  version: number;
  updated_at: string;
}
