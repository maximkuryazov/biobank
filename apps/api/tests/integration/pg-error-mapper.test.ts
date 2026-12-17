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

describe("pgErrorMapper", () => {
  it("POST /samples with bogus project_id returns 422 with field", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: "00000000-0000-0000-0000-000000000000",
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        aliquot_number: `AL-${Date.now()}`,
      },
    });
    expect(res.statusCode).toBe(422);
    const body = res.json();
    expect(body.details?.[0]?.field ?? body.field).toBe("project_id");
  });

  it("Duplicate LVL code returns 409", async () => {
    const lvl = `LVL-DUP-${Date.now()}`;
    const first = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        aliquot_number: `AL-LVL-A-${Date.now()}`,
        lvl,
      },
    });
    expect(first.statusCode).toBe(201);
    const dup = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        aliquot_number: `AL-LVL-B-${Date.now()}`,
        lvl,
      },
    });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().field).toBe("lvl");
  });

  it("Transfer with same from/to returns 422", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/transfers",
      headers: h.headers,
      payload: {
        status_id: seed.status_id,
        from_location_id: seed.location_id,
        to_location_id: seed.location_id,
        institution_name: "Тестовое учреждение",
        protocol_number: "P-001",
      },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().field).toBe("to_location_id");
  });
});
