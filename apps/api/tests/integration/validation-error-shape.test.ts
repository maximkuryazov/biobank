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

const MISSING_ID = "00000000-0000-0000-0000-000000000000";

const hasCyrillic = (s: unknown): boolean =>
  typeof s === "string" && /[а-яА-ЯёЁ]/.test(s);

beforeAll(async () => {
  h = await createTestServerApp("admin");
  seed = await seedDictionaries();
});
afterAll(async () => {
  await h.close();
});

describe("422 validation error shape", () => {
  it("DB CHECK violation returns 422, not 500 from serialization", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        aliquot_number: `AL-CHK-${Date.now()}`,
        volume_initial: 1,
        volume_remaining: 5,
      },
    });
    expect(res.statusCode).toBe(422);
    const body = res.json();
    expect(body.error).toBeTruthy();
    expect(hasCyrillic(body.error)).toBe(true);
    expect(body.field).toBe("volume_remaining");
  });

  it("CHECK violation carries no details id and still serializes", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        aliquot_number: `AL-CHK2-${Date.now()}`,
        volume_initial: 2,
        volume_remaining: 10,
      },
    });
    expect(res.statusCode).toBe(422);
    const body = res.json();
    for (const d of body.details ?? []) {
      expect(d.id).toBeUndefined();
      expect(hasCyrillic(d.message)).toBe(true);
    }
    expect(hasCyrillic(body.error)).toBe(true);
  });

  it("pre-check FK failure returns list of errors in the same shape", async () => {
    const res = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: MISSING_ID,
        biomaterial_type_id: MISSING_ID,
        status_id: seed.status_id,
        aliquot_number: `AL-FK-${Date.now()}`,
      },
    });
    expect(res.statusCode).toBe(422);
    const body = res.json();
    expect(hasCyrillic(body.error)).toBe(true);
    expect(Array.isArray(body.details)).toBe(true);
    expect(body.details.length).toBe(2);
    const fields = body.details.map((d: { field: string }) => d.field).sort();
    expect(fields).toEqual(["biomaterial_type_id", "project_id"]);
    for (const d of body.details) {
      expect(d.id).toBe(MISSING_ID);
      expect(d.reason).toBe("not_found");
      expect(hasCyrillic(d.message)).toBe(true);
    }
  });

  it("transfer CHECK violation returns 422 with human text", async () => {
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
    const body = res.json();
    expect(body.field).toBe("to_location_id");
    expect(hasCyrillic(body.error)).toBe(true);
    expect(body.error).toBe(body.message);
  });

  it("bulk create: DB CHECK violation returns 422, not 500 from serialization", async () => {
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
            aliquot_number: `AL-BULK-OK-${Date.now()}`,
          },
          {
            project_id: seed.project_id,
            biomaterial_type_id: seed.biomaterial_type_id,
            status_id: seed.status_id,
            aliquot_number: `AL-BULK-BAD-${Date.now()}`,
            volume_initial: 1,
            volume_remaining: 5,
          },
        ],
      },
    });
    expect(res.statusCode).toBe(422);
    const body = res.json();
    expect(hasCyrillic(body.error)).toBe(true);
    expect(body.error).toBe(body.message);
    expect(body.field).toBe("volume_remaining");
  });

  it("bulk update: row number reaches client and points at the right sample", async () => {
    const created = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        aliquot_number: `AL-BU-${Date.now()}`,
      },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().id;

    const res = await h.app.inject({
      method: "PATCH",
      url: "/samples/bulk",
      headers: h.headers,
      payload: {
        samples: [
          { id, data: { status_id: seed.status_id } },
          { id, data: { status_id: seed.status_id } },
          { id, data: { biomaterial_type_id: MISSING_ID } },
        ],
      },
    });
    expect(res.statusCode).toBe(422);
    const body = res.json();
    expect(hasCyrillic(body.error)).toBe(true);
    expect(body.details).toHaveLength(1);
    const [detail] = body.details;
    expect(detail.row_index).toBe(2);
    expect(detail.field).toBe("biomaterial_type_id");
    expect(detail.id).toBe(MISSING_ID);
    expect(detail.message).toContain("Строка 3");
    expect(detail.message).toContain("Тип образца");
    expect(body.error).toContain("Строка 3");
  });

  it("409 conflict keeps its status and field", async () => {
    const lvl = `LVL-SHAPE-${Date.now()}`;
    const base = {
      project_id: seed.project_id,
      biomaterial_type_id: seed.biomaterial_type_id,
      status_id: seed.status_id,
      lvl,
    };
    const first = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: { ...base, aliquot_number: `AL-C1-${Date.now()}` },
    });
    expect(first.statusCode).toBe(201);
    const dup = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: { ...base, aliquot_number: `AL-C2-${Date.now()}` },
    });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().field).toBe("lvl");
  });
});
