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

describe("Security", () => {
  it("initiated_by in body is ignored, JWT username wins", async () => {
    const sample = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        aliquot_number: `AL-SEC-${Date.now()}`,
      },
    });
    const sample_id = sample.json().id;
    const res = await h.app.inject({
      method: "POST",
      url: "/transfers",
      headers: h.headers,
      payload: {
        sample_id,
        from_location_id: seed.location_id,
        to_location_id: seed.location_id_2,
        // attempt to spoof:
        initiated_by: "attacker",
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().initiated_by).toBe("test_admin");
  });

  it("Missing Authorization header returns 401", async () => {
    const res = await h.app.inject({ method: "GET", url: "/locations" });
    expect(res.statusCode).toBe(401);
  });
});
