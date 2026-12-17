import jwt from "jsonwebtoken";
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
  h = await createTestServerApp("laborant");
  seed = await seedDictionaries();
});

afterAll(async () => {
  await h.close();
});

function makeAuth() {
  const username = `lab_${Date.now()}_${Math.random()}`;
  const token = jwt.sign(
    { username, role: "laborant" },
    process.env.JWT_SECRET as string,
  );
  return `Bearer ${token}`;
}

function makeDraftBody() {
  return {
    project_id: null,
    activeStandClientId: null,
    batch: {
      biomaterial_type_id: "",
      location_id: "",
      biobank_storage_id: "",
      shelf: "",
      rack: "",
      temperature: "",
    },
    stands: [],
    unplaced: [],
  };
}

async function putDraft(auth: string) {
  const res = await h.app.inject({
    method: "PUT",
    url: "/drafts/me",
    headers: { authorization: auth },
    payload: { payload: makeDraftBody(), version: 1 },
  });
  expect(res.statusCode).toBe(200);
  return res.json().version as number;
}

async function commitSamples(auth: string, version: number, samples: object[]) {
  return h.app.inject({
    method: "POST",
    url: "/drafts/me/commit",
    headers: { authorization: auth },
    payload: { version, stands: [], samples },
  });
}

describe("sampleAdd v2 — two codes", () => {
  it("LVL-only aliquot inserts successfully", async () => {
    const auth = makeAuth();
    const lvl = `LVL-ONLY-${Date.now()}-${Math.random()}`;
    const version = await putDraft(auth);
    const res = await commitSamples(auth, version, [
      {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        lvl,
      },
    ]);
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.created).toBe(1);
    expect(body.skipped).toHaveLength(0);
    expect(body.samples[0].lvl).toBe(lvl);
  });

  it("aliquot_number AND lvl both present inserts successfully", async () => {
    const auth = makeAuth();
    const aliquot = `AL-BOTH-${Date.now()}-${Math.random()}`;
    const lvl = `LVL-BOTH-${Date.now()}-${Math.random()}`;
    const version = await putDraft(auth);
    const res = await commitSamples(auth, version, [
      {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        aliquot_number: aliquot,
        lvl,
      },
    ]);
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.created).toBe(1);
    expect(body.samples[0].aliquot_number).toBe(aliquot);
    expect(body.samples[0].lvl).toBe(lvl);
  });

  it("neither aliquot_number nor lvl → 400", async () => {
    const auth = makeAuth();
    const version = await putDraft(auth);
    const res = await commitSamples(auth, version, [
      {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
      },
    ]);
    expect(res.statusCode).toBe(400);
  });

  it("duplicate LVL: second request goes to skipped with lvl_already_exists", async () => {
    const lvl = `LVL-DUP-${Date.now()}-${Math.random()}`;

    const auth1 = makeAuth();
    const v1 = await putDraft(auth1);
    const first = await commitSamples(auth1, v1, [
      {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        lvl,
      },
    ]);
    expect(first.statusCode).toBe(201);
    expect(first.json().created).toBe(1);

    const auth2 = makeAuth();
    const v2 = await putDraft(auth2);
    const second = await commitSamples(auth2, v2, [
      {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        lvl,
      },
    ]);
    expect(second.statusCode).toBe(201);
    const body = second.json();
    expect(body.created).toBe(0);
    expect(body.skipped).toHaveLength(1);
    expect(body.skipped[0].reason).toBe("lvl_already_exists");
    expect(body.skipped[0].lvl).toBe(lvl);
  });

  it("LVL-only records do not collapse into false barcode duplicate", async () => {
    const auth = makeAuth();
    const lvl1 = `LVL-A-${Date.now()}-${Math.random()}`;
    const lvl2 = `LVL-B-${Date.now()}-${Math.random()}`;

    const version = await putDraft(auth);
    const res = await commitSamples(auth, version, [
      {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        lvl: lvl1,
      },
      {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        lvl: lvl2,
      },
    ]);
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.created).toBe(2);
    expect(body.skipped).toHaveLength(0);
  });

  it("GET /samples/check-lvl returns exists:true for existing LVL", async () => {
    const auth = makeAuth();
    const lvl = `LVL-CHECK-${Date.now()}-${Math.random()}`;

    const version = await putDraft(auth);
    const insert = await commitSamples(auth, version, [
      {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        lvl,
      },
    ]);
    expect(insert.statusCode).toBe(201);

    const check = await h.app.inject({
      method: "GET",
      url: `/samples/check-lvl?lvl=${encodeURIComponent(lvl)}`,
      headers: h.headers,
    });
    expect(check.statusCode).toBe(200);
    expect(check.json()).toEqual({ exists: true });
  });

  it("GET /samples/check-lvl returns exists:false for non-existing LVL", async () => {
    const lvl = `LVL-NONEXISTENT-${Date.now()}-${Math.random()}`;
    const res = await h.app.inject({
      method: "GET",
      url: `/samples/check-lvl?lvl=${encodeURIComponent(lvl)}`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ exists: false });
  });

  it("GET /samples/check-lvl without JWT → 401", async () => {
    const res = await h.app.inject({
      method: "GET",
      url: "/samples/check-lvl?lvl=anything",
    });
    expect(res.statusCode).toBe(401);
  });

  it("LVL race condition: two parallel requests with same LVL → one inserted, one in skipped or 409", async () => {
    const lvl = `LVL-RACE-${Date.now()}-${Math.random()}`;

    const auth1 = makeAuth();
    const auth2 = makeAuth();

    const [v1, v2] = await Promise.all([
      putDraft(auth1),
      putDraft(auth2),
    ]);

    const [r1, r2] = await Promise.all([
      commitSamples(auth1, v1, [
        {
          project_id: seed.project_id,
          biomaterial_type_id: seed.biomaterial_type_id,
          status_id: seed.status_id,
          lvl,
        },
      ]),
      commitSamples(auth2, v2, [
        {
          project_id: seed.project_id,
          biomaterial_type_id: seed.biomaterial_type_id,
          status_id: seed.status_id,
          lvl,
        },
      ]),
    ]);

    const bodies = [r1.json(), r2.json()];
    const statuses = [r1.statusCode, r2.statusCode];

    const totalInserted = bodies.reduce((s, b) => s + (b.created ?? 0), 0);
    const totalSkipped = bodies.reduce(
      (s, b) => s + (b.skipped?.length ?? 0),
      0,
    );

    expect(totalInserted).toBe(1);
    expect(totalInserted + totalSkipped).toBe(2);
    expect(statuses.every((c) => c === 201 || c === 409)).toBe(true);
  });
});
