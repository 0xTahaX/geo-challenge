import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  WORLD_MAP_ASSET_PATH,
  loadWorldAtlasTopology,
  parseWorldAtlasTopology,
} from "./world-atlas-topology";
import { loadLegacyCountryReference } from "./legacy-country-reference";
import { loadMapInclusionList } from "./map-inclusion-list";

const assetPath = fileURLToPath(
  new URL("../../../public/maps/countries-110m.json", import.meta.url),
);

describe("local world-atlas topology", () => {
  it("parses the vendored map and preserves source identities and unresolved geometries", async () => {
    const input: unknown = JSON.parse(await readFile(assetPath, "utf8"));
    const features = parseWorldAtlasTopology(input);
    expect(features).toHaveLength(177);
    expect(features.filter((item) => item.mapId === null)).toHaveLength(3);
    expect(features.find((item) => item.mapId === "364")?.englishName).toBe(
      "Iran",
    );
  });

  it("rejects duplicated numeric map identifiers instead of mapping them ambiguously", async () => {
    const input = JSON.parse(await readFile(assetPath, "utf8")) as {
      objects: { countries: { geometries: Array<{ id?: string | null }> } };
    };
    input.objects.countries.geometries[1].id =
      input.objects.countries.geometries[0].id;
    expect(() => parseWorldAtlasTopology(input)).toThrow(
      /Duplicate ISO numeric map identifier/,
    );
  });

  it("includes exactly every geometry with an ISO numeric ID in the DRAFT list", async () => {
    const input: unknown = JSON.parse(await readFile(assetPath, "utf8"));
    const features = parseWorldAtlasTopology(input);
    const included = loadMapInclusionList();
    const geometryIds = features.flatMap((item) =>
      item.mapId ? [item.mapId] : [],
    );
    expect(features).toHaveLength(177);
    expect(geometryIds).toHaveLength(174);
    expect(included.size).toBe(174);
    expect([...included].sort()).toEqual([...geometryIds].sort());
    expect(
      features
        .filter((item) => item.mapId === null)
        .map(({ englishName }) => englishName)
        .sort(),
    ).toEqual(["Kosovo", "N. Cyprus", "Somaliland"]);
  });

  it("has an ISO numeric map feature for each imported legacy record", async () => {
    const input: unknown = JSON.parse(await readFile(assetPath, "utf8"));
    const mapIds = new Set(
      parseWorldAtlasTopology(input).flatMap((item) =>
        item.mapId ? [item.mapId] : [],
      ),
    );
    const countries = loadLegacyCountryReference();
    expect(
      countries.every((country) =>
        mapIds.has(country.identifiers.numeric.value),
      ),
    ).toBe(true);
  });

  it("loads only the local asset path", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ type: "invalid" }), { status: 200 }),
      );
    await expect(loadWorldAtlasTopology(fetcher)).rejects.toThrow(
      /invalid TopoJSON/,
    );
    expect(fetcher).toHaveBeenCalledWith(WORLD_MAP_ASSET_PATH, {
      cache: "force-cache",
    });
    expect(WORLD_MAP_ASSET_PATH.startsWith("https://")).toBe(false);
  });

  it("rejects malformed topology and non-success responses with readable errors", async () => {
    expect(() => parseWorldAtlasTopology({ type: "Topology" })).toThrow(
      /invalid TopoJSON/,
    );
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("missing", { status: 404 }));
    await expect(loadWorldAtlasTopology(fetcher)).rejects.toThrow("HTTP 404");
  });
});
