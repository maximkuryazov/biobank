import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { BiobankStorage } from "./schemas/BiobankStorage.js";
import { BiomaterialType } from "./schemas/BiomaterialType.js";
import { Location } from "./schemas/Location.js";
import { Project } from "./schemas/Project.js";
import { Sample } from "./schemas/Sample.js";
import { Stand } from "./schemas/Stand.js";
import { Status } from "./schemas/Status.js";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const db = drizzle(pool);

async function seed() {
  console.log("Seeding database...");

  const projects = await db
    .insert(Project)
    .values([
      {
        campaign: "DIABETES-2024",
        description: "Исследование диабета 1 типа",
        author: "Иванов А.А.",
      },
      {
        campaign: "CARDIO-2024",
        description: "Кардиологическое исследование",
        author: "Петрова М.В.",
      },
      {
        campaign: "ONCO-2025",
        description: "Онкомаркеры ранней диагностики",
        author: "Сидоров К.П.",
      },
    ])
    .onConflictDoNothing()
    .returning();
  console.log(`Projects: ${projects.length}`);

  const locations = await db
    .insert(Location)
    .values([
      { name: "Лаборатория А", description: "Основная лаборатория, корпус 1" },
      {
        name: "Лаборатория Б",
        description: "Вспомогательная лаборатория, корпус 2",
      },
      {
        name: "Криохранилище",
        description: "Низкотемпературное хранение -80°C",
      },
      { name: "Архив", description: "Долгосрочное хранение образцов" },
    ])
    .onConflictDoNothing()
    .returning();
  console.log(`Locations: ${locations.length}`);

  const statuses = await db
    .insert(Status)
    .values([
      { name: "stored", description: "Хранится" },
      { name: "in_use", description: "Используется" },
      { name: "transferred", description: "Передан", is_terminal: true },
      { name: "disposed", description: "Утилизирован", is_terminal: true },
      { name: "pending", description: "Ожидает обработки" },
      { name: "depleted", description: "Израсходован" },
      { name: "draft", description: "Черновик бланка (Этап 1)" },
      { name: "pending_lab", description: "Ожидает биобанк (Этап 2)" },
      { name: "pending_monitor", description: "На проверке монитора (Этап 3)" },
      { name: "final_closed", description: "Акт финализирован и закрыт", is_terminal: true },
    ])
    .onConflictDoNothing()
    .returning();
  console.log(`Statuses: ${statuses.length}`);

  const biomaterials = await db
    .insert(BiomaterialType)
    .values([
      { name: "Кровь цельная", description: "EDTA" },
      { name: "Сыворотка", description: "После центрифугирования" },
      { name: "Плазма", description: "Цитрат натрия" },
      { name: "Моча", description: "Суточная порция" },
      { name: "ДНК", description: "Выделенная ДНК" },
      { name: "РНК", description: "Выделенная РНК" },
    ])
    .onConflictDoNothing()
    .returning();
  console.log(`Biomaterial types: ${biomaterials.length}`);

  const allLocations = await db.select().from(Location);
  const allStorages = await db
    .insert(BiobankStorage)
    .values([
      {
        name: "Морозильник -80 №1",
        description: "Основной морозильник",
        location_id: allLocations[2]?.id,
      },
      {
        name: "Шкаф №1",
        description: "Стандартное хранение",
        location_id: allLocations[0]?.id,
      },
    ])
    .onConflictDoNothing()
    .returning();
  console.log(`Biobank storages: ${allStorages.length}`);

  const activeStorageId = allStorages[0]?.id || null;
  const passiveStorageId = allStorages[1]?.id || null;

  const stands = await db
    .insert(Stand)
    .values([
      {
        barcode: "STD-001",
        capacity: 81,
        current_count: 8,
        rows: 9,
        columns: 9,
        location_id: allLocations[0]?.id,
        biobank_storage_id: passiveStorageId,
      },
      {
        barcode: "STD-002",
        capacity: 48,
        current_count: 36,
        location_id: allLocations[0]?.id,
      },
      {
        barcode: "STD-003",
        capacity: 96,
        current_count: 48,
        location_id: allLocations[2]?.id,
        biobank_storage_id: activeStorageId,
      },
      {
        barcode: "STD-004",
        capacity: 48,
        current_count: 0,
        location_id: allLocations[1]?.id,
      },
    ])
    .onConflictDoNothing()
    .returning();
  console.log(`Stands: ${stands.length}`);

  const allProjects = await db.select().from(Project);
  const allBiomaterials = await db.select().from(BiomaterialType);
  const allStatuses = await db.select().from(Status);

  const projectMap = new Map(allProjects.map((p) => [p.campaign, p.id]));
  const bmMap = new Map(allBiomaterials.map((b) => [b.name, b.id]));
  const statusMap = new Map(allStatuses.map((s) => [s.name, s.id]));

  const targetProjectId = projectMap.get("DIABETES-2024") || allProjects[0]?.id;
  const targetCardioId = projectMap.get("CARDIO-2024") || allProjects[0]?.id;
  const bloodBmId = bmMap.get("Кровь цельная") || allBiomaterials[0]?.id;
  const dnaBmId = bmMap.get("ДНК") || allBiomaterials[0]?.id;
  const storedStatusId = statusMap.get("stored") || allStatuses[0]?.id;

  if (targetProjectId && bloodBmId && storedStatusId && stands[0]) {
    const samples = await db
      .insert(Sample)
      .values([
        {
          project_id: targetProjectId,
          biomaterial_type_id: bloodBmId,
          status_id: storedStatusId,
          location_id: allLocations[0]?.id,
          stand_id: stands[0].id,
          aliquot_number: "DM24-001-A1",
          rack_position: "A1",
          temperature: -20,
        },
        {
          project_id: targetCardioId || targetProjectId,
          biomaterial_type_id: dnaBmId || bloodBmId,
          status_id: storedStatusId,
          location_id: allLocations[2]?.id,
          stand_id: stands[2]?.id || stands[0].id,
          aliquot_number: "CR24-001-B2",
          rack_position: "B2",
          temperature: -80,
        },
      ])
      .onConflictDoNothing()
      .returning();
    console.log(`Samples: ${samples.length}`);
  }

  console.log("Seeding complete!");
  await pool.end();
}

seed().catch((e) => {
  console.error("Seeding failed:", e);
  process.exit(1);
});