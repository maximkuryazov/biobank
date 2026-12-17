import jwt from "jsonwebtoken";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTestServerApp,
  type TestAppHandle,
  type TestRole,
} from "../factories/createTestServerApp";
import {
  type SeededIds,
  seedDictionaries,
} from "../factories/seedDictionaries";

let h: TestAppHandle;
let seed: SeededIds;

function tokenFor(role: TestRole) {
  return (
    "Bearer " +
    jwt.sign({ username: `t_${role}`, role }, process.env.JWT_SECRET as string)
  );
}

beforeAll(async () => {
  h = await createTestServerApp("admin");
  seed = await seedDictionaries();
});

afterAll(async () => {
  await h.close();
});

async function createStand(barcode: string, capacity = 5) {
  const res = await h.app.inject({
    method: "POST",
    url: "/stands",
    headers: h.headers,
    payload: { barcode, capacity, location_id: seed.location_id },
  });
  expect(res.statusCode).toBe(201);
  return res.json().id as string;
}

describe("Stand sealed-state", () => {
  it("POST /stands/:id/seal — laborant can seal (200) and status becomes sealed", async () => {
    const id = await createStand(`ST-SEAL-${Date.now()}-${Math.random()}`);
    const res = await h.app.inject({
      method: "POST",
      url: `/stands/${id}/seal`,
      headers: { authorization: tokenFor("laborant") },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().stand_status).toBe("sealed");
  });

  it("POST /samples with sealed stand_id returns 409 with stand_not_accepting", async () => {
    const id = await createStand(`ST-SEAL2-${Date.now()}-${Math.random()}`);
    await h.app.inject({
      method: "POST",
      url: `/stands/${id}/seal`,
      headers: h.headers,
    });
    const res = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: {
        project_id: seed.project_id,
        biomaterial_type_id: seed.biomaterial_type_id,
        status_id: seed.status_id,
        stand_id: id,
        aliquot_number: `AL-SEALED-${Date.now()}-${Math.random()}`,
      },
    });
    expect(res.statusCode).toBe(409);
    const body = res.json();
    expect(body.details[0].field).toBe("stand_id");
    expect(body.details[0].reason).toBe("stand_not_accepting");
  });

  it("POST /stands/:id/seal on already sealed returns 409", async () => {
    const id = await createStand(`ST-SEAL3-${Date.now()}-${Math.random()}`);
    const first = await h.app.inject({
      method: "POST",
      url: `/stands/${id}/seal`,
      headers: h.headers,
    });
    expect(first.statusCode).toBe(200);
    const second = await h.app.inject({
      method: "POST",
      url: `/stands/${id}/seal`,
      headers: h.headers,
    });
    expect(second.statusCode).toBe(409);
    expect(second.json().message).toBe("Stand already sealed");
  });

  it("POST /stands/:id/unseal — laborant gets 403 (admin only)", async () => {
    const id = await createStand(`ST-SEAL4-${Date.now()}-${Math.random()}`);
    await h.app.inject({
      method: "POST",
      url: `/stands/${id}/seal`,
      headers: h.headers,
    });
    const res = await h.app.inject({
      method: "POST",
      url: `/stands/${id}/unseal`,
      headers: { authorization: tokenFor("laborant") },
    });
    expect(res.statusCode).toBe(403);
  });

  it("POST /stands/:id/unseal returns to filling when current_count < capacity", async () => {
    const id = await createStand(`ST-SEAL5-${Date.now()}-${Math.random()}`);
    await h.app.inject({
      method: "POST",
      url: `/stands/${id}/seal`,
      headers: h.headers,
    });
    const res = await h.app.inject({
      method: "POST",
      url: `/stands/${id}/unseal`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().stand_status).toBe("filling");
  });

  it("POST /stands/:id/unseal on not-sealed returns 409", async () => {
    const id = await createStand(`ST-SEAL6-${Date.now()}-${Math.random()}`);
    const res = await h.app.inject({
      method: "POST",
      url: `/stands/${id}/unseal`,
      headers: h.headers,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toBe("Stand is not sealed");
  });
});
