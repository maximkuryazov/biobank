import { describe, expect, it, vi } from "vitest";
import type { BackendSample } from "@/lib/api/samples";

const getAllMock = vi.fn();

vi.mock("@/lib/api/samples", () => ({
  samplesApi: {
    getAll: (...args: unknown[]) => getAllMock(...args),
  },
}));

function makeSample(overrides: Partial<BackendSample>): BackendSample {
  return {
    id: "s1",
    project_id: "proj-1",
    project_name: "Project 1",
    biomaterial_type_id: "bm-1",
    biomaterial_type_name: "Blood",
    status_id: "status-1",
    status_name: "New",
    location_id: null,
    location_name: null,
    stand_id: "stand-1",
    stand_barcode: "LVL100284845",
    stand_rows: 9,
    stand_columns: 9,
    stand_capacity: 81,
    biobank_storage_id: null,
    biobank_storage_name: null,
    aliquot_number: "CSP-1",
    patient_number: null,
    visit_number: null,
    lvl: "LVL-1",
    rack_position: "C5",
    cell: null,
    shelf: null,
    rack: null,
    temperature: null,
    stand_status: "filling",
    purpose: null,
    comment: null,
    is_reserved: false,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("loadStandOccupancy", () => {
  it("requests samples filtered by stand_id, not a global unfiltered scan", async () => {
    getAllMock.mockResolvedValue({ data: [], total: 0, limit: 200, offset: 0 });
    const { loadStandOccupancy } = await import("./useAliquotForm");

    await loadStandOccupancy("stand-1");

    expect(getAllMock).toHaveBeenCalledWith({
      stand_id: "stand-1",
      include_reserved: true,
      limit: 200,
    });
  });

  it("maps every returned sample into an existing, placed aliquot occupying its coordinate", async () => {
    getAllMock.mockResolvedValue({
      data: [
        makeSample({ id: "a1", rack_position: "C5", lvl: "LVL-1" }),
        makeSample({ id: "a2", rack_position: "D1", lvl: "LVL-2" }),
      ],
      total: 2,
      limit: 200,
      offset: 0,
    });
    const { loadStandOccupancy } = await import("./useAliquotForm");

    const result = await loadStandOccupancy("stand-1");

    expect(result.aliquots).toHaveLength(2);
    expect(result.aliquots.map((a) => a.coordinate)).toEqual(["C5", "D1"]);
    expect(result.aliquots.every((a) => a.existing && a.placed)).toBe(true);
  });

  it("resolves the shared stand purpose from the first sample that has one", async () => {
    getAllMock.mockResolvedValue({
      data: [
        makeSample({ id: "a1", purpose: null }),
        makeSample({ id: "a2", purpose: "Исследование X" }),
      ],
      total: 2,
      limit: 200,
      offset: 0,
    });
    const { loadStandOccupancy } = await import("./useAliquotForm");

    const result = await loadStandOccupancy("stand-1");

    expect(result.purpose).toBe("Исследование X");
  });

  it("resolves the shared project id when every sample belongs to the same project", async () => {
    getAllMock.mockResolvedValue({
      data: [
        makeSample({ id: "a1", project_id: "proj-1" }),
        makeSample({ id: "a2", project_id: "proj-1" }),
      ],
      total: 2,
      limit: 200,
      offset: 0,
    });
    const { loadStandOccupancy } = await import("./useAliquotForm");

    const result = await loadStandOccupancy("stand-1");

    expect(result.projectId).toBe("proj-1");
    expect(result.hasMixedProjects).toBe(false);
  });

  it("flags mixed projects and returns no single project id", async () => {
    getAllMock.mockResolvedValue({
      data: [
        makeSample({ id: "a1", project_id: "proj-1" }),
        makeSample({ id: "a2", project_id: "proj-2" }),
      ],
      total: 2,
      limit: 200,
      offset: 0,
    });
    const { loadStandOccupancy } = await import("./useAliquotForm");

    const result = await loadStandOccupancy("stand-1");

    expect(result.projectId).toBeNull();
    expect(result.hasMixedProjects).toBe(true);
  });
});
