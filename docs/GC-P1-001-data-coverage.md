# GC-P1-001 geography data coverage

This report records the join and consistency state of the existing import and bundled map without changing either source. Following GC-P1-001d, the map's DRAFT inclusion list renders the 174 geometries with ISO numeric IDs out of 177 source geometries; the three ID-less geometries below are now excluded from rendering and selection. See `docs/GC-P1-001d-map-report.md` for the complete count and owner-review list.

## Legacy-country to map coverage

- Legacy records inspected: **69**.
- Records joined to a map geometry by ISO 3166-1 numeric identifier: **69 of 69**.
- Legacy records without a matching map geometry: **none**.

The counts are based on `apps/web/src/infrastructure/geography/data/legacy-country-reference.json` and the `countries` object in `apps/web/public/maps/countries-110m.json`. This is an identifier-coverage statement only; it does not verify the underlying country facts or adjudicate boundaries.

## Map geometries without numeric identifiers

The following source geometries have no `id` field value, so the importer cannot form the numeric-ID join. They remain visible as non-selectable source geometries; no identifier or country record is inferred.

| Source geometry name | Reason not joined |
| --- | --- |
| N. Cyprus | The bundled source geometry has no numeric `id`. |
| Somaliland | The bundled source geometry has no numeric `id`. |
| Kosovo | The bundled source geometry has no numeric `id`. |

## Non-reciprocal neighbor references

The legacy import reports two one-way relationships within its 69-record subset:

- `ES → MA`: Spain's imported neighbor list contains Morocco; Morocco's imported list does not contain Spain.
- `DZ → MA`: Algeria's imported neighbor list contains Morocco; Morocco's imported list does not contain Algeria.

These are source-data diagnostics only. Neither reference has been changed, and this report makes no geographic or political judgment about the relationships.

## Provenance status

All 69 imported records remain marked unverified. This report does not supply missing sources, verification dates, identifiers, or corrections.
