import { sql } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { createSampleLock } from "../../services/locks.js";

export type CreateSampleLockWithAdvisoryLockInput = {
  reason: string;
  locked_by: string;
  sample_id?: string | null;
  project_id?: string | null;
  patient_number?: string | null;
  biomaterial_type_id?: string | null;
};

function lockKey(input: CreateSampleLockWithAdvisoryLockInput): string {
  if (input.patient_number) return `lock_patient_${input.patient_number.trim()}`;
  if (input.sample_id) return `lock_sample_${input.sample_id}`;
  return `lock_project_${input.project_id}`;
}

export async function createSampleLockWithAdvisoryLock(
  deps: DbActionDeps,
  input: CreateSampleLockWithAdvisoryLockInput,
) {
  return deps.db.transaction(async (tx: DbActionDeps["db"]) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey(input)}))`);

    return createSampleLock(
      { db: tx },
      {
        reason: input.reason,
        locked_by: input.locked_by,
        sample_id: input.sample_id,
        project_id: input.project_id,
        patient_number: input.patient_number,
        biomaterial_type_id: input.biomaterial_type_id,
      },
    );
  });
}

