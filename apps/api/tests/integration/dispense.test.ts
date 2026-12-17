import { afterAll, beforeAll, describe, expect, it } from "vitest";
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

beforeAll(async () => {
  h = await createTestServerApp("admin");
  seed = await seedDictionaries();
});

afterAll(async () => {
  await h.close();
});

async function createSample(input: {
  volume_initial?: number;
  volume_remaining?: number;
  aliquot_suffix?: string;
}): Promise<{
  id: string;
  volume_initial: string | null;
  volume_remaining: string | null;
  usage_status: string;
}> {
  const aliquot = `AL-DISP-${Date.now()}-${Math.random()}-${input.aliquot_suffix ?? ""}`;
  const payload: Record<string, unknown> = {
    project_id: seed.project_id,
    biomaterial_type_id: seed.biomaterial_type_id,
    status_id: seed.status_id,
    aliquot_number: aliquot,
  };
  if (input.volume_initial !== undefined)
    payload.volume_initial = input.volume_initial;
  if (input.volume_remaining !== undefined)
    payload.volume_remaining = input.volume_remaining;
  const res = await h.app.inject({
    method: "POST",
    url: "/samples",
    headers: h.headers,
    payload,
  });
  expect(res.statusCode).toBe(201);
  return res.json();
}

describe("POST /samples/:id/dispense", () => {
  it("decrements volume_remaining by volume_taken", async () => {
    const sample = await createSample({
      volume_initial: 10,
      volume_remaining: 10,
      aliquot_suffix: "1",
    });

    const res = await h.app.inject({
      method: "POST",
      url: `/samples/${sample.id}/dispense`,
      headers: h.headers,
      payload: { volume_taken: 3 },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Number(body.volume_remaining)).toBe(7);
    expect(Number(body.volume_initial)).toBe(10);
    expect(body.usage_status).toBe("partial");
  });

  it("returns 409 when volume_taken > volume_remaining", async () => {
    const sample = await createSample({
      volume_initial: 5,
      volume_remaining: 5,
      aliquot_suffix: "2",
    });

    const res = await h.app.inject({
      method: "POST",
      url: `/samples/${sample.id}/dispense`,
      headers: h.headers,
      payload: { volume_taken: 10 },
    });

    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe("Conflict");

    const after = await h.app.inject({
      method: "GET",
      url: `/samples/${sample.id}`,
      headers: h.headers,
    });
    expect(Number(after.json().volume_remaining)).toBe(5);
  });

  it("dispense full remaining sets volume_remaining=0 and does not change status_id", async () => {
    const sample = await createSample({
      volume_initial: 4,
      volume_remaining: 4,
      aliquot_suffix: "3",
    });

    const before = await h.app.inject({
      method: "GET",
      url: `/samples/${sample.id}`,
      headers: h.headers,
    });
    const beforeStatus = before.json().status_id;

    const res = await h.app.inject({
      method: "POST",
      url: `/samples/${sample.id}/dispense`,
      headers: h.headers,
      payload: { volume_taken: 4 },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Number(body.volume_remaining)).toBe(0);
    expect(body.usage_status).toBe("depleted");
    expect(body.status_id).toBe(beforeStatus);
  });

  it("dispense without volume_taken does not change volume_remaining", async () => {
    const sample = await createSample({
      volume_initial: 8,
      volume_remaining: 6,
      aliquot_suffix: "4",
    });

    const res = await h.app.inject({
      method: "POST",
      url: `/samples/${sample.id}/dispense`,
      headers: h.headers,
      payload: { recipient: "Ivanov", notes: "no volume change" },
    });

    expect(res.statusCode).toBe(200);
    expect(Number(res.json().volume_remaining)).toBe(6);
  });

  it("returns 404 for nonexistent sample", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/samples/00000000-0000-0000-0000-000000000000/dispense",
      headers: h.headers,
      payload: { volume_taken: 1 },
    });
    expect(res.statusCode).toBe(404);
  });

  it("concurrent dispense: one succeeds, one 409, sum invariant holds", async () => {
    const sample = await createSample({
      volume_initial: 60,
      volume_remaining: 60,
      aliquot_suffix: "6",
    });

    const [r1, r2] = await Promise.all([
      h.app.inject({
        method: "POST",
        url: `/samples/${sample.id}/dispense`,
        headers: h.headers,
        payload: { volume_taken: 50 },
      }),
      h.app.inject({
        method: "POST",
        url: `/samples/${sample.id}/dispense`,
        headers: h.headers,
        payload: { volume_taken: 50 },
      }),
    ]);

    const codes = [r1.statusCode, r2.statusCode].sort();
    expect(codes).toEqual([200, 409]);

    const after = await h.app.inject({
      method: "GET",
      url: `/samples/${sample.id}`,
      headers: h.headers,
    });
    expect(Number(after.json().volume_remaining)).toBe(10);
  });
});
