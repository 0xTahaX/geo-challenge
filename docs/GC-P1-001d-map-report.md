# GC-P1-001d map inclusion report

## Draft rule and counts

Owner decision **[B]** is applied as the temporary exception to D-008: include every bundled map geometry with an ISO numeric identifier; exclude geometries without one. The Zod-validated inclusion list is `apps/web/src/infrastructure/geography/data/map-inclusion-list.json`, with `status: "draft"`.

- Total source geometries: **177**.
- Geometries with ISO numeric IDs in the DRAFT list: **174**.
- Rendered geometries: **174**.
- Selectable geometries: **174**.
- ID-bearing map geometries not in the 69-record legacy reference set, for owner review: **105** (names and IDs below).

The list is an exact numeric-ID set difference from the bundled topology. The render preparation function filters by membership in the set before creating features; excluded geometries cannot render or enter the map's pointer, keyboard, or selection paths. Country-record joins remain numeric-ID-only. No quiz engine currently consumes map features; the same prepared feature list is the map's selection boundary. The UN-source comparison and unmatched-UN-entry report requested conditionally for [A] do not apply because the owner selected [B].

## Excluded geometries

| Geometry name | ISO numeric ID | Reason                                  |
| ------------- | -------------- | --------------------------------------- |
| Kosovo        | —              | Bundled geometry has no ISO numeric ID. |
| N. Cyprus     | —              | Bundled geometry has no ISO numeric ID. |
| Somaliland    | —              | Bundled geometry has no ISO numeric ID. |

## ID-bearing map geometries absent from the 69-record legacy set

Names are the labels supplied by the bundled Natural Earth/world-atlas topology, sorted alphabetically. The ISO numeric IDs are included for owner review; this list makes no claim about political status or approval.

| Geometry name          | ISO numeric ID |
| ---------------------- | -------------- |
| Albania                | 008            |
| Antarctica             | 010            |
| Armenia                | 051            |
| Azerbaijan             | 031            |
| Bahamas                | 044            |
| Bangladesh             | 050            |
| Belarus                | 112            |
| Belgium                | 056            |
| Belize                 | 084            |
| Benin                  | 204            |
| Bhutan                 | 064            |
| Bolivia                | 068            |
| Bosnia and Herz.       | 070            |
| Botswana               | 072            |
| Brunei                 | 096            |
| Bulgaria               | 100            |
| Burkina Faso           | 854            |
| Burundi                | 108            |
| Cambodia               | 116            |
| Cameroon               | 120            |
| Central African Rep.   | 140            |
| Chad                   | 148            |
| Congo                  | 178            |
| Côte d'Ivoire          | 384            |
| Croatia                | 191            |
| Cyprus                 | 196            |
| Czechia                | 203            |
| Dem. Rep. Congo        | 180            |
| Denmark                | 208            |
| Djibouti               | 262            |
| Dominican Rep.         | 214            |
| El Salvador            | 222            |
| Eq. Guinea             | 226            |
| Eritrea                | 232            |
| Estonia                | 233            |
| eSwatini               | 748            |
| Falkland Is.           | 238            |
| Finland                | 246            |
| Fr. S. Antarctic Lands | 260            |
| Gabon                  | 266            |
| Gambia                 | 270            |
| Georgia                | 268            |
| Greenland              | 304            |
| Guinea                 | 324            |
| Guinea-Bissau          | 624            |
| Guyana                 | 328            |
| Haiti                  | 332            |
| Honduras               | 340            |
| Iceland                | 352            |
| Ireland                | 372            |
| Israel                 | 376            |
| Jordan                 | 400            |
| Kuwait                 | 414            |
| Kyrgyzstan             | 417            |
| Laos                   | 418            |
| Latvia                 | 428            |
| Lebanon                | 422            |
| Lesotho                | 426            |
| Liberia                | 430            |
| Lithuania              | 440            |
| Luxembourg             | 442            |
| Macedonia              | 807            |
| Malawi                 | 454            |
| Malaysia               | 458            |
| Mali                   | 466            |
| Mauritania             | 478            |
| Moldova                | 498            |
| Montenegro             | 499            |
| Mozambique             | 508            |
| Myanmar                | 104            |
| Namibia                | 516            |
| Netherlands            | 528            |
| New Caledonia          | 540            |
| Nicaragua              | 558            |
| Niger                  | 562            |
| North Korea            | 408            |
| Palestine              | 275            |
| Philippines            | 608            |
| Puerto Rico            | 630            |
| Qatar                  | 634            |
| Rwanda                 | 646            |
| S. Sudan               | 728            |
| Serbia                 | 688            |
| Sierra Leone           | 694            |
| Slovakia               | 703            |
| Slovenia               | 705            |
| Solomon Is.            | 090            |
| Somalia                | 706            |
| South Africa           | 710            |
| Sri Lanka              | 144            |
| Suriname               | 740            |
| Syria                  | 760            |
| Taiwan                 | 158            |
| Tajikistan             | 762            |
| Timor-Leste            | 626            |
| Togo                   | 768            |
| Trinidad and Tobago    | 780            |
| Turkmenistan           | 795            |
| Uganda                 | 800            |
| United Arab Emirates   | 784            |
| Vanuatu                | 548            |
| W. Sahara              | 732            |
| Yemen                  | 887            |
| Zambia                 | 894            |
| Zimbabwe               | 716            |

## Sources and changes

- Map geometry source retained as documented in `apps/web/public/maps/README.md`: vendored `world-atlas` 2.0.2 / Natural Earth 4.1.0 country topology. The list is mechanically derived from that local asset; the current policy uses the source geometry's numeric `id` field and does not infer IDs from names.
- Verification date: **2026-12-15**.
- No imported facts, neighbors, provenance, or legacy data were changed. The 69 imported records remain unverified; `ES→MA` and `DZ→MA` are untouched.
- The names and numeric IDs above are the only additional map geometries outside the 69-record legacy reference set. The three ID-less geometries are excluded and not selectable.
