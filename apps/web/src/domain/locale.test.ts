import { describe, expect, it } from "vitest";
import { directionForLocale } from "./locale";

describe("directionForLocale", () => {
  it("uses RTL for Persian", () => {
    expect(directionForLocale("fa")).toBe("rtl");
  });

  it("uses LTR for English", () => {
    expect(directionForLocale("en")).toBe("ltr");
  });
});
