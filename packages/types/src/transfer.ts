export interface Transfer {
  id: string;
  sample_id: string;
  from_lab: string;
  to_lab: string;
  transfer_date: string;
  status: "pending" | "in_transit" | "completed";
  notes?: string;
  initiated_by: string;
  created_at: string;
  updated_at: string;
}

export interface TransferInsert
  extends Omit<Transfer, "id" | "created_at" | "updated_at"> {}
