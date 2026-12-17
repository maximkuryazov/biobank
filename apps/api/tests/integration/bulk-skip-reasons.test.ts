import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTestServerApp,
  type TestAppHandle,
} from "../factories/createTestServerApp";
import { seedDictionaries, type SeededIds } from "../factories/seedDictionaries";

let h: TestAppHandle;
let seed: SeededIds;

const tag = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

beforeAll(async () => {
  h = await createTestServerApp("admin");
  seed = await seedDictionaries();
});

afterAll(async () => {
  await h.close();
});

function baseSample(extra: Record<string, unknown> = {}) {
  return {
    project_id: seed.project_id,
    biomaterial_type_id: seed.biomaterial_type_id,
    status_id: seed.status_id,
    ...extra,
  };
}

type SkippedEntry = {
  aliquot_number: string | null;
  lvl: string | null;
  project_id: string;
  reason: string;
  message: string;
};

describe("POST /samples/bulk — honest skip reasons", () => {
  it("reports the real constraint for an in-batch duplicate CSP, not race_condition", async () => {
    const csp = `CSP-DUP-${tag()}`;
    const res = await h.app.inject({
      method: "POST",
      url: "/samples/bulk",
      headers: h.headers,
      payload: {
        samples: [
          baseSample({ aliquot_number: csp, lvl: `LV-A-${tag()}` }),
          baseSample({ aliquot_number: csp, lvl: `LV-B-${tag()}` }),
        ],
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { created: number; skipped: SkippedEntry[] };

    expect(body.created).toBe(1);
    expect(body.skipped).toHaveLength(1);
    expect(body.skipped[0].reason).toBe("already_exists_in_db");
    expect(body.skipped[0].reason).not.toBe("race_condition");
    expect(body.skipped[0].aliquot_number).toBe(csp);
    expect(body.skipped[0].message).toBe("№ аликвоты: уже есть в этом проекте");
  });

  it("gives different, meaningful Russian reasons when one row hits a taken cell code and another a taken lv-code", async () => {
    const takenLvl = `LV-TAKEN-${tag()}`;
    const seeded = await h.app.inject({
      method: "POST",
      url: "/samples",
      headers: h.headers,
      payload: baseSample({
        lvl: takenLvl,
        aliquot_number: `CSP-SEED-${tag()}`,
      }),
    });
    expect(seeded.statusCode).toBe(201);

    const repeatedCsp = `CSP-MIX-${tag()}`;
    const res = await h.app.inject({
      method: "POST",
      url: "/samples/bulk",
      headers: h.headers,
      payload: {
        samples: [
          baseSample({ aliquot_number: repeatedCsp, lvl: `LV-M1-${tag()}` }),
          baseSample({ aliquot_number: repeatedCsp, lvl: `LV-M2-${tag()}` }),
          baseSample({ aliquot_number: `CSP-M3-${tag()}`, lvl: takenLvl }),
        ],
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { created: number; skipped: SkippedEntry[] };

    expect(body.created).toBe(1);
    expect(body.skipped).toHaveLength(2);

    const reasons = body.skipped.map((s) => s.reason);
    expect(new Set(reasons).size).toBe(2);
    expect(reasons).not.toContain("race_condition");

    const byCsp = body.skipped.find((s) => s.aliquot_number === repeatedCsp);
    const byLvl = body.skipped.find((s) => s.lvl === takenLvl);
    expect(byCsp).toBeDefined();
    expect(byLvl).toBeDefined();

    expect((byCsp as SkippedEntry).reason).toBe("already_exists_in_db");
    expect((byCsp as SkippedEntry).message).toBe(
      "№ аликвоты: уже есть в этом проекте",
    );
    expect((byLvl as SkippedEntry).reason).toBe("lvl_already_exists");
    expect((byLvl as SkippedEntry).message).toBe(
      "lv-код: уже занят другой аликвотой",
    );

    for (const entry of body.skipped) {
      expect(entry.message).toMatch(/[а-яА-Я]/);
    }
  });

  it("keeps a Russian message on an in-request duplicate lv-code", async () => {
    const lvl = `LV-INREQ-${tag()}`;
    const res = await h.app.inject({
      method: "POST",
      url: "/samples/bulk",
      headers: h.headers,
      payload: {
        samples: [
          baseSample({ lvl, aliquot_number: `CSP-R1-${tag()}` }),
          baseSample({ lvl, aliquot_number: `CSP-R2-${tag()}` }),
        ],
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { created: number; skipped: SkippedEntry[] };

    expect(body.created).toBe(1);
    expect(body.skipped).toHaveLength(1);
    expect(body.skipped[0].reason).toBe("lvl_duplicate_in_request");
    expect(body.skipped[0].message).toBe("lv-код: повторяется в этом запросе");
  });

  it("skips an existing aliquot before checking its occupied cell", async () => {
    const standType = await h.app.inject({
      method: "POST",
      url: "/stand-types",
      headers: h.headers,
      payload: { name: `TYPE-REIMPORT-${tag()}`, rows: 2, columns: 2 },
    });
    expect(standType.statusCode).toBe(201);

    const stand = await h.app.inject({
      method: "POST",
      url: "/stands",
      headers: h.headers,
      payload: {
        barcode: `STAND-REIMPORT-${tag()}`,
        capacity: 4,
        stand_type_id: standType.json().id,
        location_id: seed.location_id,
      },
    });
    expect(stand.statusCode).toBe(201);

    const sample = baseSample({
      aliquot_number: `CSP-REIMPORT-${tag()}`,
      lvl: `LVL-REIMPORT-${tag()}`,
      stand_id: stand.json().id,
      rack_position: "A1",
    });
    const first = await h.app.inject({
      method: "POST",
      url: "/samples/bulk",
      headers: h.headers,
      payload: { samples: [sample] },
    });
    expect(first.statusCode).toBe(201);
    expect(first.json().created).toBe(1);

    const second = await h.app.inject({
      method: "POST",
      url: "/samples/bulk",
      headers: h.headers,
      payload: { samples: [sample] },
    });
    expect(second.statusCode).toBe(201);
    expect(second.json().created).toBe(0);
    expect(second.json().skipped).toHaveLength(1);
    expect(second.json().skipped[0].reason).toBe("already_exists_in_db");
  });
});
