import { z } from "zod";
import { isoNumericCodeSchema } from "@/domain/geography/country";
import inclusionData from "./data/map-inclusion-list.json";

export const mapInclusionListSchema = z
  .strictObject({
    status: z.literal("draft"),
    isoNumericIds: z.array(isoNumericCodeSchema),
  })
  .superRefine(({ isoNumericIds }, context) => {
    if (new Set(isoNumericIds).size !== isoNumericIds.length) {
      context.addIssue({
        code: "custom",
        path: ["isoNumericIds"],
        message: "ISO numeric identifiers must be unique",
      });
    }
  });

const parsedInclusionList = mapInclusionListSchema.parse(inclusionData);

/** Returns the draft ISO-numeric inclusion set after runtime Zod validation. */
export function loadMapInclusionList() {
  return new Set(parsedInclusionList.isoNumericIds);
}
