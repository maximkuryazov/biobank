import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Sample } from "../../src/db/schemas/Sample";
import { StandType } from "../../src/db/schemas/StandType";
import {
  createTestServerApp,
  type TestAppHandle,
} from "../factories/createTestServerApp";
import {
  type SeededIds,
  seedDictionaries,
} from "../factories/seedDictionaries";

let h: TestAppHandle;
let seed: SeededIds;
let standTypeId: string;

beforeAll(async () => {
  h = await createTestServerApp("admin");
  seed = await seedDictionaries();

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);
  try {
    const [standType] = await db
      .insert(StandType)
      .values({ name: `ST-TYPE-${Date.now()}-${Math.random()}`, rows: 9, columns: 9 })
      .returning();
    standTypeId = standType.id;
  } finally {
    await pool.end();
  }
});

afterAll(async () => {
  await h.close();
});

async function createStand(capacity = 5) {
  const res = await h.app.inject({
    method: "POST",
    url: "/stands",
    headers: h.headers,
    payload: {
      barcode: `ST-REQ-${Date.now()}-${Math.random()}`,
      capacity,
      stand_type_id: standTypeId,
    },
  });
  expect(res.statusCode).toBe(201);
  return res.json().id as string;
}

let sampleCounter = 0;

async function createSample(standId: string, overrides: Record<string, unknown> = {}) {
  sampleCounter += 1;
  const res = await h.app.inject({
    method: "POST",
    url: "/samples",
    headers: h.headers,
    payload: {
      project_id: seed.project_id,
      biomaterial_type_id: seed.biomaterial_type_id,
      status_id: seed.status_id,
      stand_id: standId,
      aliquot_number: `AL-REQ-${Date.now()}-${sampleCounter}-${Math.random()}`,
      ...overrides,
    },
  });
  expect(res.statusCode).toBe(201);
  return res.json();
}

describe("Stand requisites — model on stands", () => {
  it("saves place on an empty stand as a full success with samples_updated: 0", async () => {
    const standId = await createStand();

    const res = await h.app.inject({
      method: "PATCH",
      url: `/stands/${standId}/requisites`,
      headers: h.headers,
      payload: {
        rack: "R1",
        shelf: "S1",
        cell: "C1",
        location_id: seed.location_id,
        biobank_storage_id: seed.biobank_storage_id,
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.samples_updated).toBe(0);
    expect(body.rack).toBe("R1");

    const getRes = await h.app.inject({
      method: "GET",
      url: `/stands/${standId}/requisites`,
      headers: h.headers,
    });
    expect(getRes.json()).toEqual({
      rack: "R1",
      shelf: "S1",
      cell: "C1",
      location_id: seed.location_id,
      biobank_storage_id: seed.biobank_storage_id,
    });
  });

  it("cascades saved place to all active samples of the stand", async () => {
    const standId = await createStand();
    const sample1 = await createSample(standId);
    const sample2 = await createSample(standId);
    expect(sample1.id).not.toBe(standId);
    expect(sample2.id).not.toBe(standId);
    expect(sample1.id).not.toBe(sample2.id);

    const res = await h.app.inject({
      method: "PATCH",
      url: `/stands/${standId}/requisites`,
      headers: h.headers,
      payload: {
        rack: "R2",
        shelf: "S2",
        cell: "C2",
        location_id: seed.location_id_2,
        biobank_storage_id: null,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().samples_updated).toBe(2);

    for (const sample of [sample1, sample2]) {
      const getRes = await h.app.inject({
        method: "GET",
        url: `/samples/${sample.id}`,
        headers: h.headers,
      });
      const updated = getRes.json();
      expect(updated.rack).toBe("R2");
      expect(updated.shelf).toBe("S2");
      expect(updated.cell).toBe("C2");
      expect(updated.location_id).toBe(seed.location_id_2);
      expect(updated.biobank_storage_id).toBeNull();
    }
  });

  it("saves place of a stand with a locked aliquot without checking locks", async () => {
    const standId = await createStand();
    const sample = await createSample(standId);

    const lockRes = await h.app.inject({
      method: "POST",
      url: "/locks",
      headers: h.headers,
      payload: { sample_id: sample.id, reason: "dispense forbidden" },
    });
    expect(lockRes.statusCode).toBe(201);

    const res = await h.app.inject({
      method: "PATCH",
      url: `/stands/${standId}/requisites`,
      headers: h.headers,
      payload: {
        rack: "R3",
        shelf: "S3",
        cell: "C3",
        location_id: null,
        biobank_storage_id: null,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().samples_updated).toBe(1);
  });

  it("stamps new samples with the stand's current place from the server, ignoring client-sent values", async () => {
    const standId = await createStand();
    await h.app.inject({
      method: "PATCH",
      url: `/stands/${standId}/requisites`,
      headers: h.headers,
      payload: {
        rack: "R4",
        shelf: "S4",
        cell: "C4",
        location_id: seed.location_id,
        biobank_storage_id: seed.biobank_storage_id,
      },
    });

    const sample = await createSample(standId, {
      rack: "CLIENT-RACK",
      shelf: "CLIENT-SHELF",
      cell: "CLIENT-CELL",
      location_id: seed.location_id_2,
    });

    expect(sample.rack).toBe("R4");
    expect(sample.shelf).toBe("S4");
    expect(sample.cell).toBe("C4");
    expect(sample.location_id).toBe(seed.location_id);
    expect(sample.biobank_storage_id).toBe(seed.biobank_storage_id);
  });

  it("keeps client-sent place fields on a sample created without a stand (single create)", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        aliquot_number: `AL-NOSTAND-${Date.now()}-${Math.random()}`,
        rack: "MANUAL-RACK",
        shelf: "MANUAL-SHELF",
        cell: "MANUAL-CELL",
        location_id: seed.location_id,
        biobank_storage_id: seed.biobank_storage_id,
      },
    });

    expect(res.statusCode).toBe(201);
    const sample = res.json();
    expect(sample.rack).toBe("MANUAL-RACK");
    expect(sample.shelf).toBe("MANUAL-SHELF");
    expect(sample.cell).toBe("MANUAL-CELL");
    expect(sample.location_id).toBe(seed.location_id);
    expect(sample.biobank_storage_id).toBe(seed.biobank_storage_id);
  });

  it("keeps client-sent place fields on samples created without a stand (bulk create)", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/samples/bulk",
      headers: h.headers,
      payload: {
        samples: [
          {
            project_id: seed.project_id,
            biomaterial_type_id: seed.biomaterial_type_id,
            status_id: seed.status_id,
            aliquot_number: `AL-NOSTAND-BULK-${Date.now()}-${Math.random()}`,
            rack: "MANUAL-RACK-2",
            shelf: "MANUAL-SHELF-2",
            cell: "MANUAL-CELL-2",
            location_id: seed.location_id_2,
            biobank_storage_id: seed.biobank_storage_id,
          },
        ],
      },
    });

    expect(res.statusCode).toBe(201);
    const [sample] = res.json().samples;
    expect(sample.rack).toBe("MANUAL-RACK-2");
    expect(sample.shelf).toBe("MANUAL-SHELF-2");
    expect(sample.cell).toBe("MANUAL-CELL-2");
    expect(sample.location_id).toBe(seed.location_id_2);
    expect(sample.biobank_storage_id).toBe(seed.biobank_storage_id);
  });

  it("returns 404, not 500, when saving requisites of a deleted stand", async () => {
    const standId = await createStand();
    const deleteRes = await h.app.inject({
      method: "DELETE",
      url: `/stands/${standId}`,
      headers: h.headers,
    });
    expect(deleteRes.statusCode).toBe(204);

    const res = await h.app.inject({
      method: "PATCH",
      url: `/stands/${standId}/requisites`,
      headers: h.headers,
      payload: {
        rack: "R5",
        shelf: "S5",
        cell: "C5",
        location_id: null,
        biobank_storage_id: null,
      },
    });
    expect(res.statusCode).toBe(404);
  });

  it("reads place from stands, unaffected by legacy divergence between samples of the same stand", async () => {
    const standId = await createStand();
    await createSample(standId);

    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const db = drizzle(pool);
    try {
      await db.insert(Sample).values({
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        stand_id: standId,
        aliquot_number: `AL-LEGACY-${Date.now()}-${Math.random()}`,
        rack: "LEGACY-RACK",
      });
    } finally {
      await pool.end();
    }

    const res = await h.app.inject({
      method: "GET",
      url: `/stands/${standId}/requisites`,
      headers: h.headers,
    });
    expect(res.json()).toEqual({
      rack: null,
      shelf: null,
      cell: null,
      location_id: null,
      biobank_storage_id: null,
    });
  });
});
