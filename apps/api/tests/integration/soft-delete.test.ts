import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTestServerApp,
  type TestAppHandle,
} from "../factories/createTestServerApp";

let h: TestAppHandle;
beforeAll(async () => {
  h = await createTestServerApp("admin");
});
afterAll(async () => {
  await h.close();
});

describe("Soft-delete semantics", () => {
  it("DELETE then GET returns 404 and POST same name succeeds", async () => {
    const name = `LOC-SD-${Date.now()}`;
    const create = await h.app.inject({
      method: "POST",
      url: "/locations",
      headers: h.headers,
      payload: { name },
    });
    expect(create.statusCode).toBe(201);
    const id = create.json().id;

    const del = await h.app.inject({
      method: "DELETE",
      url: `/locations/${id}`,
      headers: h.headers,
    });
    expect(del.statusCode).toBe(204);

    const get1 = await h.app.inject({
      method: "GET",
      url: `/locations/${id}`,
      headers: h.headers,
    });
    expect(get1.statusCode).toBe(404);

    const recreate = await h.app.inject({
      method: "POST",
      url: "/locations",
      headers: h.headers,
      payload: { name },
    });
    expect(recreate.statusCode).toBe(201);
  });

  it("PATCH soft-deleted returns 404", async () => {
    const create = await h.app.inject({
      method: "POST",
      url: "/biomaterial-types",
      headers: h.headers,
      payload: { name: `BM-PATCH-${Date.now()}` },
    });
    const id = create.json().id;
    await h.app.inject({
      method: "DELETE",
      url: `/biomaterial-types/${id}`,
      headers: h.headers,
    });
    const patch = await h.app.inject({
      method: "PATCH",
      url: `/biomaterial-types/${id}`,
      headers: h.headers,
      payload: { description: "x" },
    });
    expect(patch.statusCode).toBe(404);
  });
});

type Dictionary = {
  name: string;
  path: string;
  payload: (label: string) => Record<string, unknown>;
};

const dictionaries: Dictionary[] = [
  { name: "locations", path: "/locations", payload: (n) => ({ name: n }) },
  { name: "statuses", path: "/statuses", payload: (n) => ({ name: n }) },
  {
    name: "biomaterial-types",
    path: "/biomaterial-types",
    payload: (n) => ({ name: n }),
  },
  {
    name: "biobank-storages",
    path: "/biobank-storages",
    payload: (n) => ({ name: n }),
  },
  {
    name: "stand-types",
    path: "/stand-types",
    payload: (n) => ({ name: n, rows: 9, columns: 9 }),
  },
];

describe.each(dictionaries)("include_deleted on $name", (dict) => {
  let aliveId: string;
  let deletedId: string;

  beforeAll(async () => {
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const alive = await h.app.inject({
      method: "POST",
      url: dict.path,
      headers: h.headers,
      payload: dict.payload(`ALIVE-${tag}`),
    });
    expect(alive.statusCode).toBe(201);
    aliveId = alive.json().id;

    const doomed = await h.app.inject({
      method: "POST",
      url: dict.path,
      headers: h.headers,
      payload: dict.payload(`DELETED-${tag}`),
    });
    expect(doomed.statusCode).toBe(201);
    deletedId = doomed.json().id;

    const del = await h.app.inject({
      method: "DELETE",
      url: `${dict.path}/${deletedId}`,
      headers: h.headers,
    });
    expect(del.statusCode).toBe(204);
  });

  async function listIds(query: string): Promise<string[]> {
    const res = await h.app.inject({
      method: "GET",
      url: `${dict.path}${query}`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body)).toBe(true);
    return body.map((row: { id: string }) => row.id);
  }

  it("no parameter hides the deleted record", async () => {
    const ids = await listIds("");
    expect(ids).toContain(aliveId);
    expect(ids).not.toContain(deletedId);
  });

  it("include_deleted=true shows the deleted record", async () => {
    const ids = await listIds("?include_deleted=true");
    expect(ids).toContain(aliveId);
    expect(ids).toContain(deletedId);
  });

  it("include_deleted=false hides the deleted record", async () => {
    const ids = await listIds("?include_deleted=false");
    expect(ids).toContain(aliveId);
    expect(ids).not.toContain(deletedId);
  });

  it("garbage value hides the deleted record", async () => {
    const ids = await listIds("?include_deleted=abc");
    expect(ids).toContain(aliveId);
    expect(ids).not.toContain(deletedId);
  });
});
