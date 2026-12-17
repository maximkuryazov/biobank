export interface Stand {
  id: string;
  barcode: string;
  capacity: number;
  rows?: number | null;
  columns?: number | null;
  location?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface StandInsert
  extends Omit<Stand, "id" | "created_at" | "updated_at"> {}
