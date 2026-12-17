import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { ActionLog, type ActionLogInsert } from "../schemas/ActionLog.js";

export type EntityType =
  | "sample"
  | "project"
  | "stand"
  | "stand_type"
  | "transfer"
  | "location"
  | "biomaterial_type"
  | "status"
  | "locks"
  | "biobank_storage";

export type LogActionParams = {
  entity_type: EntityType;
  entity_id?: string | null;
  action: string;
  username: string;
  role: string;
  details?: Record<string, unknown>;
};

function toLogEntry(params: LogActionParams): ActionLogInsert {
  return {
    username: params.username,
    role: params.role,
    action: params.action,
    entity_type: params.entity_type,
    entity_id: params.entity_id ?? null,
    details: params.details ?? {},
  };
}

export async function logAction(
  deps: DbActionDeps,
  params: LogActionParams,
): Promise<void> {
  try {
    await deps.db.insert(ActionLog).values(toLogEntry(params));
  } catch (err) {
    deps.logger.error({ err }, "logAction failed");
  }
}

export async function logActions(
  deps: DbActionDeps,
  params: LogActionParams[],
): Promise<void> {
  if (params.length === 0) return;

  try {
    await deps.db.insert(ActionLog).values(params.map(toLogEntry));
  } catch (err) {
    deps.logger.error({ err }, "logActions failed");
  }
}
