import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { AliquotLock } from "../db/schemas/Locks.js";
import { Sample } from "../db/schemas/Sample.js";
import { checkSampleLock } from "./lockService.js"; 

export interface ServiceContext<T extends Record<string, unknown> = Record<string, unknown>> {
  db: NodePgDatabase<T>;
}

interface CreateLockData {
  reason: string;
  locked_by: string;
  sample_id?: string | null;
  project_id?: string | null;
  patient_number?: string | null;
  biomaterial_type_id?: string | null;
}

interface CustomServiceError extends Error {
  statusCode?: number;
  code?: string;
}

export async function createSampleLock(
  { db }: ServiceContext,
  data: CreateLockData
) {
  let projectId = data.project_id || null;
  let patientNumber = data.patient_number || null;
  let biomaterialTypeId = data.biomaterial_type_id || null;

  const throwAlreadyLocked = () => {
    const error = new Error("Эта сущность или область видимости уже заблокирована") as CustomServiceError;
    error.statusCode = 409;
    error.code = "ALREADY_LOCKED";
    throw error;
  };

  if (data.sample_id) {
    const [sample] = await db
      .select({ 
        id: Sample.id,
        project_id: Sample.project_id,
        patient_number: Sample.patient_number,
        biomaterial_type_id: Sample.biomaterial_type_id
      })
      .from(Sample)
      .where(eq(Sample.id, data.sample_id))
      .limit(1);

    if (!sample) {
      return null;
    }
    
    projectId = sample.project_id;
    patientNumber = sample.patient_number;
    biomaterialTypeId = sample.biomaterial_type_id;

    const lockCheck = await checkSampleLock({ db }, {
      id: sample.id,
      project_id: projectId || "",
      patient_number: patientNumber,
      biomaterial_type_id: biomaterialTypeId || ""
    });

    if (lockCheck.isLocked) {
      throwAlreadyLocked();
    }

    const [newLock] = await db
      .insert(AliquotLock)
      .values({
        locked_by: data.locked_by,
        reason: data.reason,
        sample_id: data.sample_id,     
        project_id: projectId,         
        patient_number: null,           
        biomaterial_type_id: null,    
      })
      .returning();

    return newLock;
  }

  if (data.patient_number) {
    const patientConditions = [eq(Sample.patient_number, data.patient_number)];
    if (projectId) {
      patientConditions.push(eq(Sample.project_id, projectId));
    }

    const patientSamples = await db
      .select({ project_id: Sample.project_id })
      .from(Sample)
      .where(and(...patientConditions));

    if (patientSamples.length === 0) {
      return null;
    }

    const uniqueProjectIds = Array.from(
      new Set(patientSamples.map((s) => s.project_id).filter((id): id is string => id !== null))
    );

    for (const projId of uniqueProjectIds) {
      const lockCheck = await checkSampleLock({ db }, {
        id: "",
        project_id: projId,
        patient_number: data.patient_number,
        biomaterial_type_id: biomaterialTypeId || ""
      });

      if (lockCheck.isLocked) {
        throwAlreadyLocked();
      }
    }

    return await db.transaction(async (tx) => {
      let lastLock = null;
      for (const projId of uniqueProjectIds) {
        const [newLock] = await tx
          .insert(AliquotLock)
          .values({
            locked_by: data.locked_by,
            reason: data.reason,
            sample_id: null,
            project_id: projId,
            patient_number: data.patient_number,
            biomaterial_type_id: null,
          })
          .returning();
        lastLock = newLock;
      }

      return lastLock;
    });
  }

  if (!projectId) {
    return null;
  }

  const lockCheck = await checkSampleLock({ db }, {
    id: "",
    project_id: projectId,
    patient_number: null,
    biomaterial_type_id: ""
  });

  if (lockCheck.isLocked) {
    throwAlreadyLocked();
  }

  const [newLock] = await db
    .insert(AliquotLock)
    .values({
      locked_by: data.locked_by,
      reason: data.reason,
      sample_id: null,
      project_id: projectId,
      patient_number: null,
      biomaterial_type_id: null,
    })
    .returning();

  return newLock;
}