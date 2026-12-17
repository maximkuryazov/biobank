import { expect, test, type Locator, type Page } from "@playwright/test";

const now = "2026-06-22T17:12:00.000Z";
const ru = {
  blood: "Кровь цельная",
  serum: "Сыворотка",
  plasma: "Плазма",
  dna: "ДНК",
  labA: "Лаборатория A",
  cryo: "Криохранилище",
  stored: "Хранится",
  storage: "Шкаф №1",
  purpose: "Тестовый импорт",
  libraryTitle74: "Образцы (1-50 из 74)",
  libraryTitle2: "Образцы (1-2 из 2)",
  profileTitle: "История действий",
};

const project = {
  id: "project-1",
  campaign: "DIABETES-2024",
  description: "Test project",
  author: "admin",
  is_archived: false,
  created_at: now,
  updated_at: now,
};

const biomaterials = [
  { id: "bio-1", name: ru.blood, description: "", created_at: now, updated_at: now },
  { id: "bio-2", name: ru.serum, description: "", created_at: now, updated_at: now },
  { id: "bio-3", name: ru.plasma, description: "", created_at: now, updated_at: now },
  { id: "bio-4", name: ru.dna, description: "", created_at: now, updated_at: now },
];

const locations = [
  { id: "loc-1", name: ru.labA, description: "", created_at: now, updated_at: now },
  { id: "loc-2", name: ru.cryo, description: "", created_at: now, updated_at: now },
];

const statuses = [
  { id: "status-1", name: "stored", description: ru.stored, is_terminal: false, created_at: now, updated_at: now },
];

const storages = [
  { id: "storage-1", name: ru.storage, description: "", created_at: now, updated_at: now },
];

const stands = [
  { id: "stand-1", barcode: "STD-001", type_id: "type-1", capacity: 81, rows: 9, columns: 9, status: "active", created_at: now, updated_at: now },
];

const standTypes = [
  { id: "type-1", name: "9 x 9", rows: 9, columns: 9, capacity: 81, created_at: now, updated_at: now },
];

function response<T>(data: T[], limit = 1000, offset = 0, total = data.length) {
  return { data, total, limit, offset };
}

function sample(index: number) {
  const position = `${String.fromCharCode(65 + (index % 9))}${(index % 9) + 1}`;

  return {
    id: `sample-${index}`,
    project_id: project.id,
    project_name: project.campaign,
    biomaterial_type_id: biomaterials[index % biomaterials.length].id,
    biomaterial_type_name: biomaterials[index % biomaterials.length].name,
    status_id: statuses[0].id,
    status_name: "stored",
    location_id: locations[index % locations.length].id,
    location_name: locations[index % locations.length].name,
    stand_id: stands[0].id,
    stand_barcode: stands[0].barcode,
    stand_rows: 9,
    stand_columns: 9,
    stand_capacity: 81,
    biobank_storage_id: storages[0].id,
    biobank_storage_name: storages[0].name,
    aliquot_number: `IMP-20260604-155324-${String(index).padStart(3, "0")}`,
    patient_number: `TEST-P-${String(index).padStart(3, "0")}`,
    visit_number: `VIS-${(index % 5) + 1}`,
    lvl: `LV-20260604-155324-${String(index).padStart(3, "0")}`,
    rack_position: position,
    cell: String((index % 12) + 1),
    shelf: String((index % 6) + 1),
    rack: `R${(index % 4) + 1}`,
    temperature: index % 2 === 0 ? -20 : -80,
    stand_status: "filling",
    purpose: ru.purpose,
    is_reserved: false,
    deleted_at: null,
    is_locked: false,
    lock_reason: null,
    locked_by: null,
    created_at: now,
    updated_at: now,
  };
}

function action(index: number) {
  return {
    id: `action-${index}`,
    action: "sample_created",
    entity_type: "sample",
    entity_id: `sample-${index}`,
    entity_label: `IMP-20260604-155324-${String(index).padStart(3, "0")}`,
    created_at: now,
  };
}

async function mockApi(page: Page, activeTab: string, options?: {
  samples?: ReturnType<typeof sample>[];
  actions?: ReturnType<typeof action>[];
}) {
  const samples = options?.samples ?? Array.from({ length: 74 }, (_, i) => sample(i + 1));
  const actions = options?.actions ?? Array.from({ length: 124 }, (_, i) => action(i + 1));

  await page.addInitScript((tab) => {
    localStorage.setItem("auth_token", "test-token");
    localStorage.setItem("activeTab", tab);
  }, activeTab);

  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());

    if (!(url.hostname === "127.0.0.1" && url.port === "3001")) {
      await route.continue();
      return;
    }

    const limit = Number(url.searchParams.get("limit") ?? 1000);
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const path = url.pathname;

    if (path === "/auth/me") {
      await route.fulfill({ json: { username: "admin", role: "admin" } });
      return;
    }

    if (path === "/samples" && request.method() === "GET") {
      await route.fulfill({ json: response(samples.slice(offset, offset + limit), limit, offset, samples.length) });
      return;
    }

    if (path === "/profile/actions") {
      await route.fulfill({ json: response(actions.slice(offset, offset + limit), limit, offset, actions.length) });
      return;
    }

    if (path === "/projects") await route.fulfill({ json: response([project], limit, offset, 1) });
    else if (path === "/biomaterial-types") await route.fulfill({ json: response(biomaterials, limit, offset, biomaterials.length) });
    else if (path === "/locations") await route.fulfill({ json: response(locations, limit, offset, locations.length) });
    else if (path === "/statuses") await route.fulfill({ json: response(statuses, limit, offset, statuses.length) });
    else if (path === "/stands") await route.fulfill({ json: response(stands, limit, offset, stands.length) });
    else if (path === "/stand-types") await route.fulfill({ json: response(standTypes, limit, offset, standTypes.length) });
    else if (path === "/biobank-storages") await route.fulfill({ json: response(storages, limit, offset, storages.length) });
    else await route.fulfill({ status: 404, json: { error: `Unhandled ${request.method()} ${path}` } });
  });
}

async function expectNoPageHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(2);
}

async function scrollMetrics(locator: Locator) {
  return locator.evaluate((element) => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
}

test("library keeps the table inside the page and uses internal scrollbars", async ({ page }) => {
  await mockApi(page, "library", { samples: Array.from({ length: 74 }, (_, i) => sample(i + 1)) });
  await page.goto("/");

  await expect(page.getByText(ru.libraryTitle74)).toBeVisible();
  const tableScroll = page.getByTestId("sample-library-table-scroll");
  await expect(tableScroll).toBeVisible();

  const metrics = await scrollMetrics(tableScroll);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(360);
  expect(metrics.clientHeight).toBeLessThanOrEqual(560);
  expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
  await expectNoPageHorizontalOverflow(page);
});

test("library keeps a stable table area even with only a few rows", async ({ page }) => {
  await mockApi(page, "library", { samples: [sample(1), sample(2)] });
  await page.goto("/");

  await expect(page.getByText(ru.libraryTitle2)).toBeVisible();
  const metrics = await scrollMetrics(page.getByTestId("sample-library-table-scroll"));

  expect(metrics.clientHeight).toBeGreaterThanOrEqual(360);
  expect(metrics.clientHeight).toBeLessThanOrEqual(560);
  await expectNoPageHorizontalOverflow(page);
});

test("profile action history keeps a fixed internal scroll area", async ({ page }) => {
  await mockApi(page, "profile", { actions: Array.from({ length: 124 }, (_, i) => action(i + 1)) });
  await page.goto("/");

  await expect(page.getByText(ru.profileTitle)).toBeVisible();
  const metrics = await scrollMetrics(page.getByTestId("profile-actions-table-scroll"));

  expect(metrics.clientHeight).toBeGreaterThanOrEqual(360);
  expect(metrics.clientHeight).toBeLessThanOrEqual(560);
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
  await expectNoPageHorizontalOverflow(page);
});
