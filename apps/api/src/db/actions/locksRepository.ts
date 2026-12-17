import { and, count, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { AliquotLock } from "../../db/schemas/Locks.js";
import { ActionLog } from "../../db/schemas/ActionLog.js";
import { Sample } from "../../db/schemas/Sample.js";
import { Project } from "../../db/schemas/Project.js";
import { BiomaterialType } from "../../db/schemas/BiomaterialType.js";
import { Location } from "../../db/schemas/Location.js";
import { checkSampleLock } from "../../services/lockService.js";
import { logAction } from "../../db/actions/logAction.js";
import type { FastifyBaseLogger } from "fastify";
import { createSampleLockWithAdvisoryLock } from "../../db/actions/createSampleLockWithAdvisoryLock.js";

interface RepositoryUser {
  username: string;
  role: string;
}

interface CreateLockBody {
  reason: string;
  biomaterial_type_id?: string | null;
  sample_id?: string | null;
  sample_ids?: string[];
  patient_number?: string | null;
  patient_numbers?: string[];
  project_id?: string | null;
  project_campaigns?: string[];
}

interface DeleteLockBody {
  ids?: string[];
  aliquot_numbers?: string[];
  patient_numbers?: string[];
  project_campaigns?: string[];
  reason: string;
}

interface RepositoryLogger {
  error: (msg: unknown) => void;
  info?: (msg: unknown) => void;
}

interface RepositoryLockError extends Error {
  code?: string;
  statusCode?: number;
}

export const locksRepository = {
  async getLogs(db: NodePgDatabase<Record<string, unknown>>, page = 1, limit = 10) {
    const offset = (page - 1) * limit;

    const [totalCountResult] = await db
      .select({ total: count() })
      .from(ActionLog)
      .where(eq(ActionLog.entity_type, "locks"));
        
    const totalCount = totalCountResult?.total || 0;

    const data = await db
      .select({
        id: ActionLog.id,
        action: ActionLog.action,
        entity_type: ActionLog.entity_type,
        entity_id: ActionLog.entity_id,
        details: ActionLog.details,
        created_at: ActionLog.created_at,
      })
      .from(ActionLog)
      .where(eq(ActionLog.entity_type, "locks"))
      .orderBy(desc(ActionLog.created_at))
      .limit(limit)
      .offset(offset);

    const formattedData = data.map(log => ({
      id: log.id,
      action: log.action,
      entity_type: log.entity_type,
      entity_id: log.entity_id,
      details: typeof log.details === "string" ? JSON.parse(log.details) : (log.details || {}),
      created_at: log.created_at instanceof Date ? log.created_at.toISOString() : String(log.created_at)
    }));

    return { data: formattedData, totalCount };
  },

  async getActiveLocks(db: NodePgDatabase<Record<string, unknown>>, page = 1, limit = 10) {
    const offset = (page - 1) * limit;

    const [totalCountResult] = await db
      .select({ total: count() })
      .from(AliquotLock);
    const totalCount = totalCountResult?.total || 0;

    const data = await db
      .select({
        id: AliquotLock.id,
        locked_by: AliquotLock.locked_by,
        reason: AliquotLock.reason,
        sample_id: AliquotLock.sample_id,
        project_id: AliquotLock.project_id,
        lock_patient_number: AliquotLock.patient_number,
        sample_patient_field: Sample.patient_number,
        biomaterial_type_id: AliquotLock.biomaterial_type_id,
        created_at: AliquotLock.created_at,
        aliquot_number: Sample.aliquot_number, 
        project_campaign_field: Project.campaign
      })
      .from(AliquotLock)
      .leftJoin(Sample, eq(AliquotLock.sample_id, Sample.id))
      .leftJoin(Project, eq(AliquotLock.project_id, Project.id))
      .orderBy(desc(AliquotLock.created_at))
      .limit(limit)
      .offset(offset);

    const formattedData = data.map(lock => ({
      id: lock.id,
      locked_by: lock.locked_by,
      reason: lock.reason,
      sample_id: lock.sample_id,
      project_id: lock.project_id,
      project_name: lock.project_campaign_field || null,
      patient_number: lock.lock_patient_number || lock.sample_patient_field || null,
      biomaterial_type_id: lock.biomaterial_type_id,
      aliquot_number: lock.aliquot_number,
      created_at: lock.created_at instanceof Date ? lock.created_at.toISOString() : String(lock.created_at)
    }));

    return { data: formattedData, totalCount };
  },

  async checkBarcodes(db: NodePgDatabase<Record<string, unknown>>, aliquotNumber: string) {
    const samples = await db
      .select({
        id: Sample.id,
        aliquot_number: Sample.aliquot_number,
        project_id: Sample.project_id,
        project_name: Project.campaign,
        biomaterial_type_id: Sample.biomaterial_type_id,
        biomaterial_name: BiomaterialType.name,
        location_id: Sample.location_id,
        location_name: Location.name,
        patient_number: Sample.patient_number,
        visit_number: Sample.visit_number,
        lvl: Sample.lvl,
        rack_position: Sample.rack_position,
      })
      .from(Sample)
      .leftJoin(Location, eq(Sample.location_id, Location.id))
      .leftJoin(Project, eq(Sample.project_id, Project.id))
      .leftJoin(BiomaterialType, eq(Sample.biomaterial_type_id, BiomaterialType.id))
      .where(eq(Sample.aliquot_number, aliquotNumber));

    if (samples.length === 0) {
      return [];
    }

    const results = [];
    for (const sample of samples) {
      const lockCheck = await checkSampleLock(
        { db }, 
        {
          id: sample.id,
          project_id: sample.project_id || "",
          patient_number: sample.patient_number,
          biomaterial_type_id: sample.biomaterial_type_id || ""
        }
      );

      results.push({
        ...sample,
        isLocked: lockCheck.isLocked,
        lockReason: lockCheck.reason || null,
        lockedBy: lockCheck.lockedBy || null
      });
    }

    return results;
  },

  async createLocksBulk(
    db: NodePgDatabase<Record<string, unknown>>,
    user: RepositoryUser,
    body: CreateLockBody,
    logger: FastifyBaseLogger
  ) {
    const hasProjects = (body.project_id) || (body.project_campaigns && body.project_campaigns.length > 0);
    const hasPatients = (body.patient_number) || (body.patient_numbers && body.patient_numbers.length > 0);
    const hasSamples = (body.sample_id) || (body.sample_ids && body.sample_ids.length > 0);

    const report = {
      total: 0,
      locked: 0,
      already: 0,
      not_found: {
        count: 0,
        sample_ids: [] as string[]
      }
    };

     if (hasSamples) {
      const targets: string[] = [];
      if (body.sample_id) targets.push(body.sample_id);
      if (body.sample_ids) targets.push(...body.sample_ids);
      const uniqueTargets = Array.from(new Set(targets));
      report.total = uniqueTargets.length;

      const existingSamples = await db
        .select({ 
          id: Sample.id, 
          project_id: Sample.project_id,
          patient_number: Sample.patient_number,
          biomaterial_type_id: Sample.biomaterial_type_id
        })
        .from(Sample)
        .where(inArray(Sample.id, uniqueTargets));

      const foundSampleIds = new Set(existingSamples.map(s => s.id));
      const notFoundIds = uniqueTargets.filter(id => !foundSampleIds.has(id));
      
      report.not_found.count = notFoundIds.length;
      report.not_found.sample_ids = notFoundIds.slice(0, 100);

      const samplesToProcess: typeof existingSamples = [];
      for (const sample of existingSamples) {
        try {
          const lockCheck = await checkSampleLock({ db }, {
            id: sample.id,
            project_id: sample.project_id ?? "",
            patient_number: sample.patient_number,
            biomaterial_type_id: sample.biomaterial_type_id ?? ""
          });

          if (lockCheck.isLocked) {
            report.already++;
          } else {
            samplesToProcess.push(sample);
          }
        } catch (error: unknown) {
          const err = error as RepositoryLockError;
          if (err.code === "ALREADY_LOCKED" || err.statusCode === 409) {
            report.already++;
          } else {
            throw err;
          }
        }
      }

      if (samplesToProcess.length > 0) {
        const insertValues = samplesToProcess.map(s => ({
          locked_by: user.username,
          reason: body.reason,
          sample_id: s.id,
          project_id: s.project_id,
          patient_number: null,
          biomaterial_type_id: null,
        }));

        await db.transaction(async (tx) => {
          const rawKeys = samplesToProcess.map(s => {
            if (s.id) return `lock_sample_${s.id}`;
            if (s.patient_number) return `lock_patient_${s.patient_number.trim()}`;
            return `lock_project_${s.project_id}`;
          });
          
          const sortedUniqueKeys = Array.from(new Set(rawKeys)).sort();

          for (const key of sortedUniqueKeys) {
            await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${key}))`);
          }

          const newLocks = await tx.insert(AliquotLock).values(insertValues).returning();
          report.locked = newLocks.length;

          for (const row of newLocks) {
            await logAction(
              { db: tx, logger },
              {
                entity_type: "locks",
                entity_id: row.id,
                action: "sample_locked",
                username: user.username,
                role: user.role,
                details: { reason: row.reason, targets: { sample_id: row.sample_id } },
              },
            );
          }
        });
      }

      return report;
    }

    if (hasPatients) {
      const patientTargets: string[] = [];
      if (body.patient_number) patientTargets.push(body.patient_number);
      if (body.patient_numbers) patientTargets.push(...body.patient_numbers);
      const uniquePatients = Array.from(new Set(patientTargets.map(p => p.trim())));
      report.total = uniquePatients.length;

      const resolvedProjectId = body.project_id || null;

      for (const pNumber of uniquePatients) {
        try {
          const newLock = await createSampleLockWithAdvisoryLock(
            { db, logger },
            {
              reason: body.reason,
              locked_by: user.username,
              patient_number: pNumber,
              project_id: resolvedProjectId,
              biomaterial_type_id: body.biomaterial_type_id || null
            }
          );

          if (newLock) {
            report.locked++;
            await logAction(
              { db, logger },
              {
                entity_type: "locks",
                entity_id: newLock.id,
                action: "sample_locked",
                username: user.username,
                role: user.role,
                details: { reason: newLock.reason, targets: { patient_number: newLock.patient_number } },
              }
            );
          } else {
            report.not_found.count++;
          }
        } catch (error: unknown) {
          const err = error as RepositoryLockError;
          if (err.code === "ALREADY_LOCKED" || err.statusCode === 409) {
            report.already++;
          } else {
            throw err;
          }
        }
      }
      return report;
    }

    if (hasProjects) {
      const projectCampaignTargets: string[] = [];
      if (body.project_id) projectCampaignTargets.push(body.project_id);
      if (body.project_campaigns) projectCampaignTargets.push(...body.project_campaigns);
      const uniqueCampaigns = Array.from(new Set(projectCampaignTargets.map(c => c.trim())));
      report.total = uniqueCampaigns.length;

      for (const campaignName of uniqueCampaigns) {
        try {
          const [projectRow] = await db
            .select({ id: Project.id })
            .from(Project)
            .where(eq(Project.campaign, campaignName))
            .limit(1);

          if (!projectRow) {
            report.not_found.count++;
            continue;
          }

          const newLock = await createSampleLockWithAdvisoryLock(
            { db, logger },
            {
              reason: body.reason,
              locked_by: user.username,
              project_id: projectRow.id,
              biomaterial_type_id: body.biomaterial_type_id || null
            }
          );

          if (newLock) {
            report.locked++;
            await logAction(
              { db, logger },
              {
                entity_type: "locks",
                entity_id: newLock.id,
                action: "sample_locked",
                username: user.username,
                role: user.role,
                details: { reason: newLock.reason, targets: { project_id: newLock.project_id } },
              }
            );
          }
        } catch (error: unknown) {
          const err = error as RepositoryLockError;
          if (err.code === "ALREADY_LOCKED" || err.statusCode === 409) {
            report.already++;
          } else {
            throw err;
          }
        }
      }
      return report;
    }
  },

  async deleteLocks(
    db: NodePgDatabase<Record<string, unknown>>,
    user: RepositoryUser,
    body: DeleteLockBody,
    logger: FastifyBaseLogger
  ) {
    const { reason } = body;
    const targetLockIdsSet = new Set<string>();

    if (body.ids && body.ids.length > 0) {
      body.ids.forEach(id => targetLockIdsSet.add(id));
    }
    if (body.aliquot_numbers && body.aliquot_numbers.length > 0) {
      const cleanBarcodes = body.aliquot_numbers.map(b => b.trim()).filter(Boolean);
      if (cleanBarcodes.length > 0) {
        const locksByBarcode = await db
          .select({ id: AliquotLock.id })
          .from(AliquotLock)
          .innerJoin(Sample, eq(AliquotLock.sample_id, Sample.id))
          .where(inArray(Sample.aliquot_number, cleanBarcodes));
        locksByBarcode.forEach(lock => targetLockIdsSet.add(lock.id));
      }
    }
    if (body.patient_numbers && body.patient_numbers.length > 0) {
      const cleanPatients = body.patient_numbers.map(p => p.trim()).filter(Boolean);
      if (cleanPatients.length > 0) {
        const locksByPatientDirect = await db
          .select({ id: AliquotLock.id })
          .from(AliquotLock)
          .where(
            and(
              inArray(AliquotLock.patient_number, cleanPatients),
              isNull(AliquotLock.sample_id)
            )
          );
        locksByPatientDirect.forEach(lock => targetLockIdsSet.add(lock.id));
      }
    }
    if (body.project_campaigns && body.project_campaigns.length > 0) {
      const cleanCampaigns = body.project_campaigns.map(c => c.trim()).filter(Boolean);
      if (cleanCampaigns.length > 0) {
        const locksByProject = await db
          .select({ id: AliquotLock.id })
          .from(AliquotLock)
          .innerJoin(Project, eq(AliquotLock.project_id, Project.id))
          .where(
            and(
              inArray(Project.campaign, cleanCampaigns),
              isNull(AliquotLock.sample_id),
              isNull(AliquotLock.patient_number)
            )
          );
        locksByProject.forEach(lock => targetLockIdsSet.add(lock.id));
      }
    }

    const targetLockIds = Array.from(targetLockIdsSet);
    if (targetLockIds.length === 0) {
      return { status: 404, error: "По указанным критериям активных блокировок не найдено", count: 0 };
    }

    const existingLocks = await db
      .select()
      .from(AliquotLock)
      .where(inArray(AliquotLock.id, targetLockIds));

    if (body.ids && body.ids.length > 0 && existingLocks.length < body.ids.length) {
      return { status: 404, error: "По указанным критериям активных блокировок не найдено", count: 0 };
    }

    if (user.role !== "admin") {
      const hasForeignLock = existingLocks.some(lock => lock.locked_by !== user.username);
      if (hasForeignLock) {
        return { status: 403, error: "Forbidden", count: 0 };
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(AliquotLock)
        .where(inArray(AliquotLock.id, targetLockIds));

      for (const lock of existingLocks) {
        await logAction(
          { db: tx, logger },
          {
            entity_type: "locks",
            entity_id: lock.id,
            action: "sample_unlocked",
            username: user.username,
            role: user.role,
            details: { 
              lock_reason: lock.reason,
              unlock_reason: reason 
            },
          },
        );
      }
    });

    return { status: 200, count: existingLocks.length };
  }
};