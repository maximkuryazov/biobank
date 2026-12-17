import { afterAll, beforeAll, describe, expect, it } from "vitest";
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

async function createStand(capacity: number): Promise<string> {
  const res = await h.app.inject({
    method: "POST",
    url: "/stands",
    headers: h.headers,
    payload: {
      barcode: `SCD-${tag()}`,
      capacity,
      stand_type_id: standTypeId,
      location_id: seed.location_id,
    },
  });
  expect(res.statusCode).toBe(201);
  return res.json().id;
}

async function addSample(
  standId: string,
  extra: Record<string, unknown> = {},
): Promise<string> {
  const res = await h.app.inject({
    method: "POST",
    url: "/samples",
    headers: h.headers,
    payload: {
      project_id: seed.project_id,
      biomaterial_type_id: seed.biomaterial_type_id,
      status_id: seed.status_id,
      stand_id: standId,
      aliquot_number: `AL-${tag()}`,
      ...extra,
    },
  });
  expect(res.statusCode).toBe(201);
  return res.json().id;
}

async function readStand(
  standId: string,
): Promise<{ current_count: number; capacity: number }> {
  const res = await h.app.inject({
    method: "GET",
    url: `/stands/${standId}`,
    headers: h.headers,
  });
  expect(res.statusCode).toBe(200);
  return res.json();
}

async function readOccupied(standId: string): Promise<number> {
  const res = await h.app.inject({
    method: "GET",
    url: "/stands",
    headers: h.headers,
  });
  expect(res.statusCode).toBe(200);
  const row = (res.json() as Array<{ id: string; occupied: number }>).find(
    (s) => s.id === standId,
  );
  expect(row).toBeDefined();
  return (row as { occupied: number }).occupied;
}

describe("stands.current_count stays in sync with live samples", () => {
  it("soft delete of a sample decrements current_count", async () => {
    const standId = await createStand(5);
    const sampleId = await addSample(standId);
    expect((await readStand(standId)).current_count).toBe(1);

    const del = await h.app.inject({
      method: "DELETE",
      url: `/samples/${sampleId}`,
      headers: h.headers,
    });
    expect(del.statusCode).toBe(204);

    expect(await readOccupied(standId)).toBe(0);
    expect((await readStand(standId)).current_count).toBe(0);
  });

  it("restore of a sample increments current_count back", async () => {
    const standId = await createStand(5);
    const first = await addSample(standId);
    const second = await addSample(standId);
    expect((await readStand(standId)).current_count).toBe(2);

    for (const id of [first, second]) {
      const del = await h.app.inject({
        method: "DELETE",
        url: `/samples/${id}`,
        headers: h.headers,
      });
      expect(del.statusCode).toBe(204);
    }
    expect((await readStand(standId)).current_count).toBe(0);

    const restore = await h.app.inject({
      method: "POST",
      url: `/samples/${first}/restore`,
      headers: h.headers,
    });
    expect(restore.statusCode).toBe(200);

    expect(await readOccupied(standId)).toBe(1);
    expect((await readStand(standId)).current_count).toBe(1);
  });

  it("clearing reserved cells decrements current_count", async () => {
    const standId = await createStand(5);
    await addSample(standId, {
      rack_position: "A1",
      is_reserved: true,
      lvl: `LV-RES-${tag()}`,
    });
    await addSample(standId, {
      rack_position: "A2",
      is_reserved: true,
      lvl: `LV-RES-${tag()}`,
    });
    expect((await readStand(standId)).current_count).toBe(2);

    const cleared = await h.app.inject({
      method: "DELETE",
      url: `/stands/${standId}/reserved`,
      headers: h.headers,
    });
    expect(cleared.statusCode).toBe(200);
    expect(cleared.json().deleted).toBe(2);

    expect(await readOccupied(standId)).toBe(0);
    expect((await readStand(standId)).current_count).toBe(0);
  });

  it("unsealing a stand emptied by soft delete does not falsely mark it full and it still accepts samples", async () => {
    const standId = await createStand(1);
    const sampleId = await addSample(standId, { rack_position: "A1" });
    expect((await readStand(standId)).current_count).toBe(1);

    const del = await h.app.inject({
      method: "DELETE",
      url: `/samples/${sampleId}`,
      headers: h.headers,
    });
    expect(del.statusCode).toBe(204);
    expect(await readOccupied(standId)).toBe(0);

    const seal = await h.app.inject({
      method: "POST",
      url: `/stands/${standId}/seal`,
      headers: h.headers,
    });
    expect(seal.statusCode).toBe(200);

    const unseal = await h.app.inject({
      method: "POST",
      url: `/stands/${standId}/unseal`,
      headers: h.headers,
    });
    expect(unseal.statusCode).toBe(200);
    expect(unseal.json().stand_status).toBe("filling");

    const added = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        stand_id: standId,
        rack_position: "A1",
        aliquot_number: `AL-AFTER-${tag()}`,
      },
    });
    expect(added.statusCode).toBe(201);
  });
});
