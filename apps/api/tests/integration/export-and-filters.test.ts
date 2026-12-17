import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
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
}): Promise<{ id: string; aliquot_number: string }> {
  const aliquot = `EX-${Date.now()}-${Math.random()}-${input.aliquot_suffix ?? ""}`;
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

describe("GET /samples/export.xlsx", () => {
  it("returns xlsx with correct Content-Type and Content-Disposition", async () => {
    await createSample({
      volume_initial: 10,
      volume_remaining: 10,
      aliquot_suffix: "x1",
    });
    const res = await h.app.inject({
      method: "GET",
      url: `/samples/export.xlsx?project_id=${seed.project_id}`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(res.headers["content-disposition"]).toMatch(
      /attachment; filename="samples_.+\.xlsx"/,
    );

    const buf = res.rawPayload;
    const wb = XLSX.read(buf, { type: "buffer" });
    expect(wb.SheetNames).toContain("Samples");
    const ws = wb.Sheets.Samples;
    const rows = XLSX.utils.sheet_to_json(ws);
    expect(rows.length).toBeGreaterThanOrEqual(1);
  });

  it("filters by project_id", async () => {
    const other = await seedDictionaries();
    await createSample({
      volume_initial: 5,
      volume_remaining: 5,
      aliquot_suffix: "f1",
    });
    const res = await h.app.inject({
      method: "GET",
      url: `/samples/export.xlsx?project_id=${other.project_id}`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(200);
    const wb = XLSX.read(res.rawPayload, { type: "buffer" });
    const ws = wb.Sheets.Samples;
    const rows = XLSX.utils.sheet_to_json(ws) as Array<Record<string, unknown>>;
    expect(rows.length).toBe(0);
  });
});

describe("GET /samples advanced filters", () => {
  it("filters by usage_status=depleted", async () => {
    const local = await seedDictionaries();
    const aliquot = `DEP-${Date.now()}-${Math.random()}`;
    const create = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: local.project_id,
        biomaterial_type_id: local.biomaterial_type_id,
        status_id: local.status_id,
        aliquot_number: aliquot,
        volume_initial: 5,
        volume_remaining: 0,
      },
    });
    expect(create.statusCode).toBe(201);

    const fullAliquot = `FULL-${Date.now()}-${Math.random()}`;
    await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: local.project_id,
        biomaterial_type_id: local.biomaterial_type_id,
        status_id: local.status_id,
        aliquot_number: fullAliquot,
        volume_initial: 5,
        volume_remaining: 5,
      },
    });

    const res = await h.app.inject({
      method: "GET",
      url: `/samples?project_id=${local.project_id}&usage_status=depleted`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.total).toBe(1);
    expect(body.data[0].usage_status).toBe("depleted");
    expect(body.data[0].aliquot_number).toBe(aliquot);
  });

  it("filters by volume_min and volume_max", async () => {
    const local = await seedDictionaries();
    await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: local.project_id,
        biomaterial_type_id: local.biomaterial_type_id,
        status_id: local.status_id,
        aliquot_number: `V1-${Math.random()}`,
        volume_initial: 100,
        volume_remaining: 5,
      },
    });
    await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: local.project_id,
        biomaterial_type_id: local.biomaterial_type_id,
        status_id: local.status_id,
        aliquot_number: `V2-${Math.random()}`,
        volume_initial: 100,
        volume_remaining: 25,
      },
    });
    await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: local.project_id,
        biomaterial_type_id: local.biomaterial_type_id,
        status_id: local.status_id,
        aliquot_number: `V3-${Math.random()}`,
        volume_initial: 100,
        volume_remaining: 80,
      },
    });

    const res = await h.app.inject({
      method: "GET",
      url: `/samples?project_id=${local.project_id}&volume_min=10&volume_max=50`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.total).toBe(1);
    expect(Number(body.data[0].volume_remaining)).toBe(25);
  });

  it("sorts by aliquot_number asc", async () => {
    const local = await seedDictionaries();
    const a = `ZZ-${Date.now()}`;
    const b = `AA-${Date.now()}`;
    await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: local.project_id,
        biomaterial_type_id: local.biomaterial_type_id,
        status_id: local.status_id,
        aliquot_number: a,
      },
    });
    await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: local.project_id,
        biomaterial_type_id: local.biomaterial_type_id,
        status_id: local.status_id,
        aliquot_number: b,
      },
    });

    const res = await h.app.inject({
      method: "GET",
      url: `/samples?project_id=${local.project_id}&sort_by=aliquot_number&sort_dir=asc`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data[0].aliquot_number).toBe(b);
    expect(body.data[1].aliquot_number).toBe(a);
  });

  it("filters by created_after", async () => {
    const local = await seedDictionaries();
    await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: local.project_id,
        biomaterial_type_id: local.biomaterial_type_id,
        status_id: local.status_id,
        aliquot_number: `CA-${Math.random()}`,
      },
    });
    const future = new Date(Date.now() + 60_000).toISOString();
    const res = await h.app.inject({
      method: "GET",
      url: `/samples?project_id=${local.project_id}&created_after=${encodeURIComponent(future)}`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().total).toBe(0);
  });
});

describe("GET /stands smart search", () => {
  async function createStand(barcode: string): Promise<string> {
    const res = await h.app.inject({
      method: "POST",
      url: "/stands",
      headers: h.headers,
      payload: { barcode, capacity: 10, location_id: seed.location_id },
    });
    expect(res.statusCode).toBe(201);
    return res.json().id;
  }

  it("filters by barcode ilike", async () => {
    const unique = `XYZ-${Date.now()}`;
    await createStand(unique);
    const res = await h.app.inject({
      method: "GET",
      url: `/stands?barcode=${unique.slice(0, 6)}`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(200);
    const list = res.json() as Array<{ barcode: string }>;
    expect(list.some((s) => s.barcode === unique)).toBe(true);
  });

  it("filters by stand_status=sealed", async () => {
    const id = await createStand(`SS-${Date.now()}-${Math.random()}`);
    await h.app.inject({
      method: "POST",
      url: `/stands/${id}/seal`,
      headers: h.headers,
    });
    const res = await h.app.inject({
      method: "GET",
      url: `/stands?stand_status=sealed`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(200);
    const list = res.json() as Array<{ id: string; stand_status: string }>;
    expect(list.every((s) => s.stand_status === "sealed")).toBe(true);
    expect(list.some((s) => s.id === id)).toBe(true);
  });

  it("include_deleted=true returns soft-deleted stand", async () => {
    const id = await createStand(`DEL-${Date.now()}-${Math.random()}`);
    const del = await h.app.inject({
      method: "DELETE",
      url: `/stands/${id}`,
      headers: h.headers,
    });
    expect(del.statusCode).toBe(204);

    const without = await h.app.inject({
      method: "GET",
      url: `/stands`,
      headers: h.headers,
    });
    expect(
      (without.json() as Array<{ id: string }>).some((s) => s.id === id),
    ).toBe(false);

    const withDeleted = await h.app.inject({
      method: "GET",
      url: `/stands?include_deleted=true`,
      headers: h.headers,
    });
    expect(
      (withDeleted.json() as Array<{ id: string }>).some((s) => s.id === id),
    ).toBe(true);
  });
});

describe("Dictionaries include_deleted", () => {
  it("GET /biomaterial-types without flag excludes deleted, with flag includes", async () => {
    const create = await h.app.inject({
      method: "POST",
      url: "/biomaterial-types",
      headers: h.headers,
      payload: { name: `BMD-${Date.now()}-${Math.random()}` },
    });
    const id = create.json().id;
    await h.app.inject({
      method: "DELETE",
      url: `/biomaterial-types/${id}`,
      headers: h.headers,
    });

    const without = await h.app.inject({
      method: "GET",
      url: "/biomaterial-types",
      headers: h.headers,
    });
    expect(
      (without.json() as Array<{ id: string }>).some((r) => r.id === id),
    ).toBe(false);

    const withDeleted = await h.app.inject({
      method: "GET",
      url: "/biomaterial-types?include_deleted=true",
      headers: h.headers,
    });
    expect(
      (withDeleted.json() as Array<{ id: string }>).some((r) => r.id === id),
    ).toBe(true);
  });

  it("GET /locations include_deleted works", async () => {
    const create = await h.app.inject({
      method: "POST",
      url: "/locations",
      headers: h.headers,
      payload: { name: `LD-${Date.now()}-${Math.random()}` },
    });
    const id = create.json().id;
    await h.app.inject({
      method: "DELETE",
      url: `/locations/${id}`,
      headers: h.headers,
    });
    const withDeleted = await h.app.inject({
      method: "GET",
      url: "/locations?include_deleted=true",
      headers: h.headers,
    });
    expect(
      (withDeleted.json() as Array<{ id: string }>).some((r) => r.id === id),
    ).toBe(true);
  });

  it("GET /statuses include_deleted works", async () => {
    const create = await h.app.inject({
      method: "POST",
      url: "/statuses",
      headers: h.headers,
      payload: { name: `STD-${Date.now()}-${Math.random()}` },
    });
    const id = create.json().id;
    await h.app.inject({
      method: "DELETE",
      url: `/statuses/${id}`,
      headers: h.headers,
    });
    const withDeleted = await h.app.inject({
      method: "GET",
      url: "/statuses?include_deleted=true",
      headers: h.headers,
    });
    expect(
      (withDeleted.json() as Array<{ id: string }>).some((r) => r.id === id),
    ).toBe(true);
  });

  it("GET /biobank-storages include_deleted works", async () => {
    const create = await h.app.inject({
      method: "POST",
      url: "/biobank-storages",
      headers: h.headers,
      payload: { name: `BSD-${Date.now()}-${Math.random()}` },
    });
    const id = create.json().id;
    await h.app.inject({
      method: "DELETE",
      url: `/biobank-storages/${id}`,
      headers: h.headers,
    });
    const withDeleted = await h.app.inject({
      method: "GET",
      url: "/biobank-storages?include_deleted=true",
      headers: h.headers,
    });
    expect(
      (withDeleted.json() as Array<{ id: string }>).some((r) => r.id === id),
    ).toBe(true);
  });
});
