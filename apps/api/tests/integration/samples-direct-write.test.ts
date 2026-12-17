import jwt from "jsonwebtoken";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Stand } from "../../src/db/schemas/Stand";
import {
  createTestServerApp,
  type TestAppHandle,
  type TestRole,
} from "../factories/createTestServerApp";
import {
  type SeededIds,
  seedDictionaries,
} from "../factories/seedDictionaries";

let h: TestAppHandle;
let seed: SeededIds;
let pool: Pool;
let db: ReturnType<typeof drizzle>;

beforeAll(async () => {
  h = await createTestServerApp("admin");
  seed = await seedDictionaries();
  pool = new Pool({ connectionString: process.env.DATABASE_URL });
  db = drizzle(pool);
});

afterAll(async () => {
  await pool.end();
  await h.close();
});

function tokenFor(role: TestRole) {
  return (
    "Bearer " +
    jwt.sign(
      { username: `t_${role}_${Math.random()}`, role },
      process.env.JWT_SECRET as string,
    )
  );
}

function baseSample(overrides: Record<string, unknown> = {}) {
  return {
    project_id: seed.project_id,
    biomaterial_type_id: seed.biomaterial_type_id,
    status_id: seed.status_id,
    ...overrides,
  };
}

describe("POST /samples — identity v2 direct write", () => {
  it("LVL-only sample inserts successfully", async () => {
    const lvl = `LVL-DIRECT-${Date.now()}-${Math.random()}`;
    const res = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: baseSample({ lvl }),
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.lvl).toBe(lvl);
    expect(body.aliquot_number).toBeNull();
  });

  it("neither aliquot_number nor lvl → 400", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: baseSample({}),
    });
    expect(res.statusCode).toBe(400);
  });

  it("duplicate LVL is rejected", async () => {
    const lvl = `LVL-DIRECT-DUP-${Date.now()}-${Math.random()}`;
    const first = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: baseSample({ lvl }),
    });
    expect(first.statusCode).toBe(201);

    const second = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: baseSample({ lvl }),
    });
    expect(second.statusCode).toBe(409);
  });

  it("duplicate CSP (aliquot_number) in the same project is rejected", async () => {
    const aliquot = `AL-DIRECT-DUP-${Date.now()}-${Math.random()}`;
    const first = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: baseSample({ aliquot_number: aliquot }),
    });
    expect(first.statusCode).toBe(201);

    const second = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: baseSample({ aliquot_number: aliquot }),
    });
    expect(second.statusCode).toBe(409);
  });
});

describe("POST /samples/bulk — skipped[] contains lvl", () => {
  it("db-level duplicate lvl surfaces lvl in skipped entries", async () => {
    const lvl = `LVL-BULK-DUP-${Date.now()}-${Math.random()}`;
    const first = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: baseSample({ lvl }),
    });
    expect(first.statusCode).toBe(201);

    const res = await h.app.inject({
      method: "POST",
      url: "/samples/bulk",
      headers: h.headers,
      payload: { samples: [baseSample({ lvl })] },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.created).toBe(0);
    expect(body.skipped).toHaveLength(1);
    expect(body.skipped[0].lvl).toBe(lvl);
    expect(body.skipped[0].reason).toBe("lvl_already_exists");
  });

  it("in-batch duplicate lvl surfaces lvl in skipped entries", async () => {
    const lvl = `LVL-BULK-INBATCH-${Date.now()}-${Math.random()}`;
    const res = await h.app.inject({
      method: "POST",
      url: "/samples/bulk",
      headers: h.headers,
      payload: {
        samples: [baseSample({ lvl }), baseSample({ lvl })],
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.created).toBe(1);
    expect(body.skipped).toHaveLength(1);
    expect(body.skipped[0].lvl).toBe(lvl);
    expect(body.skipped[0].reason).toBe("lvl_duplicate_in_request");
  });
});

describe("requireRole closes monitor on samples write endpoints", () => {
  it("monitor cannot POST /samples", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: { authorization: tokenFor("monitor") },
      payload: baseSample({ lvl: `LVL-RBAC-${Math.random()}` }),
    });
    expect(res.statusCode).toBe(403);
  });

  it("monitor cannot POST /samples/bulk", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/samples/bulk",
      headers: { authorization: tokenFor("monitor") },
      payload: { samples: [baseSample({ lvl: `LVL-RBAC-${Math.random()}` })] },
    });
    expect(res.statusCode).toBe(403);
  });

  it("monitor cannot PATCH /samples/:id", async () => {
    const res = await h.app.inject({
      method: "PATCH",
      url: "/samples/00000000-0000-0000-0000-000000000000",
      headers: { authorization: tokenFor("monitor") },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
  });

  it("monitor cannot PATCH /samples/bulk", async () => {
    const res = await h.app.inject({
      method: "PATCH",
      url: "/samples/bulk",
      headers: { authorization: tokenFor("monitor") },
      payload: {
        samples: [{ id: "00000000-0000-0000-0000-000000000000", data: {} }],
      },
    });
    expect(res.statusCode).toBe(403);
  });

  it("monitor cannot POST /samples/:id/dispense", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/samples/00000000-0000-0000-0000-000000000000/dispense",
      headers: { authorization: tokenFor("monitor") },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
  });

  it("laborant can POST /samples", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: { authorization: tokenFor("laborant") },
      payload: baseSample({ lvl: `LVL-RBAC-LAB-${Math.random()}` }),
    });
    expect(res.statusCode).toBe(201);
  });
});

describe("POST /samples/bulk — multiple reserved cells with same aliquot_number", () => {
  it("saves all reserved (is_reserved=true, aliquot_number=000) cells in one project/stand", async () => {
    const [stand] = await db
      .insert(Stand)
      .values({
        barcode: `RESERVE-STAND-${Date.now()}-${Math.random()}`,
        location_id: seed.location_id,
        biobank_storage_id: seed.biobank_storage_id,
        capacity: 9,
        rows: 3,
        columns: 3,
      })
      .returning();

    const reservedSamples = ["A1", "A2", "A3"].map((rack_position) =>
      baseSample({
        stand_id: stand.id,
        rack_position,
        aliquot_number: "000",
        is_reserved: true,
      }),
    );

    const res = await h.app.inject({
      method: "POST",
      url: "/samples/bulk",
      headers: h.headers,
      payload: { samples: reservedSamples },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.created).toBe(3);
    expect(body.skipped).toHaveLength(0);
  });
});
