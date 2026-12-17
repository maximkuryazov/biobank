import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Sample } from "../../src/db/schemas/Sample";
import {
  createTestServerApp,
  type TestAppHandle,
} from "../factories/createTestServerApp";
import { seedDictionaries, type SeededIds } from "../factories/seedDictionaries";

let h: TestAppHandle;
let seed: SeededIds;
let standTypeId: string;

const tag = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

beforeAll(async () => {
  h = await createTestServerApp("admin");
  seed = await seedDictionaries();

  const type = await h.app.inject({
    method: "POST",
    url: "/stand-types",
    headers: h.headers,
    payload: { name: `TYPE-${tag()}`, rows: 9, columns: 9 },
  });
  expect(type.statusCode).toBe(201);
  standTypeId = type.json().id;
});

afterAll(async () => {
  await h.close();
});

async function createStand(
  extra: Record<string, unknown> = {},
): Promise<string> {
  const res = await h.app.inject({
    method: "POST",
    url: "/stands",
    headers: h.headers,
    payload: {
      barcode: `BQF-${tag()}`,
      capacity: 81,
      stand_type_id: standTypeId,
      ...extra,
    },
  });
  expect(res.statusCode).toBe(201);
  return res.json().id;
}

async function standIds(query: string): Promise<string[]> {
  const res = await h.app.inject({
    method: "GET",
    url: `/stands${query}`,
    headers: h.headers,
  });
  expect(res.statusCode).toBe(200);
  return (res.json() as Array<{ id: string }>).map((s) => s.id);
}

describe("GET /stands ?include_deleted", () => {
  let aliveId: string;
  let deletedId: string;

  beforeAll(async () => {
    aliveId = await createStand({ location_id: seed.location_id });
    deletedId = await createStand({ location_id: seed.location_id });
    const del = await h.app.inject({
      method: "DELETE",
      url: `/stands/${deletedId}`,
      headers: h.headers,
    });
    expect(del.statusCode).toBe(204);
  });

  it("no parameter hides the deleted stand", async () => {
    const ids = await standIds("");
    expect(ids).toContain(aliveId);
    expect(ids).not.toContain(deletedId);
  });

  it("=true shows the deleted stand", async () => {
    const ids = await standIds("?include_deleted=true");
    expect(ids).toContain(aliveId);
    expect(ids).toContain(deletedId);
  });

  it("=false hides the deleted stand", async () => {
    const ids = await standIds("?include_deleted=false");
    expect(ids).toContain(aliveId);
    expect(ids).not.toContain(deletedId);
  });

  it("garbage value hides the deleted stand", async () => {
    const ids = await standIds("?include_deleted=abc");
    expect(ids).toContain(aliveId);
    expect(ids).not.toContain(deletedId);
  });
});

describe("GET /stands ?unassigned", () => {
  let assignedId: string;
  let unassignedId: string;

  beforeAll(async () => {
    assignedId = await createStand({ location_id: seed.location_id });
    unassignedId = await createStand();
  });

  it("no parameter returns both assigned and unassigned", async () => {
    const ids = await standIds("");
    expect(ids).toContain(assignedId);
    expect(ids).toContain(unassignedId);
  });

  it("=true keeps only the unassigned stand", async () => {
    const ids = await standIds("?unassigned=true");
    expect(ids).toContain(unassignedId);
    expect(ids).not.toContain(assignedId);
  });

  it("=false returns both assigned and unassigned", async () => {
    const ids = await standIds("?unassigned=false");
    expect(ids).toContain(assignedId);
    expect(ids).toContain(unassignedId);
  });

  it("garbage value returns both assigned and unassigned", async () => {
    const ids = await standIds("?unassigned=abc");
    expect(ids).toContain(assignedId);
    expect(ids).toContain(unassignedId);
  });

  it("=false does not swallow the location_id filter", async () => {
    const ids = await standIds(
      `?unassigned=false&location_id=${seed.location_id}`,
    );
    expect(ids).toContain(assignedId);
    expect(ids).not.toContain(unassignedId);
  });
});

describe("GET /stands/:id/content ?include_reserved", () => {
  let standId: string;
  let plainSampleId: string;
  let reservedSampleId: string;

  beforeAll(async () => {
    standId = await createStand({ location_id: seed.location_id });

    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const db = drizzle(pool);
    try {
      const [plain] = await db
        .insert(Sample)
        .values({
          project_id: seed.project_id,
          status_id: seed.status_id,
          biomaterial_type_id: seed.biomaterial_type_id,
          stand_id: standId,
          rack_position: "A1",
          lvl: `LVL-PLAIN-${tag()}`,
          is_reserved: false,
        })
        .returning();
      plainSampleId = plain.id;

      const [reserved] = await db
        .insert(Sample)
        .values({
          project_id: seed.project_id,
          status_id: seed.status_id,
          biomaterial_type_id: seed.biomaterial_type_id,
          stand_id: standId,
          rack_position: "A2",
          lvl: `LVL-RES-${tag()}`,
          is_reserved: true,
        })
        .returning();
      reservedSampleId = reserved.id;
    } finally {
      await pool.end();
    }
  });

  async function contentIds(query: string): Promise<string[]> {
    const res = await h.app.inject({
      method: "GET",
      url: `/stands/${standId}/content${query}`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(200);
    return (res.json().samples as Array<{ id: string }>).map((s) => s.id);
  }

  it("no parameter hides the reserved sample", async () => {
    const ids = await contentIds("");
    expect(ids).toContain(plainSampleId);
    expect(ids).not.toContain(reservedSampleId);
  });

  it("=true shows the reserved sample", async () => {
    const ids = await contentIds("?include_reserved=true");
    expect(ids).toContain(plainSampleId);
    expect(ids).toContain(reservedSampleId);
  });

  it("=false hides the reserved sample", async () => {
    const ids = await contentIds("?include_reserved=false");
    expect(ids).toContain(plainSampleId);
    expect(ids).not.toContain(reservedSampleId);
  });

  it("garbage value hides the reserved sample", async () => {
    const ids = await contentIds("?include_reserved=abc");
    expect(ids).toContain(plainSampleId);
    expect(ids).not.toContain(reservedSampleId);
  });
});

describe("GET /samples boolean flags", () => {
  let aliveId: string;
  let deletedId: string;
  let reservedId: string;
  let projectId: string;

  beforeAll(async () => {
    const own = await seedDictionaries();
    projectId = own.project_id;

    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const db = drizzle(pool);
    try {
      const [alive] = await db
        .insert(Sample)
        .values({
          project_id: projectId,
          status_id: own.status_id,
          biomaterial_type_id: own.biomaterial_type_id,
          lvl: `LVL-ALIVE-${tag()}`,
          is_reserved: false,
        })
        .returning();
      aliveId = alive.id;

      const [deleted] = await db
        .insert(Sample)
        .values({
          project_id: projectId,
          status_id: own.status_id,
          biomaterial_type_id: own.biomaterial_type_id,
          lvl: `LVL-DEL-${tag()}`,
          is_reserved: false,
          deleted_at: new Date(),
        })
        .returning();
      deletedId = deleted.id;

      const [reserved] = await db
        .insert(Sample)
        .values({
          project_id: projectId,
          status_id: own.status_id,
          biomaterial_type_id: own.biomaterial_type_id,
          lvl: `LVL-RES2-${tag()}`,
          is_reserved: true,
        })
        .returning();
      reservedId = reserved.id;
    } finally {
      await pool.end();
    }
  });

  async function sampleIds(query: string): Promise<string[]> {
    const res = await h.app.inject({
      method: "GET",
      url: `/samples?project_id=${projectId}&limit=1000${query}`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(200);
    return (res.json().data as Array<{ id: string }>).map((s) => s.id);
  }

  it("no parameter hides deleted and reserved", async () => {
    const ids = await sampleIds("");
    expect(ids).toContain(aliveId);
    expect(ids).not.toContain(deletedId);
    expect(ids).not.toContain(reservedId);
  });

  it("include_deleted=true shows the deleted sample", async () => {
    const ids = await sampleIds("&include_deleted=true");
    expect(ids).toContain(aliveId);
    expect(ids).toContain(deletedId);
  });

  it("include_deleted=false hides the deleted sample", async () => {
    const ids = await sampleIds("&include_deleted=false");
    expect(ids).toContain(aliveId);
    expect(ids).not.toContain(deletedId);
  });

  it("include_deleted garbage hides the deleted sample", async () => {
    const ids = await sampleIds("&include_deleted=abc");
    expect(ids).toContain(aliveId);
    expect(ids).not.toContain(deletedId);
  });

  it("include_reserved=true shows the reserved sample", async () => {
    const ids = await sampleIds("&include_reserved=true");
    expect(ids).toContain(aliveId);
    expect(ids).toContain(reservedId);
  });

  it("include_reserved=false hides the reserved sample", async () => {
    const ids = await sampleIds("&include_reserved=false");
    expect(ids).toContain(aliveId);
    expect(ids).not.toContain(reservedId);
  });

  it("include_reserved garbage hides the reserved sample", async () => {
    const ids = await sampleIds("&include_reserved=abc");
    expect(ids).toContain(aliveId);
    expect(ids).not.toContain(reservedId);
  });
});
