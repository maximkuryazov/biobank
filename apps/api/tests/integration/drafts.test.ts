import type { AliquotDraftBody } from "@biobank/types";
import jwt from "jsonwebtoken";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTestServerApp,
  type TestAppHandle,
  type TestRole,
} from "../factories/createTestServerApp";

let appHandle: TestAppHandle;

beforeAll(async () => {
  appHandle = await createTestServerApp("laborant");
});

afterAll(async () => {
  await appHandle.close();
});

function tokenFor(role: TestRole, username = `t_${role}_${Math.random()}`) {
  return (
    `Bearer ${jwt.sign({ username, role }, process.env.JWT_SECRET as string)}`
  );
}

function makeBody(): AliquotDraftBody {
  return {
    project_id: null,
    activeStandClientId: "stand-1",
    batch: {
      biomaterial_type_id: "",
      location_id: "",
      biobank_storage_id: "",
      shelf: "10",
      rack: "A",
      temperature: "-80",
    },
    stands: [
      {
        clientId: "stand-1",
        barcode: "DRAFT-STAND-1",
        standTypeId: null,
        rows: 9,
        columns: 9,
        batch: {
          biomaterial_type_id: "",
          location_id: "",
          biobank_storage_id: "",
          shelf: "",
          rack: "",
          temperature: "",
        },
        aliquots: [
          {
            clientId: "al-1",
            manufacturer_code: "M-001",
            biomaterial_type_id: "",
            location_id: "",
            biobank_storage_id: "",
            temperature: -80,
            shelf: "10",
            rack: "A",
            cell: "",
            coordinate: "A1",
            placed: true,
            reserved: false,
          },
        ],
      },
    ],
    unplaced: [],
  };
}

describe("drafts", () => {
  it("round-trips the body without losing fields (R3)", async () => {
    const auth = tokenFor("laborant");
    const body = makeBody();

    const put = await appHandle.app.inject({
      method: "PUT",
      url: "/drafts/me",
      headers: { authorization: auth },
      payload: { payload: body, version: 1 },
    });
    expect(put.statusCode).toBe(200);

    const get = await appHandle.app.inject({
      method: "GET",
      url: "/drafts/me",
      headers: { authorization: auth },
    });
    expect(get.statusCode).toBe(200);
    const json = get.json();
    expect(json.payload).toEqual(body);
    expect(json.payload.batch.temperature).toBe("-80");
  });

  it("creates the row with version=1 on the first PUT when no draft exists", async () => {
    const auth = tokenFor("laborant");

    const before = await appHandle.app.inject({
      method: "GET",
      url: "/drafts/me",
      headers: { authorization: auth },
    });
    expect(before.statusCode).toBe(404);

    const put = await appHandle.app.inject({
      method: "PUT",
      url: "/drafts/me",
      headers: { authorization: auth },
      payload: { payload: makeBody(), version: 1 },
    });
    expect(put.statusCode).toBe(200);
    expect(put.json().version).toBe(1);

    const get = await appHandle.app.inject({
      method: "GET",
      url: "/drafts/me",
      headers: { authorization: auth },
    });
    expect(get.statusCode).toBe(200);
    expect(get.json().version).toBe(1);
  });

  it("returns 404 when no draft exists", async () => {
    const get = await appHandle.app.inject({
      method: "GET",
      url: "/drafts/me",
      headers: { authorization: tokenFor("laborant") },
    });
    expect(get.statusCode).toBe(404);
    expect(get.json()).toEqual({ error: "no_draft" });
  });

  it("upsert keeps a single row and increments version", async () => {
    const auth = tokenFor("laborant");
    const body = makeBody();

    const first = await appHandle.app.inject({
      method: "PUT",
      url: "/drafts/me",
      headers: { authorization: auth },
      payload: { payload: body, version: 1 },
    });
    expect(first.statusCode).toBe(200);
    const v1 = first.json().version;

    const second = await appHandle.app.inject({
      method: "PUT",
      url: "/drafts/me",
      headers: { authorization: auth },
      payload: { payload: body, version: v1 },
    });
    expect(second.statusCode).toBe(200);
    expect(second.json().version).toBe(v1 + 1);
  });

  it("rejects a stale version with 409", async () => {
    const auth = tokenFor("laborant");
    const body = makeBody();

    const first = await appHandle.app.inject({
      method: "PUT",
      url: "/drafts/me",
      headers: { authorization: auth },
      payload: { payload: body, version: 1 },
    });
    expect(first.statusCode).toBe(200);
    const v1 = first.json().version;

    await appHandle.app.inject({
      method: "PUT",
      url: "/drafts/me",
      headers: { authorization: auth },
      payload: { payload: body, version: v1 },
    });

    const stale = await appHandle.app.inject({
      method: "PUT",
      url: "/drafts/me",
      headers: { authorization: auth },
      payload: { payload: body, version: v1 },
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toEqual({ error: "version_conflict" });
  });

  it("deletes the draft (204) and 404 when none", async () => {
    const auth = tokenFor("laborant");
    await appHandle.app.inject({
      method: "PUT",
      url: "/drafts/me",
      headers: { authorization: auth },
      payload: { payload: makeBody(), version: 1 },
    });

    const del = await appHandle.app.inject({
      method: "DELETE",
      url: "/drafts/me",
      headers: { authorization: auth },
    });
    expect(del.statusCode).toBe(204);

    const delAgain = await appHandle.app.inject({
      method: "DELETE",
      url: "/drafts/me",
      headers: { authorization: auth },
    });
    expect(delAgain.statusCode).toBe(404);
  });

  it("commit without a draft returns 404", async () => {
    const res = await appHandle.app.inject({
      method: "POST",
      url: "/drafts/me/commit",
      headers: { authorization: tokenFor("laborant") },
      payload: { version: 1, stands: [], samples: [] },
    });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: "draft_not_found" });
  });

  it("commit with invalid FK rolls back and returns 422", async () => {
    const auth = tokenFor("laborant");
    const fakeId = "00000000-0000-0000-0000-000000000001";

    const put = await appHandle.app.inject({
      method: "PUT",
      url: "/drafts/me",
      headers: { authorization: auth },
      payload: { payload: makeBody(), version: 1 },
    });
    expect(put.statusCode).toBe(200);
    const version = put.json().version;

    const commit = await appHandle.app.inject({
      method: "POST",
      url: "/drafts/me/commit",
      headers: { authorization: auth },
      payload: {
        version,
        stands: [],
        samples: [
          {
            project_id: fakeId,
            biomaterial_type_id: fakeId,
            status_id: fakeId,
            aliquot_number: "A-001",
          },
        ],
      },
    });
    expect(commit.statusCode).toBe(422);
    const commitBody = commit.json();
    expect(commitBody.error).toContain("Строка 1");
    expect(commitBody.error).toBe(commitBody.message);
    expect(Array.isArray(commitBody.details)).toBe(true);
    expect(commitBody.details.length).toBeGreaterThan(0);
    for (const d of commitBody.details) {
      expect(d.row_index).toBe(0);
      expect(d.id).toBe(fakeId);
      expect(d.message).toContain("Строка 1");
    }

    const get = await appHandle.app.inject({
      method: "GET",
      url: "/drafts/me",
      headers: { authorization: auth },
    });
    expect(get.statusCode).toBe(200);
  });

  describe("RBAC", () => {
    it("monitor cannot PUT", async () => {
      const res = await appHandle.app.inject({
        method: "PUT",
        url: "/drafts/me",
        headers: { authorization: tokenFor("monitor") },
        payload: { payload: makeBody(), version: 1 },
      });
      expect(res.statusCode).toBe(403);
    });

    it("monitor cannot DELETE", async () => {
      const res = await appHandle.app.inject({
        method: "DELETE",
        url: "/drafts/me",
        headers: { authorization: tokenFor("monitor") },
      });
      expect(res.statusCode).toBe(403);
    });

    it("monitor cannot commit", async () => {
      const res = await appHandle.app.inject({
        method: "POST",
        url: "/drafts/me/commit",
        headers: { authorization: tokenFor("monitor") },
        payload: { version: 1, stands: [], samples: [] },
      });
      expect(res.statusCode).toBe(403);
    });
  });
});
