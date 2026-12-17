import { describe, expect, it } from "vitest";
import { hasStandNotAccepting } from "../../src/db/actions/sampleBulkHelpers";

describe("sample bulk helpers", () => {
  it("detects sealed stands in FK validation errors", () => {
    expect(
      hasStandNotAccepting([
        { reason: "not_found" },
        { reason: "stand_not_accepting" },
      ]),
    ).toBe(true);
  });

  it("ignores unrelated validation errors", () => {
    expect(
      hasStandNotAccepting([
        { reason: "not_found" },
        { reason: "required" },
      ]),
    ).toBe(false);
  });
});
