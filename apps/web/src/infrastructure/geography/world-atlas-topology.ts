import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import { z } from "zod";
import {
  isoNumericCodeSchema,
  type IsoNumericCode,
} from "@/domain/geography/country";
import type {
  CountryMapGeometry,
  RawWorldMapFeature,
} from "@/application/geography/map-features";

const coordinateSchema = z.tuple([z.number(), z.number()]);
const arcReferenceSchema = z.number().int();
const polygonArcsSchema = z.array(z.array(arcReferenceSchema));
const geometryBaseSchema = z.object({
  id: z.union([z.string(), z.number()]).nullable().optional(),
  properties: z.object({ name: z.string().trim().min(1) }).passthrough(),
});

const topologySchema = z
  .object({
    type: z.literal("Topology"),
    transform: z.object({
      scale: coordinateSchema,
      translate: coordinateSchema,
    }),
    arcs: z.array(z.array(coordinateSchema)),
    objects: z.object({
      countries: z.object({
        type: z.literal("GeometryCollection"),
        geometries: z.array(
          z.union([
            geometryBaseSchema.extend({
              type: z.literal("Polygon"),
              arcs: polygonArcsSchema,
            }),
            geometryBaseSchema.extend({
              type: z.literal("MultiPolygon"),
              arcs: z.array(polygonArcsSchema),
            }),
          ]),
        ),
      }),
    }),
  })
  .passthrough();

export const WORLD_MAP_ASSET_PATH = "/maps/countries-110m.json";

export class WorldMapDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorldMapDataError";
  }
}

/** Parses and converts the bundled Natural Earth TopoJSON; no network host is used. */
export function parseWorldAtlasTopology(input: unknown): RawWorldMapFeature[] {
  const parsed = topologySchema.safeParse(input);
  if (!parsed.success) {
    throw new WorldMapDataError(
      "The local world map asset has an invalid TopoJSON structure.",
    );
  }

  const topology = parsed.data as unknown as Topology;
  const collection = feature(topology, topology.objects.countries);
  if (
    collection.type !== "FeatureCollection" ||
    collection.features.length === 0
  ) {
    throw new WorldMapDataError(
      "The local world map countries object is empty or not a feature collection.",
    );
  }

  const seenMapIds = new Set<string>();
  return collection.features.map((mapFeature, index) => {
    if (
      !mapFeature.geometry ||
      !["Polygon", "MultiPolygon"].includes(mapFeature.geometry.type)
    ) {
      throw new WorldMapDataError(
        `Map geometry ${index} is not a country polygon.`,
      );
    }

    const mapId = parseMapId(mapFeature.id);
    if (mapId !== null) {
      if (seenMapIds.has(mapId))
        throw new WorldMapDataError(
          `Duplicate ISO numeric map identifier: ${mapId}`,
        );
      seenMapIds.add(mapId);
    }
    const englishName = mapFeature.properties?.name;
    if (typeof englishName !== "string" || englishName.trim().length === 0) {
      throw new WorldMapDataError(
        `Map geometry ${index} has no source country label.`,
      );
    }

    return {
      mapId,
      englishName,
      geometry: mapFeature.geometry as CountryMapGeometry,
    };
  });
}

function parseMapId(
  id: string | number | null | undefined,
): IsoNumericCode | null {
  if (id === null || id === undefined) return null;
  const result = isoNumericCodeSchema.safeParse(String(id).padStart(3, "0"));
  if (!result.success)
    throw new WorldMapDataError(
      `Invalid ISO numeric map identifier: ${String(id)}`,
    );
  return result.data;
}

export async function loadWorldAtlasTopology(
  fetcher: typeof fetch = fetch,
): Promise<RawWorldMapFeature[]> {
  let response: Response;
  try {
    response = await fetcher(WORLD_MAP_ASSET_PATH, { cache: "force-cache" });
  } catch {
    throw new WorldMapDataError(
      "The local world map asset could not be loaded.",
    );
  }
  if (!response.ok)
    throw new WorldMapDataError(
      `The local world map asset returned HTTP ${response.status}.`,
    );

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new WorldMapDataError("The local world map asset is not valid JSON.");
  }
  return parseWorldAtlasTopology(payload);
}
