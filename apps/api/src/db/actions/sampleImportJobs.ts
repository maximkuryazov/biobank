import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Database } from "../Database.js";
import {
  SampleImportError,
  type SampleImportErrorInsert,
  SampleImportJob,
  type SampleImportJobSelect,
} from "../schemas/SampleImportJob.js";
import type { BulkTx } from "./insertSamplesBulk.js";

type Db = NodePgDatabase<typeof Database>;

const sampleImportJobSummaryFields = {
  id: SampleImportJob.id,
  owner_username: SampleImportJob.owner_username,
  owner_role: SampleImportJob.owner_role,
  filename: SampleImportJob.filename,
  status: SampleImportJob.status,
  total_rows: SampleImportJob.total_rows,
  processed_rows: SampleImportJob.processed_rows,
  imported_rows: SampleImportJob.imported_rows,
  failed_rows: SampleImportJob.failed_rows,
  duplicate_rows: SampleImportJob.duplicate_rows,
  error_message: SampleImportJob.error_message,
  created_at: SampleImportJob.created_at,
  started_at: SampleImportJob.started_at,
  completed_at: SampleImportJob.completed_at,
  updated_at: SampleImportJob.updated_at,
};

export async function createSampleImportJob(
  db: Db,
  input: {
    owner_username: string;
    owner_role: string;
    filename: string;
    source_file: Buffer;
  },
): Promise<SampleImportJobSelect> {
  const [job] = await db.insert(SampleImportJob).values(input).returning();
  return job;
}

export async function requeueInterruptedSampleImports(db: Db): Promise<void> {
  await db
    .update(SampleImportJob)
    .set({
      status: "pending",
      started_at: null,
      error_message: null,
      result_file: null,
      updated_at: new Date(),
    })
    .where(eq(SampleImportJob.status, "processing"));
}

export async function claimNextSampleImportJob(
  db: Db,
): Promise<SampleImportJobSelect | null> {
  return db.transaction(async (tx) => {
    const [candidate] = await tx
      .select()
      .from(SampleImportJob)
      .where(eq(SampleImportJob.status, "pending"))
      .orderBy(asc(SampleImportJob.created_at))
      .limit(1);

    if (!candidate) return null;

    const [claimed] = await tx
      .update(SampleImportJob)
      .set({
        status: "processing",
        started_at: new Date(),
        updated_at: new Date(),
      })
      .where(
        and(
          eq(SampleImportJob.id, candidate.id),
          eq(SampleImportJob.status, "pending"),
        ),
      )
      .returning();

    return claimed ?? null;
  });
}

export async function setSampleImportJobTotal(
  db: Db,
  jobId: string,
  totalRows: number,
): Promise<void> {
  await db
    .update(SampleImportJob)
    .set({ total_rows: totalRows, updated_at: new Date() })
    .where(eq(SampleImportJob.id, jobId));
}

export async function updateSampleImportJobProgress(
  tx: BulkTx,
  jobId: string,
  progress: {
    processed_rows: number;
    imported_rows: number;
    duplicate_rows: number;
    failed_rows: number;
  },
): Promise<void> {
  await tx
    .update(SampleImportJob)
    .set({ ...progress, updated_at: new Date() })
    .where(eq(SampleImportJob.id, jobId));
}

export async function appendSampleImportErrors(
  tx: BulkTx,
  errors: SampleImportErrorInsert[],
): Promise<void> {
  if (errors.length === 0) return;
  await tx
    .insert(SampleImportError)
    .values(errors)
    .onConflictDoUpdate({
      target: [SampleImportError.job_id, SampleImportError.row_number],
      set: {
        row_data: sql`excluded.row_data`,
        reason: sql`excluded.reason`,
        kind: sql`excluded.kind`,
      },
    });
}

export async function completeSampleImportJob(
  db: Db,
  jobId: string,
  progress: {
    processed_rows: number;
    imported_rows: number;
    duplicate_rows: number;
    failed_rows: number;
    result_file: Buffer | null;
  },
): Promise<void> {
  await db
    .update(SampleImportJob)
    .set({
      ...progress,
      status: "completed",
      source_file: null,
      completed_at: new Date(),
      updated_at: new Date(),
    })
    .where(eq(SampleImportJob.id, jobId));
}

export async function failSampleImportJob(
  db: Db,
  jobId: string,
  message: string,
): Promise<void> {
  await db
    .update(SampleImportJob)
    .set({
      status: "failed",
      source_file: null,
      result_file: null,
      error_message: message,
      completed_at: new Date(),
      updated_at: new Date(),
    })
    .where(eq(SampleImportJob.id, jobId));
}

export async function getSampleImportJob(
  db: Db,
  jobId: string,
  ownerUsername: string,
) {
  const [job] = await db
    .select(sampleImportJobSummaryFields)
    .from(SampleImportJob)
    .where(
      and(
        eq(SampleImportJob.id, jobId),
        eq(SampleImportJob.owner_username, ownerUsername),
      ),
    )
    .limit(1);
  return job ?? null;
}

export async function getSampleImportResultFile(
  db: Db,
  jobId: string,
  ownerUsername: string,
): Promise<Buffer | null> {
  const [job] = await db
    .select({ result_file: SampleImportJob.result_file })
    .from(SampleImportJob)
    .where(
      and(
        eq(SampleImportJob.id, jobId),
        eq(SampleImportJob.owner_username, ownerUsername),
      ),
    )
    .limit(1);
  return job?.result_file ?? null;
}

export async function getSampleImportErrors(
  db: Db,
  jobId: string,
): Promise<Array<typeof SampleImportError.$inferSelect>> {
  return db
    .select()
    .from(SampleImportError)
    .where(eq(SampleImportError.job_id, jobId))
    .orderBy(asc(SampleImportError.row_number));
}

export async function deleteSampleImportErrors(
  db: Db,
  jobIds: string[],
): Promise<void> {
  if (jobIds.length === 0) return;
  await db
    .delete(SampleImportError)
    .where(inArray(SampleImportError.job_id, jobIds));
}
