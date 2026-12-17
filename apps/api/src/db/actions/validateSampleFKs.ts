import { and, eq, inArray, isNull } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { BiobankStorage } from "../schemas/BiobankStorage.js";
import { BiomaterialType } from "../schemas/BiomaterialType.js";
import { Location } from "../schemas/Location.js";
import { Project } from "../schemas/Project.js";
import { Stand } from "../schemas/Stand.js";
import { Status } from "../schemas/Status.js";

export type FKValidationInput = {
  project_id?: string | null;
  biomaterial_type_id?: string | null;
  status_id?: string | null;
  location_id?: string | null;
  stand_id?: string | null;
  biobank_storage_id?: string | null;
};

export type FKValidationError = {
  field: string;
  id: string;
  reason: "not_found" | "deleted" | "stand_not_accepting";
};

export async function validateSampleFKs(
  deps: DbActionDeps,
  input: FKValidationInput,
): Promise<FKValidationError[]> {
  const errors: FKValidationError[] = [];

  const checks: Array<Promise<void>> = [];

  if (input.project_id) {
    const id = input.project_id;
    checks.push(
      (async () => {
        const rows = await deps.db
          .select({ id: Project.id, archived: Project.is_archived })
          .from(Project)
          .where(eq(Project.id, id))
          .limit(1);
        if (rows.length === 0) {
          errors.push({ field: "project_id", id, reason: "not_found" });
        } else if (rows[0].archived) {
          errors.push({ field: "project_id", id, reason: "deleted" });
        }
      })(),
    );
  }
  if (input.biomaterial_type_id) {
    const id = input.biomaterial_type_id;
    checks.push(
      (async () => {
        const rows = await deps.db
          .select({ id: BiomaterialType.id })
          .from(BiomaterialType)
          .where(
            and(eq(BiomaterialType.id, id), isNull(BiomaterialType.deleted_at)),
          )
          .limit(1);
        if (rows.length === 0) {
          errors.push({
            field: "biomaterial_type_id",
            id,
            reason: "not_found",
          });
        }
      })(),
    );
  }
  if (input.status_id) {
    const id = input.status_id;
    checks.push(
      (async () => {
        const rows = await deps.db
          .select({ id: Status.id })
          .from(Status)
          .where(and(eq(Status.id, id), isNull(Status.deleted_at)))
          .limit(1);
        if (rows.length === 0) {
          errors.push({ field: "status_id", id, reason: "not_found" });
        }
      })(),
    );
  }
  if (input.location_id) {
    const id = input.location_id;
    checks.push(
      (async () => {
        const rows = await deps.db
          .select({ id: Location.id })
          .from(Location)
          .where(and(eq(Location.id, id), isNull(Location.deleted_at)))
          .limit(1);
        if (rows.length === 0) {
          errors.push({ field: "location_id", id, reason: "not_found" });
        }
      })(),
    );
  }
  if (input.stand_id) {
    const id = input.stand_id;
    checks.push(
      (async () => {
        const rows = await deps.db
          .select({ id: Stand.id, stand_status: Stand.stand_status })
          .from(Stand)
          .where(and(eq(Stand.id, id), isNull(Stand.deleted_at)))
          .limit(1);
        if (rows.length === 0) {
          errors.push({ field: "stand_id", id, reason: "not_found" });
        } else if (
          rows[0].stand_status === "sealed" ||
          rows[0].stand_status === "full"
        ) {
          errors.push({
            field: "stand_id",
            id,
            reason: "stand_not_accepting",
          });
        }
      })(),
    );
  }
  if (input.biobank_storage_id) {
    const id = input.biobank_storage_id;
    checks.push(
      (async () => {
        const rows = await deps.db
          .select({ id: BiobankStorage.id })
          .from(BiobankStorage)
          .where(
            and(eq(BiobankStorage.id, id), isNull(BiobankStorage.deleted_at)),
          )
          .limit(1);
        if (rows.length === 0) {
          errors.push({
            field: "biobank_storage_id",
            id,
            reason: "not_found",
          });
        }
      })(),
    );
  }

  await Promise.all(checks);
  return errors;
}

export type BulkFKValidationError = {
  row_index: number;
  errors: FKValidationError[];
};

export async function validateSampleFKsBulk(
  deps: DbActionDeps,
  items: FKValidationInput[],
): Promise<BulkFKValidationError[]> {
  const projectIds = new Set<string>();
  const bmIds = new Set<string>();
  const statusIds = new Set<string>();
  const locationIds = new Set<string>();
  const standIds = new Set<string>();
  const storageIds = new Set<string>();

  for (const item of items) {
    if (item.project_id) projectIds.add(item.project_id);
    if (item.biomaterial_type_id) bmIds.add(item.biomaterial_type_id);
    if (item.status_id) statusIds.add(item.status_id);
    if (item.location_id) locationIds.add(item.location_id);
    if (item.stand_id) standIds.add(item.stand_id);
    if (item.biobank_storage_id) storageIds.add(item.biobank_storage_id);
  }

  const [projects, bms, statuses, locations, stands, storages] =
    await Promise.all([
      projectIds.size
        ? deps.db
            .select({ id: Project.id, archived: Project.is_archived })
            .from(Project)
            .where(inArray(Project.id, Array.from(projectIds)))
        : Promise.resolve([] as Array<{ id: string; archived: boolean }>),
      bmIds.size
        ? deps.db
            .select({ id: BiomaterialType.id })
            .from(BiomaterialType)
            .where(
              and(
                inArray(BiomaterialType.id, Array.from(bmIds)),
                isNull(BiomaterialType.deleted_at),
              ),
            )
        : Promise.resolve([] as Array<{ id: string }>),
      statusIds.size
        ? deps.db
            .select({ id: Status.id })
            .from(Status)
            .where(
              and(
                inArray(Status.id, Array.from(statusIds)),
                isNull(Status.deleted_at),
              ),
            )
        : Promise.resolve([] as Array<{ id: string }>),
      locationIds.size
        ? deps.db
            .select({ id: Location.id })
            .from(Location)
            .where(
              and(
                inArray(Location.id, Array.from(locationIds)),
                isNull(Location.deleted_at),
              ),
            )
        : Promise.resolve([] as Array<{ id: string }>),
      standIds.size
        ? deps.db
            .select({ id: Stand.id, stand_status: Stand.stand_status })
            .from(Stand)
            .where(
              and(
                inArray(Stand.id, Array.from(standIds)),
                isNull(Stand.deleted_at),
              ),
            )
        : Promise.resolve(
            [] as Array<{
              id: string;
              stand_status: "filling" | "full" | "sealed";
            }>,
          ),
      storageIds.size
        ? deps.db
            .select({ id: BiobankStorage.id })
            .from(BiobankStorage)
            .where(
              and(
                inArray(BiobankStorage.id, Array.from(storageIds)),
                isNull(BiobankStorage.deleted_at),
              ),
            )
        : Promise.resolve([] as Array<{ id: string }>),
    ]);

  const projectSet = new Map<string, boolean>(
    projects.map((r: { id: string; archived: boolean }) => [r.id, r.archived]),
  );
  const bmSet = new Set(bms.map((r: { id: string }) => r.id));
  const statusSet = new Set(statuses.map((r: { id: string }) => r.id));
  const locationSet = new Set(locations.map((r: { id: string }) => r.id));
  const standMap = new Map<string, "filling" | "full" | "sealed">(
    stands.map(
      (r: { id: string; stand_status: "filling" | "full" | "sealed" }) => [
        r.id,
        r.stand_status,
      ],
    ),
  );
  const storageSet = new Set(storages.map((r: { id: string }) => r.id));

  const result: BulkFKValidationError[] = [];

  items.forEach((item, idx) => {
    const errs: FKValidationError[] = [];
    if (item.project_id) {
      if (!projectSet.has(item.project_id)) {
        errs.push({
          field: "project_id",
          id: item.project_id,
          reason: "not_found",
        });
      } else if (projectSet.get(item.project_id)) {
        errs.push({
          field: "project_id",
          id: item.project_id,
          reason: "deleted",
        });
      }
    }
    if (item.biomaterial_type_id && !bmSet.has(item.biomaterial_type_id)) {
      errs.push({
        field: "biomaterial_type_id",
        id: item.biomaterial_type_id,
        reason: "not_found",
      });
    }
    if (item.status_id && !statusSet.has(item.status_id)) {
      errs.push({
        field: "status_id",
        id: item.status_id,
        reason: "not_found",
      });
    }
    if (item.location_id && !locationSet.has(item.location_id)) {
      errs.push({
        field: "location_id",
        id: item.location_id,
        reason: "not_found",
      });
    }
    if (item.stand_id) {
      const status = standMap.get(item.stand_id);
      if (status === undefined) {
        errs.push({
          field: "stand_id",
          id: item.stand_id,
          reason: "not_found",
        });
      } else if (status === "sealed" || status === "full") {
        errs.push({
          field: "stand_id",
          id: item.stand_id,
          reason: "stand_not_accepting",
        });
      }
    }
    if (item.biobank_storage_id && !storageSet.has(item.biobank_storage_id)) {
      errs.push({
        field: "biobank_storage_id",
        id: item.biobank_storage_id,
        reason: "not_found",
      });
    }
    if (errs.length > 0) {
      result.push({ row_index: idx, errors: errs });
    }
  });

  return result;
}
