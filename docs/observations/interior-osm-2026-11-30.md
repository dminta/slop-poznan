# Interior OSM buildings left blank: measured and dropped (2026-11-30)

The backlog item "Interior OSM buildings left blank" (184 ha of real OSM footprint rendering as bare deck because each
block's OSM share goes to the frontage first) was measured before any placement and then **dropped by the user**
(option C). No game code changed; the measurement tool `tools/audit-interior-osm.mjs` is kept.

## Method

`node --max-old-space-size=8192 tools/audit-interior-osm.mjs [--top 20] [--json out.json]` (about 4 s after the
build) builds the city headlessly as `tools/density-report.mjs` does, rasters every generated ground footprint on a
1 m grid (landmark sites grown by 3 m count as covered) and walks the 34,014 OSM buildings of at least 12 m² in
`tools/data/poz_buildings.json` (9.21 km²). Each building goes to the smallest curb island under its centroid and is
**blank** when at least 70 % of its cells have no generated footprint.

## Numbers (base 83d48b2)

| set | blocks | blank buildings | blank area |
| --- | ---: | ---: | ---: |
| outside `LEGACY_LAYOUT_DISTRICTS` | 776 | 14,456 | 274.8 ha |
| legacy districts | 402 | 3,262 | 77.9 ha |

Outside the legacy districts, buildings over 200 m² make up 183 ha; about 133 ha lie inside lots (not parks), 86 ha
outside any lot (property-line gaps) and 55 ha in park-heavy blocks. Largest blocks: 1519 Wola 13.0 ha, 1658 Ławica
10.7 ha, 1479 Ławica 8.5 ha, 326 Warszawskie-Pomet-Maltańskie 8.5 ha, 887 Rataje 5.1 ha. Of the backlog's examples,
607, 880, 831 and 1312 are legacy-district blocks; 293 Główna (13,333 m²), 399 Śródka (6,688 m²) and 503 Śródka
(5,399 m²) are not.

## Why it was dropped

The non-legacy blocks already generate about **118 %** of their OSM building share (697 ha generated vs 589 ha OSM;
slightly inflated by the 3 m landmark margin). Only 315 of 710 blocks are under their share, with a total deficit of
just **22.6 ha**. Adding every blank footprint would take these blocks to about 165 % of the real built share, adding
~14.5 k buildings (+28 % generic colliders). The blank interiors are where the generic layout spends its share
elsewhere (frontage), not a missing share, and an add-only pass cannot correct that without overbuilding; the user's
earlier density decisions ([central density](central-density-2026-11-08.md)) also argue against it. A deficit-capped
variant (≈ 22.6 ha in 315 blocks) was offered and not chosen.

Revisit only together with a layout change that moves the share from generated frontage to the real OSM footprints,
judged on maps against the current fabric, not on totals.
