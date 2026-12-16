# Local world map asset

- **Asset:** `countries-110m.json`
- **Source package:** [`world-atlas` 2.0.2](https://github.com/topojson/world-atlas/tree/v2.0.2), file `countries-110m.json`.
- **Underlying data:** Natural Earth 4.1.0 Admin 0 country boundaries, 1:110m small-scale. The source README describes the asset as quantized TopoJSON in spherical coordinates. Natural Earth's data repository identifies the dataset as public domain.
- **Package license:** ISC; the exact package notice is preserved in `world-atlas-LICENSE.txt` (copyright Michael Bostock, 2013–2019).
- **Attribution:** Natural Earth / world-atlas 2.0.2 (Mike Bostock) is credited in the map UI. Natural Earth describes its dataset as public domain; this project includes credit as acknowledgement rather than asserting a separate attribution requirement.
- **Local storage:** `public/maps/countries-110m.json`; the client requests `/maps/countries-110m.json` from this application. No runtime CDN fallback is used.

The 110m scale is intended for a responsive overview map, not detailed border inspection. The vendored release contains 177 country geometries, including three geometries with no ISO numeric ID (`N. Cyprus`, `Somaliland`, and `Kosovo`). Their source shapes remain in the vendored asset, but they are excluded from the rendered map and selection. This implementation does not adjudicate their status, names, or boundaries. Other disputed or generalized borders remain as represented by the selected Natural Earth scale and require owner review if finer policy is needed.

The interim DRAFT inclusion list is `apps/web/src/infrastructure/geography/data/map-inclusion-list.json`. It includes all 174 geometries with ISO numeric IDs; only the three ID-less geometries are excluded. The inclusion list is Zod-validated at runtime and is subject to owner review.

The map data is not an approved source for country capitals, Persian names, neighbor facts, flags, or learning content. Those fields remain governed by the geography record's fact-level provenance status.
