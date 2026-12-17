import { and, eq, or, isNull, type SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { AliquotLock } from "../db/schemas/Locks.js";

interface ServiceContext<T extends Record<string, unknown> = Record<string, unknown>> {
  db: NodePgDatabase<T>;
}

interface SampleValidateData {
  id: string;
  project_id: string;
  patient_number: string | null;
  biomaterial_type_id: string | null;
}

/**
 * Сервис проверки каскадной блокировки аликвот / образцов биобанка
 */
export async function checkSampleLock(
  { db }: ServiceContext,
  sample: SampleValidateData
): Promise<{ isLocked: boolean; reason?: string; lockedBy?: string }> {
  
  const conditions: (SQL | undefined)[] = [
    // 1. Заблокирован конкретно этот образец по ID
    sample.id ? eq(AliquotLock.sample_id, sample.id) : undefined,
    

    and(
      eq(AliquotLock.project_id, sample.project_id),
      isNull(AliquotLock.sample_id), // Защита: блокировка не точечная
      isNull(AliquotLock.patient_number),
      isNull(AliquotLock.biomaterial_type_id)
    ),

    // 3. Заблокирован конкретный пациент внутри проекта (строгая проверка на string)
    typeof sample.patient_number === "string" && sample.patient_number.trim() !== ""
  ? and(
      eq(AliquotLock.project_id, sample.project_id),
      eq(AliquotLock.patient_number, sample.patient_number),
      isNull(AliquotLock.sample_id),
      isNull(AliquotLock.biomaterial_type_id)
    )
  : undefined,

    // 4. Заблокирован конкретный тип биоматериала у этого пациента (или у всего проекта)
    sample.biomaterial_type_id
      ? and(
          eq(AliquotLock.project_id, sample.project_id),
          isNull(AliquotLock.sample_id),
          typeof sample.patient_number === "string" && sample.patient_number.trim() !== ""
            ? eq(AliquotLock.patient_number, sample.patient_number)
            : isNull(AliquotLock.patient_number),
          eq(AliquotLock.biomaterial_type_id, sample.biomaterial_type_id)
        )
      : undefined
  ];

  // Фильтруем массив, удаляя undefined элементы
  const validConditions = conditions.filter((condition): condition is SQL => condition !== undefined);

  // Если нет ни одного условия (теоретически невозможно, но для безопасности)
  if (validConditions.length === 0) {
    return { isLocked: false };
  }

  const [activeLock] = await db
    .select()
    .from(AliquotLock)
    .where(or(...validConditions))
    .limit(1);

  if (activeLock) {
    return {
      isLocked: true,
      reason: activeLock.reason ?? undefined,
      lockedBy: activeLock.locked_by ?? undefined,
    };
  }

  return { isLocked: false };
}