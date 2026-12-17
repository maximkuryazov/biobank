import "dotenv/config";
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { eq, sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { Sample, type SampleInsert } from "../src/db/schemas/Sample";
import { Stand } from "../src/db/schemas/Stand";
import { Status } from "../src/db/schemas/Status";
import { inferStandCapacity, inferStandSize } from "../src/shared/standSize";

const DEFAULT_PATH =
  "/Users/a.terekhova/Downloads/Копия ТХ аликвот после инвентаризации - Лист1.csv";
const CSV_PATH = process.argv[2] ?? DEFAULT_PATH;
const CHUNK = 1000;

type Row = {
  Проект?: string;
  "Тип образца"?: string;
  "Номер пациента"?: string;
  "Номер визита"?: string;
  "lv-код криопробирки"?: string;
  "№ аликвоты"?: string;
  "Позиция в штативе"?: string;
  "№ штатива"?: string;
  "Статус штатива"?: string;
  Ячейка?: string;
  Полка?: string;
  Рэк?: string;
  "Биобанк (хранилище)"?: string;
  "Температурный режим"?: string;
  Локация?: string;
  Назначение?: string;
};

function norm(v: string | undefined): string | null {
  if (v === undefined || v === null) return null;
  const t = String(v).trim();
  return t.length === 0 ? null : t;
}

function mapStandStatus(v: string | null): "filling" | "full" | "sealed" {
  if (v === null) return "filling";
  const t = v.toLowerCase();
  if (t === "заполнен" || t === "full") return "full";
  if (t === "sealed" || t === "запечатан") return "sealed";
  return "filling";
}

async function main() {
  console.log(`Importing from: ${CSV_PATH}`);
  const buf = readFileSync(CSV_PATH);
  const records = parse(buf, {
    columns: (header: string[]) => header.map((h) => h.trim()),
    skip_empty_lines: true,
    bom: true,
    trim: true,
  }) as Row[];
  console.log(`CSV rows: ${records.length}`);

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);

  await db.execute(
    sql`INSERT INTO statuses (name, description) SELECT 'stored', 'Хранится' WHERE NOT EXISTS (SELECT 1 FROM statuses WHERE name = 'stored' AND deleted_at IS NULL)`,
  );
  const [storedStatus] = await db
    .select({ id: Status.id })
    .from(Status)
    .where(sql`${Status.name} = 'stored' AND ${Status.deleted_at} IS NULL`)
    .limit(1);
  if (!storedStatus) throw new Error("stored status not found after insert");

  const projectNames = new Set<string>();
  const bmNames = new Set<string>();
  const locationNames = new Set<string>();
  const storageNames = new Set<string>();
  const standDefs = new Map<
    string,
    {
      barcode: string;
      location_name: string | null;
      storage_name: string | null;
      stand_status_raw: string | null;
    }
  >();

  for (const r of records) {
    const proj = norm(r.Проект);
    const bm = norm(r["Тип образца"]);
    const loc = norm(r.Локация);
    const storage = norm(r["Биобанк (хранилище)"]);
    const stand = norm(r["№ штатива"]);
    if (proj) projectNames.add(proj);
    if (bm) bmNames.add(bm);
    if (loc) locationNames.add(loc);
    if (storage) storageNames.add(storage);
    if (stand && !standDefs.has(stand)) {
      standDefs.set(stand, {
        barcode: stand,
        location_name: loc,
        storage_name: storage,
        stand_status_raw: norm(r["Статус штатива"]),
      });
    }
  }

  console.log(
    `DISTINCT: projects=${projectNames.size}, biomaterial_types=${bmNames.size}, locations=${locationNames.size}, biobank_storages=${storageNames.size}, stands=${standDefs.size}`,
  );

  const projectMap = await upsertNamed(
    db,
    "projects",
    Array.from(projectNames).map((campaign) => ({ campaign })),
    "campaign",
    sql`is_archived = false`,
  );
  const bmMap = await upsertNamed(
    db,
    "biomaterial_types",
    Array.from(bmNames).map((name) => ({ name })),
    "name",
    sql`deleted_at IS NULL`,
  );
  const locationMap = await upsertNamed(
    db,
    "locations",
    Array.from(locationNames).map((name) => ({ name })),
    "name",
    sql`deleted_at IS NULL`,
  );
  const storageMap = await upsertNamed(
    db,
    "biobank_storages",
    Array.from(storageNames).map((name) => ({ name })),
    "name",
    sql`deleted_at IS NULL`,
  );

  const standMap = new Map<string, string>();
  const standsToInsert = Array.from(standDefs.values()).map((s) => {
    const size = inferStandSize(s.barcode);
    return {
      barcode: s.barcode,
      rows: size.rows,
      columns: size.columns,
      capacity: inferStandCapacity(s.barcode),
      current_count: 0,
      stand_status: mapStandStatus(s.stand_status_raw),
      location_id: s.location_name ? locationMap.get(s.location_name) : null,
      biobank_storage_id: s.storage_name
        ? storageMap.get(s.storage_name)
        : null,
    };
  });
  if (standsToInsert.length > 0) {
    const existingStands = await db
      .select({
        id: Stand.id,
        barcode: Stand.barcode,
        rows: Stand.rows,
        columns: Stand.columns,
        capacity: Stand.capacity,
      })
      .from(Stand)
      .where(sql`${Stand.deleted_at} IS NULL`);
    for (const s of existingStands) standMap.set(s.barcode, s.id);

    let backfilled = 0;
    for (const s of existingStands) {
      const needs = s.rows === null || s.columns === null;
      if (!needs) continue;
      const size = inferStandSize(s.barcode);
      const capacity = inferStandCapacity(s.barcode);
      await db
        .update(Stand)
        .set({ rows: size.rows, columns: size.columns, capacity })
        .where(eq(Stand.id, s.id));
      backfilled++;
    }
    if (backfilled > 0) {
      console.log(`Backfilled stand sizes for ${backfilled} existing stands`);
    }

    const newStands = standsToInsert.filter((s) => !standMap.has(s.barcode));
    for (let i = 0; i < newStands.length; i += CHUNK) {
      const chunk = newStands.slice(i, i + CHUNK);
      const inserted = await db
        .insert(Stand)
        .values(chunk)
        .returning({ id: Stand.id, barcode: Stand.barcode });
      for (const s of inserted) standMap.set(s.barcode, s.id);
    }
  }

  console.log(
    `Reference data ready: projects=${projectMap.size}, bm=${bmMap.size}, loc=${locationMap.size}, storage=${storageMap.size}, stands=${standMap.size}`,
  );

  let inserted = 0;
  let skipped = 0;
  let batch: SampleInsert[] = [];

  for (const r of records) {
    const proj = norm(r.Проект);
    const bm = norm(r["Тип образца"]);
    const aliquot = norm(r["№ аликвоты"]);
    if (!proj || !bm || !aliquot) {
      skipped++;
      continue;
    }
    const project_id = projectMap.get(proj);
    const biomaterial_type_id = bmMap.get(bm);
    if (!project_id || !biomaterial_type_id) {
      skipped++;
      continue;
    }
    const loc = norm(r.Локация);
    const storage = norm(r["Биобанк (хранилище)"]);
    const stand = norm(r["№ штатива"]);
    const tempStr = norm(r["Температурный режим"]);
    const temperature =
      tempStr !== null && !Number.isNaN(Number(tempStr))
        ? Number(tempStr)
        : null;

    batch.push({
      project_id,
      biomaterial_type_id,
      status_id: storedStatus.id,
      location_id: loc ? (locationMap.get(loc) ?? null) : null,
      stand_id: stand ? (standMap.get(stand) ?? null) : null,
      biobank_storage_id: storage ? (storageMap.get(storage) ?? null) : null,
      aliquot_number: aliquot,
      patient_number: norm(r["Номер пациента"]),
      visit_number: norm(r["Номер визита"]),
      lvl: norm(r["lv-код криопробирки"]),
      rack_position: norm(r["Позиция в штативе"]),
      cell: norm(r.Ячейка),
      shelf: norm(r.Полка),
      rack: norm(r.Рэк),
      temperature,
      stand_status: norm(r["Статус штатива"]),
      purpose: norm(r.Назначение),
    });

    if (batch.length >= CHUNK) {
      const count = await insertBatch(db, batch);
      inserted += count;
      batch = [];
    }
  }
  if (batch.length > 0) {
    inserted += await insertBatch(db, batch);
  }

  console.log(
    `Samples inserted: ${inserted}, skipped (incomplete): ${skipped}`,
  );

  const overflows = (await db.execute(
    sql`SELECT s.id, s.barcode, s.capacity,
               (SELECT COUNT(*)::int FROM samples WHERE samples.stand_id = s.id) AS actual
          FROM stands s
         WHERE s.deleted_at IS NULL
           AND (SELECT COUNT(*) FROM samples WHERE samples.stand_id = s.id) > s.capacity`,
  )) as unknown as {
    rows: Array<{
      id: string;
      barcode: string;
      capacity: number;
      actual: number;
    }>;
  };
  for (const o of overflows.rows) {
    console.warn(
      `Stand ${o.barcode}: ${o.actual} samples but capacity ${o.capacity} — capping`,
    );
  }
  await db.execute(
    sql`UPDATE stands
           SET current_count = LEAST(
                 (SELECT COUNT(*)::int FROM samples WHERE samples.stand_id = stands.id),
                 stands.capacity
               ),
               updated_at = now()
         WHERE deleted_at IS NULL`,
  );
  console.log(`Stands recounted (overflows capped: ${overflows.rows.length})`);
  console.log("Done.");
  await pool.end();
}

async function insertBatch(
  db: NodePgDatabase,
  batch: SampleInsert[],
): Promise<number> {
  const rows = await db
    .insert(Sample)
    .values(batch)
    .onConflictDoNothing({
      target: [Sample.project_id, Sample.aliquot_number],
      where: sql`is_reserved = false`,
    })
    .returning({ id: Sample.id });
  return rows.length;
}

async function upsertNamed(
  db: NodePgDatabase,
  tableName: string,
  values: Array<Record<string, unknown>>,
  keyColumn: string,
  partialWhere: ReturnType<typeof sql>,
): Promise<Map<string, string>> {
  const map = new Map<string, string>();

  const existing = (await db.execute(
    sql`SELECT id, ${sql.raw(`"${keyColumn}"`)} AS key FROM ${sql.raw(`"${tableName}"`)} WHERE ${partialWhere}`,
  )) as unknown as { rows: Array<{ id: string; key: string }> };
  for (const r of existing.rows) map.set(r.key, r.id);

  const toInsert = values.filter((v) => !map.has(String(v[keyColumn])));
  if (toInsert.length === 0) return map;

  for (let i = 0; i < toInsert.length; i += CHUNK) {
    const chunk = toInsert.slice(i, i + CHUNK);
    const cols = Object.keys(chunk[0]);
    const colsSql = sql.raw(cols.map((c) => `"${c}"`).join(", "));
    const valuesSql = sql.join(
      chunk.map(
        (row) =>
          sql`(${sql.join(
            cols.map((c) => sql`${row[c]}`),
            sql`, `,
          )})`,
      ),
      sql`, `,
    );
    const inserted = (await db.execute(
      sql`INSERT INTO ${sql.raw(`"${tableName}"`)} (${colsSql}) VALUES ${valuesSql} RETURNING id, ${sql.raw(`"${keyColumn}"`)} AS key`,
    )) as unknown as { rows: Array<{ id: string; key: string }> };
    for (const r of inserted.rows) map.set(r.key, r.id);
  }
  return map;
}

main().catch((e) => {
  console.error("Import failed:", e);
  process.exit(1);
});
