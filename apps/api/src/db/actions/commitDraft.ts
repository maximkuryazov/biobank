import { and, eq, inArray, isNull } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { FastifyBaseLogger } from "fastify";
import type { Database } from "../Database.js";
import { AliquotDraft } from "../schemas/AliquotDraft.js";
import { BiomaterialType } from "../schemas/BiomaterialType.js";
import { Stand } from "../schemas/Stand.js";
import {
  type BulkSampleInput,
  type BulkTx,
  insertSamplesBulk,
} from "./insertSamplesBulk.js";
import { logAction } from "./logAction.js";
import { recalcStandCurrentCount } from "./recalcStandCurrentCount.js";
import {
  type BulkFKValidationError,
  validateSampleFKsBulk,
} from "./validateSampleFKs.js";

function isUniqueViolation(error: unknown, constraint: string): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; constraint?: string; cause?: unknown };
  if (err.code === "23505" && err.constraint === constraint) return true;
  return isUniqueViolation(err.cause, constraint);
}

type Db = NodePgDatabase<typeof Database>;

const EMPTY_BIOMATERIAL_NAME = "empty";

async function findOrCreateEmptyBiomaterialTypeId(tx: BulkTx): Promise<string> {
  const existing = await tx
    .select({ id: BiomaterialType.id })
    .from(BiomaterialType)
    .where(
      and(
        eq(BiomaterialType.name, EMPTY_BIOMATERIAL_NAME),
        isNull(BiomaterialType.deleted_at),
      ),
    )
    .limit(1);
  if (existing[0]) {
    return existing[0].id;
  }

  const inserted = await tx
    .insert(BiomaterialType)
    .values({
      name: EMPTY_BIOMATERIAL_NAME,
      description: "Системный тип для зарезервированных ячеек",
    })
    .onConflictDoNothing()
    .returning({ id: BiomaterialType.id });
  if (inserted[0]) {
    return inserted[0].id;
  }

  const reread = await tx
    .select({ id: BiomaterialType.id })
    .from(BiomaterialType)
    .where(
      and(
        eq(BiomaterialType.name, EMPTY_BIOMATERIAL_NAME),
        isNull(BiomaterialType.deleted_at),
      ),
    )
    .limit(1);
  if (reread[0]) {
    return reread[0].id;
  }
  throw new Error("empty_biomaterial_type_unavailable");
}

export type CommitStandInput = {
  barcode: string;
  stand_type_id: string;
  capacity: number;
  rows?: number;
  columns?: number;
  location_id?: string;
  biobank_storage_id?: string;
};

export type CommitSampleInput = Omit<BulkSampleInput, "stand_id"> & {
  stand_barcode?: string;
};

export type CommitDraftParams = {
  owner_username: string;
  version: number;
  stands: CommitStandInput[];
  samples: CommitSampleInput[];
  actor: { username: string; role: string };
};

export class DraftNotFoundError extends Error {
  constructor() {
    super("draft_not_found");
    this.name = "DraftNotFoundError";
  }
}

export class DraftVersionConflictError extends Error {
  constructor() {
    super("version_conflict");
    this.name = "DraftVersionConflictError";
  }
}

export class StandBarcodeConflictError extends Error {
  barcodes: string[];
  constructor(barcodes: string[]) {
    super("stand_barcode_conflict");
    this.name = "StandBarcodeConflictError";
    this.barcodes = barcodes;
  }
}

export class DraftFkValidationError extends Error {
  details: BulkFKValidationError[];
  constructor(details: BulkFKValidationError[]) {
    super("fk_validation_failed");
    this.name = "DraftFkValidationError";
    this.details = details;
  }
}

export async function commitDraft(
  db: Db,
  logger: FastifyBaseLogger,
  { owner_username, version, stands, samples, actor }: CommitDraftParams,
) {
  return db.transaction(async (tx) => {
    const draftRows = await tx
      .select({ id: AliquotDraft.id, version: AliquotDraft.version })
      .from(AliquotDraft)
      .where(eq(AliquotDraft.owner_username, owner_username))
      .for("update")
      .limit(1);

    const draft = draftRows[0];
    if (!draft) {
      throw new DraftNotFoundError();
    }
    if (draft.version !== version) {
      throw new DraftVersionConflictError();
    }

    const barcodes = [...new Set(stands.map((s) => s.barcode))];

    if (barcodes.length > 0) {
      const occupied = await tx
        .select({ barcode: Stand.barcode })
        .from(Stand)
        .where(and(inArray(Stand.barcode, barcodes), isNull(Stand.deleted_at)));
      if (occupied.length > 0) {
        throw new StandBarcodeConflictError(occupied.map((r) => r.barcode));
      }
    }

    const barcodeToId = new Map<string, string>();
    let standsCreated = 0;

    if (stands.length > 0) {
      const insertStands = () =>
        tx
          .insert(Stand)
          .values(
            stands.map((s) => ({
              barcode: s.barcode,
              stand_type_id: s.stand_type_id,
              capacity: s.capacity,
              rows: s.rows ?? null,
              columns: s.columns ?? null,
              location_id: s.location_id ?? null,
              biobank_storage_id: s.biobank_storage_id ?? null,
            })),
          )
          .returning();

      const createdStands = await insertStands().catch((err) => {
        if (isUniqueViolation(err, "stands_barcode_active_uniq")) {
          throw new StandBarcodeConflictError(barcodes);
        }
        throw err;
      });

      standsCreated = createdStands.length;
      for (const row of createdStands) {
        barcodeToId.set(row.barcode, row.id);
        await logAction(
          { db: tx, logger },
          {
            entity_type: "stand",
            entity_id: row.id,
            action: "dictionary_created",
            username: actor.username,
            role: actor.role,
            details: { barcode: row.barcode },
          },
        );
      }
    }

    const referencedBarcodes = [
      ...new Set(
        samples
          .map((s) => s.stand_barcode)
          .filter((b): b is string => !!b && !barcodeToId.has(b)),
      ),
    ];
    if (referencedBarcodes.length > 0) {
      const existingStands = await tx
        .select({ id: Stand.id, barcode: Stand.barcode })
        .from(Stand)
        .where(
          and(
            inArray(Stand.barcode, referencedBarcodes),
            isNull(Stand.deleted_at),
          ),
        );
      for (const row of existingStands) {
        barcodeToId.set(row.barcode, row.id);
      }
    }

    const needsEmptyType = samples.some(
      (s) => s.is_reserved === true && !s.biomaterial_type_id,
    );
    const emptyBiomaterialTypeId = needsEmptyType
      ? await findOrCreateEmptyBiomaterialTypeId(tx)
      : undefined;

    const resolvedSamples: BulkSampleInput[] = samples.map((sample) => {
      const { stand_barcode, ...rest } = sample;
      const stand_id = stand_barcode
        ? barcodeToId.get(stand_barcode)
        : undefined;
      const biomaterial_type_id =
        sample.is_reserved === true && !sample.biomaterial_type_id
          ? emptyBiomaterialTypeId
          : sample.biomaterial_type_id;
      return { ...rest, biomaterial_type_id, stand_id };
    });

    const fkErrors = await validateSampleFKsBulk(
      { db: tx, logger },
      resolvedSamples.map((s) => ({
        project_id: s.project_id,
        biomaterial_type_id: s.biomaterial_type_id,
        status_id: s.status_id,
        location_id: s.location_id,
        stand_id: s.stand_id,
        biobank_storage_id: s.biobank_storage_id,
      })),
    );
    if (fkErrors.length > 0) {
      throw new DraftFkValidationError(fkErrors);
    }

    for (const s of resolvedSamples) {
      if (!s.aliquot_number && !s.lvl) {
        throw new Error("sample_missing_both_codes");
      }
    }

    const { inserted, skipped } = await insertSamplesBulk(tx, logger, {
      samples: resolvedSamples,
      actor,
    });

    await recalcStandCurrentCount(
      tx,
      inserted.map((s) => s.stand_id),
    );

    await tx.delete(AliquotDraft).where(eq(AliquotDraft.id, draft.id));

    return {
      created: inserted.length,
      stands_created: standsCreated,
      samples: inserted,
      skipped,
    };
  });
}
