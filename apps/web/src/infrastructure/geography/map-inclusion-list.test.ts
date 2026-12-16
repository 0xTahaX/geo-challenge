import { describe, expect, it } from "vitest";
import inclusionData from "./data/map-inclusion-list.json";
import { mapInclusionListSchema } from "./map-inclusion-list";

describe("draft map inclusion list", () => {
  it("validates the explicit draft status and ISO numeric ID list", () => {
    const parsed = mapInclusionListSchema.parse(inclusionData);
    expect(parsed.status).toBe("draft");
    expect(parsed.isoNumericIds).toHaveLength(174);
    expect(new Set(parsed.isoNumericIds).size).toBe(174);
  });

  it("rejects duplicate numeric IDs and a status other than draft", () => {
    expect(
      mapInclusionListSchema.safeParse({
        status: "draft",
        isoNumericIds: ["004", "004"],
      }).success,
    ).toBe(false);
    expect(
      mapInclusionListSchema.safeParse({
        status: "approved",
        isoNumericIds: ["004"],
      }).success,
    ).toBe(false);
  });
});
