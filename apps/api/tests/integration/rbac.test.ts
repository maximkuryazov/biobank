import jwt from "jsonwebtoken";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTestServerApp,
  type TestAppHandle,
  type TestRole,
} from "../factories/createTestServerApp";

const dictionaries: Array<{
  path: string;
  body: () => Record<string, unknown>;
}> = [
  { path: "/locations", body: () => ({ name: `L-${Math.random()}` }) },
  { path: "/statuses", body: () => ({ name: `S-${Math.random()}` }) },
  { path: "/biomaterial-types", body: () => ({ name: `B-${Math.random()}` }) },
  { path: "/biobank-storages", body: () => ({ name: `BS-${Math.random()}` }) },
  { path: "/projects", body: () => ({ campaign: `P-${Math.random()}` }) },
  {
    path: "/stands",
    body: () => ({ barcode: `ST-${Math.random()}`, capacity: 100 }),
  },
];

let appHandle: TestAppHandle;

beforeAll(async () => {
  appHandle = await createTestServerApp("admin");
});

afterAll(async () => {
  await appHandle.close();
});

function tokenFor(role: TestRole) {
  return (
    "Bearer " +
    jwt.sign({ username: `t_${role}`, role }, process.env.JWT_SECRET as string)
  );
}

describe("RBAC matrix for dictionaries", () => {
  for (const dict of dictionaries) {
    describe(dict.path, () => {
      it("GET works for all roles", async () => {
        for (const role of ["admin", "laborant", "monitor"] as TestRole[]) {
          const res = await appHandle.app.inject({
            method: "GET",
            url: dict.path,
            headers: { authorization: tokenFor(role) },
          });
          expect(res.statusCode).toBe(200);
        }
      });

      it("monitor cannot POST", async () => {
        const res = await appHandle.app.inject({
          method: "POST",
          url: dict.path,
          headers: { authorization: tokenFor("monitor") },
          payload: dict.body(),
        });
        expect(res.statusCode).toBe(403);
      });

      it("laborant cannot POST", async () => {
        const res = await appHandle.app.inject({
          method: "POST",
          url: dict.path,
          headers: { authorization: tokenFor("laborant") },
          payload: dict.body(),
        });
        expect(res.statusCode).toBe(403);
      });

      it("admin can POST", async () => {
        const res = await appHandle.app.inject({
          method: "POST",
          url: dict.path,
          headers: { authorization: tokenFor("admin") },
          payload: dict.body(),
        });
        expect(res.statusCode).toBe(201);
      });
    });
  }
});
