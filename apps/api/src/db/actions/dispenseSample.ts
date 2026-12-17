import { and, eq, isNull, sql } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { checkSampleLock } from "../../services/lockService.js";
import { Sample, type SampleSelect } from "../schemas/Sample.js";
import { logAction } from "./logAction.js";
import { sampleSelectFields } from "./sampleSelectFields.js";

export type DispenseInput = {
  sample_id: string;
  volume_taken?: number;
  recipient?: string;
  notes?: string;
  username: string;
  role: string;
};

export type DispenseError =
  | { kind: "not_found" }
  | { kind: "conflict"; message: string };

export type DispensedSample = SampleSelect & {
  usage_status: "full" | "partial" | "depleted" | "unknown";
};

export type DispenseResult =
  | { ok: true; sample: DispensedSample }
  | { ok: false; error: DispenseError };

export async function dispenseSample(
  deps: DbActionDeps,
  input: DispenseInput,
): Promise<DispenseResult> {
  return deps.db.transaction(async (tx: DbActionDeps["db"]) => {
    const [sampleData] = await tx
      .select({
        id: Sample.id,
        project_id: Sample.project_id,
        patient_number: Sample.patient_number,
        biomaterial_type_id: Sample.biomaterial_type_id,
      })
      .from(Sample)
      .where(and(eq(Sample.id, input.sample_id), isNull(Sample.deleted_at)))
      .limit(1);

    if (!sampleData) {
      return { ok: false, error: { kind: "not_found" } };
    }

    const lockStatus = await checkSampleLock(
      { db: tx },
      {
        id: sampleData.id,
        project_id: sampleData.project_id,
        patient_number: sampleData.patient_number,
        biomaterial_type_id: sampleData.biomaterial_type_id,
      },
    );

    if (lockStatus.isLocked) {
      return {
        ok: false,
        error: {
          kind: "conflict",
          message: `Образец заблокирован: ${lockStatus.reason}`,
        },
      };
    }

    let sample: DispensedSample | null = null;

    if (input.volume_taken !== undefined) {
      const amount = String(input.volume_taken);
      const updated = await tx
        .update(Sample)
        .set({
          volume_remaining: sql`${Sample.volume_remaining} - ${amount}::numeric`,
          updated_at: new Date(),
        })
        .where(
          and(
            eq(Sample.id, input.sample_id),
            isNull(Sample.deleted_at),
            sql`${Sample.volume_remaining} IS NOT NULL`,
            sql`${Sample.volume_remaining} >= ${amount}::numeric`,
          ),
        )
        .returning(sampleSelectFields);

      if (updated.length === 0) {
        const existing = await tx
          .select({
            id: Sample.id,
            vr: Sample.volume_remaining,
          })
          .from(Sample)
          .where(and(eq(Sample.id, input.sample_id), isNull(Sample.deleted_at)))
          .limit(1);
        if (existing.length === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        if (existing[0].vr === null) {
          return {
            ok: false,
            error: {
              kind: "conflict",
              message: "Sample has no tracked volume",
            },
          };
        }
        return {
          ok: false,
          error: {
            kind: "conflict",
            message: "Insufficient volume remaining",
          },
        };
      }

      sample = updated[0] as DispensedSample;
    } else {
      const rows = await tx
        .select(sampleSelectFields)
        .from(Sample)
        .where(and(eq(Sample.id, input.sample_id), isNull(Sample.deleted_at)))
        .limit(1);
      if (rows.length === 0) {
        return { ok: false, error: { kind: "not_found" } };
      }
      sample = rows[0] as DispensedSample;
    }

    await logAction(
      { db: tx, logger: deps.logger },
      {
        entity_type: "sample",
        entity_id: input.sample_id,
        action: "dispensed",
        username: input.username,
        role: input.role,
        details: {
          volume_taken: input.volume_taken ?? null,
          recipient: input.recipient ?? null,
          notes: input.notes ?? null,
        },
      },
    );

    return { ok: true, sample };
  });
}
