# Geodata pipeline (tools/ → js/geodata.js)

## Map
- `tools/build-poznan.mjs`: entry point. It assembles and writes the `GEO` object (the current contract in [Output shape and consumers](#output-shape-and-consumers)), and places the water labels itself.
- `tools/merge-extent.mjs`: one-off, not part of the build. Merges a wider western Overpass fetch into the committed snapshots (old elements stay, new ones with `max lon ≤ 16.883` and reaching the new padded box are appended) and writes the compact `tools/data/poz_*.json`. Used for the 2026-11-08 west expansion; commit its output as input data.
- `tools/poz-base.mjs`: the frame (`toWorld`, `llAffine`, `DETAIL_BOX`) and the snapshot loader. Side-effect free apart from reading `GEO_DATA`.
- `tools/geo-util.mjs`: the pure geometry and raster helpers (`ringArea`, `bbox`, `rdp`/`rdpRing`, `pointInRing`, `centroid`, the `Raster` class, `scanRings` (even-odd scanline over several rings), `elemRings` (outer rings, or inner ones with `role = 'inner'`) for Overpass elements, and `labelComponents`/`traceComponents` for the land components). It has no inputs, no frame and no import-time work: helpers that project lon/lat take a `project(lon, lat)` function (`toWorld`). Keep city constants and file reads out of it.
- `poz-roads.mjs`, `poz-water.mjs`, `poz-extra.mjs`, `poz-blocks.mjs`, `poz-buildings.mjs`, `poz-canopies.mjs`,
  `poz-trees.mjs` do their work at import time, as top-level side effects, in that dependency order; `poz-roadgraph.mjs`
  exports `buildRoadGraph`, which the entry point calls. What each decides is under
  [Pipeline](#pipeline-toolsbuild-poznanmjs).
- The only active city pipeline is `build-poznan.mjs` and its `poz-*.mjs` modules. The original city pipeline lives in git history (commit `fc38ef6` and earlier). Historical design decisions are in the [archived port plan](archive/poznan-plan.md); remaining data work is in the [backlog](backlog.md).

## Regenerate
```
node --max-old-space-size=8192 tools/build-poznan.mjs            # writes js/geodata.js
node --max-old-space-size=8192 tools/build-poznan.mjs /tmp/x.js  # writes elsewhere (diff before replacing)
GEO_DATA=/some/dir node ... tools/build-poznan.mjs                # read inputs from another directory (default tools/data/)
```
- The run takes about 55 s with the full west expansion, the OSM tree snapshot and the fallback lots pass (most of it
  the block outlines, lots and frames; the building and industry pass, snapshot load included, logs ≈ 1 s; the extra
  raw-lot raster for fallback lots adds ≈ 0.3 s), with a peak RSS of ≈ 2.11 GB (`/usr/bin/time -l`, 2026-11-08; Etap 1
  took 36–42 s and 1.43 GB; the old 8.2 × 5.7 km box took 29 s and 1.27 GB, the 6.1 × 3.7 km box 14 s and 0.81 GB).
  Keep the 8 GB heap flag that the header usage line and `tests/geodata.test.mjs` pass, because the 1 m rasters and the
  EDTs are large.
- The output is deterministic. A rebuild from the committed `tools/data` reproduces the committed `js/geodata.js` byte for byte (verified for the west-expansion output on 2026-11-08). After any change to tools/, build to a temporary path and `cmp` it against the committed file: an unexpected diff means a behaviour change.
- `tests/geodata.test.mjs` compares its fresh offline build byte for byte with the committed file, including the
  deterministic header. It also checks the exact 58 landmark names and validates their placement and footprints,
  so a missing site cannot pass through the map tests unnoticed.
- `js/geodata.js` is GENERATED: its header says "do not edit by hand", and its single JSON line is about 4.6 MB. To change any geodata value, change the tools or the inputs and rebuild. Commit the regenerated file together with the tool change.
- Read the build's `[geodata]` log lines (counts, the frame, the per-key KB at the end). They are the quickest sanity check after a change.
- Inspect the output with `head -c 1500 js/geodata.js`, or `import('./js/geodata.js')` in node. Never read the whole file.

## World frame (the whole sim uses it)
- 1 unit = 1 m. y is up. **x = east, z = south (north = −z)**. Heading 0 faces +z (south). The axes are not turned (`GEO.frame.bearingDeg` = 0): Poznań has no single street grid, so almost every block carries frontage frames.
- The origin is fixed at the Ratusz on Stary Rynek, **52.40856 N, 16.93401 E**, not derived from a data node.
- The projection is a local tangent plane at that point (`poz-base.mjs`): KX ≈ 67.97 km/°, KY ≈ 111.27 km/° at 52.4°.
- `GEO.frame.ll` is `toWorld` as affine coefficients `[a, b, c, d, e, f]`: **x = a·lon + b·lat + c, z = d·lon + e·lat + f** (emitted unrounded). `city-config.js` `LL(lon, lat)` reads it, so hand-placed lon/lat (outskirts zones, camera targets) follows the frame on every rebuild.
- `GEO.frame.detailBox` = `[x0, x1, z0, z1]` is the detailed core (west edge extended on 2026-11-08 to King Cross Marcelin, Business Garden and the Ławica aerodrome: 52.383–52.434 N, 16.800–17.000 E, x −9120…4491, z −2831…2844, ≈ 13.6 × 5.7 km = 77.2 km²; the Etap 1 box was 52.383–52.434 N, 16.85686–17.000 E, 9.7 × 5.7 km = 55.3 km²; the 2026-10-28 box was 16.880–17.000 E, 8.2 × 5.7 km = 46 km²; it was 52.392–52.425 N, 16.895–16.985 E, 6.1 × 3.7 km). Blocks, roads, the road graph and `land` exist only inside it; `outskirts` covers the rest of the city out to the admin boundary. The runtime's `CITY_BOUNDS` is this box.
- Rings and polylines are flat `[x0, z0, x1, z1, ...]` arrays, rounded to 0.1 m. Outer rings have a negative shoelace area in (x, z); hole rings are positive.

## Output shape and consumers
- `GEO` has these keys: `version` (2), `frame{bearingDeg, origin, lat0, lon0, units, strip, sidewalk, detailBox, ll}`, `land`, `landHoles`, `water`, `outskirts`, `outskirtsHoles`, `districts`, `labels`, `roads`, `roadGraph`, `rail`, `levelCrossings`, `tramRoutes`, `tramStops`, `plazas`, `pedestrianWays`, `blocks`, `blockStats`, `blockFootprints`, `blockParkBuildings`, `blockAnchors`, `blockObjects`, `blockFallbackLots`, `industry`, `canopies`, `aeroway`, `trees`, `parks`, `landmarks`, `landuse`. The positional tuple layouts of `roads`, `roadGraph.links`, `blocks`, `blockStats`, `blockFootprints`, `blockParkBuildings`, `blockAnchors`, `blockObjects` and `blockFallbackLots` and the `industry` object layout are documented in comments next to the `GEO` literal in `build-poznan.mjs`. Keep those comments in sync when you change a layout. `GEO.pedestrianWays` is an array of `{ name, w, pts }` linear `highway=pedestrian` streets (Wrocławska, Półwiejska, the Stary Rynek lanes): `w` is the corridor width, the centreline ± `w/2`; they are not drivable, so they are absent from `roadGraph`. `GEO.aeroway` is an array of `{ kind, ring, line?, h? }` records (`kind`: `runway`, `taxiway`, `apron`, `terminal`, `helipad`; `ring` a flat negative-winding outline; `line` the original centreline of a width-tagged runway/taxiway; `h` the terminal height, at least 8 m). `GEO.canopies` is an array of objects `{ x0, x1, z0, z1, h, clearance, kind, cx, cz, w, d, ang, area, columns, pts? }`: the axis-aligned bounds, the oriented rectangle (long side `w`, `ang` in radians from +x towards +z), the roof top `h` and underside `clearance`, the OSM ring `area`, the flat world `[x, z, ...]` column posts, and an optional unclosed world `[x, z, ...]` polygon `pts` when the bounding rectangle overbuilds its OSM ring by more than 5 % while all surviving columns remain inside the ring. `kind` is `platform`, `tram`, `fuel`, `market`, `shelter` or `roof`. `GEO.trees` is a flat `[x, z, species, height, ...]` array (0.1 m positions; species -1 untagged/other, 0 lime, 1 Norway maple, 2 horse chestnut, 3 black locust; height in metres, 0 when untagged): one entry per `natural=tree` node inside the detail box, after dropping duplicate positions under 0.5 m. `city-config.js` exposes it as `OSM_TREES` `[{ x, z, species, height }]`, and `street-details.js` plants those points before the procedural rows. `GEO.parks` is an array of `{ name, cat, area_m2, rings }`; the three Teatr Polski lawn records add `teatr: true`. `GEO.landuse` is `{ allotments, garages, construction, meadow, farmland, brownfield, quarry, plant_nursery, village_green, orchard, farmyard }`, each a list of patches `[ang, ring, hole, ...]` (flat `[x, z, ...]` rings, `ang` the outline's dominant direction in radians within ±π/4): blank block land with that OSM landuse, 6.6 m or more inside the kerb, outside park outer rings, plazas, water (grown 2 m) and landmark sites grown 3 m; `js/landuse.js` lays ground and props on them.
- `js/city-config.js` is the main consumer. It turns `GEO` into `{x, z}` rings and named exports: `LAND_RINGS`/`LAND_HOLES`, `WATER`, `OUTSKIRTS`/`OUTSKIRTS_HOLES`, `RAIL`, `PLAZAS`, `PEDESTRIAN_WAYS`, `DISTRICTS` (`districtAt`), `BRIDGES` (the bridge-flagged graph links chained per name), `SIGNAL_SITES` (from `roadGraph.signals`, with each junction's arms), `roadClearance` (distance outside the road graph's runs, for street furniture) and `pedestrianClearance` (the same for linear pedestrian streets, which the road graph does not carry), `ROADS`, `BLOCKS` (each with `built`, `levels`, `buildings` and `program` from `GEO.blockStats`, `parkFootprints` from `GEO.blockFootprints` and `GEO.blockParkBuildings`, `anchors` from `GEO.blockAnchors`, and `objects`/`fallbackLots` from `GEO.blockObjects`/`GEO.blockFallbackLots`), `LANDMARK_SITES`, and the land raster behind `isLand`/`isWater`/`distToWater`/`clampToLand` (2 m cells; bridge decks count as land). The raster is 6,806 × 2,838 = 19.3 M cells over the 13.6 × 5.7 km detail box; `city-config.js` builds it at import with the scanline land fill, the bridge capsules and a two-pass chamfer distance, skipping 32-cell blocks more than 127 cells from water (the skipped cells can only round to the 255 m cap), ~0.24 s before and ~0.05 s after the 2026-11-12 change (Node, one thread; the browser import is shorter). It keeps only the two `Uint8Array`s (`LAND_CODE`, `LAND_DIST`). Prefer those exports in runtime code. A few modules read `GEO` directly:
  - `road-network.js`: `roadGraph`
  - `city-grid.js`, `buildings.js`, `city-map.js`: `parks`, `plazas`, `frame`
  - `city-map.js`: `labels` (area names, placed by `kind`)
  - `canopies.js`: `canopies`
  - `landuse.js`: `landuse`, `trees` (to keep 2.5 m off mapped trees), `canopies` and `industry` (kept clear) and, through `city-config.js`, `landmarks`
  - `tram-infra.js`: `rail` (for `oneway`, which `RAIL` drops) and `tramStops`
  - `trams.js`: `rail` (with each tram chain's `routes`), `tramStops` and `tramRoutes`
- When you add, rename or re-layout a `GEO` key, update every consumer of it, plus the `GEO` stubs in `tests/city-map.test.cjs` if `city-map.js` reads it.
- `GEO.landmarks` is keyed by a curated name (`Ratusz`, `Katedra`, `Bałtyk`, …; `poz-extra.mjs`), each `{x, z, w, d, h, area, ring, ang}` (Piotrowo additionally retains `holes` and `map: false`). `ang` (radians, the turn of a frontage frame's θ and three.js `rotation.y`) is the outline's principal axis: `w` and `d` are the extents along the turned axes, and `fitToSite` turns the model and its colliders by it (see [`world.md`](world.md)). `h` uses a curated height first, then OSM `height` only when it is at least max(6 m, `building:levels` × 3.4 m), then the storeys × 3.4 m, or the placeholder when none is usable. Tiny or implausible OSM heights are rejected. Runtime code looks entries up by name (`LANDMARK_SITES['Ratusz']`), so a dropped match silently drops the landmark: `fitToSite` returns early on a missing site.

## Data sources and licensing (tools/data/)
- Fetched inputs are OpenStreetMap via Overpass, © OpenStreetMap contributors, **ODbL**: each snapshot has a matching `q_poz_*.overpassql`. `poz_places.json` is the hand-written label supplement described below; it has no Overpass query. Extents, dates and schemas are in the next section.
- The output header and README.md carry the attribution. Keep it whenever you add a source, and add the new source's licence there too (GUGiK and ZTM terms if their data is used; see the [remaining data work](backlog.md)).

## Refreshing an OSM source
```
tools/overpass.sh tools/data/poz_landmarks.json tools/data/q_poz_landmarks.overpassql [tries=12]
```
- The script tries three Overpass endpoints per round and sleeps `i*4` s between attempts. It writes to an adjacent temp file and renames it over the output **only** when the response is HTTP 200, curl succeeded, the JSON parses, `elements` is an array and there is no `remark`. Overpass reports timeouts as a 200 response with a `remark`. Any failure leaves the old data untouched and exits 1.
- After a refresh, rebuild and review the diff of `js/geodata.js` and the build log counts (landmarks, blocks, graph links, signals).
- To add a landmark footprint, add its exact OSM name to `q_poz_landmarks.overpassql` (ways and relations) and its curated entry to `poz-extra.mjs`, then refetch and rebuild. For the runtime side, see [`world.md`](world.md).
- The 11 historic landmark elements added on 2026-11-05, the 4 Stary Rynek central-block ways added on 2026-11-25
  (`way/30611685` Waga Miejska, `way/262848267` Odwach, `way/35273660` Wielkopolskie Muzeum Wojskowe, `way/35273661`
  Galeria Miejska Arsenał), `way/45838061` (Kościół pw. Najświętszego Zbawiciela, added 2026-11-25), `way/110367675`
  (Kościół pw. Świętego Marcina, added 2026-11-26), `way/118031186` (Nowa Synagoga, added 2026-11-26),
  `way/34239935` (Collegium Novum, added 2026-11-26), `way/129682750` (Bazylika Świętego Józefa Oblubieńca
  Najświętszej Maryi Panny, added 2026-11-26), `way/442010243` (Pałac Arcybiskupi, added 2026-11-26),
  `way/50350284` (Psałteria, added 2026-11-26), `way/279682863` (Hala Arena, added 2026-11-26),
  `way/35270118` (Palmiarnia Poznańska, added 2026-11-27), `way/751066249`, `way/751066248`, `way/129761676`,
  `way/751066250`, `way/751066251` (Domy Towarowe Alfa, added 2026-11-27, merged into one combined `'Alfa'` landmark
  ring in `poz-extra.mjs`), `way/129450547` (Kościół pw. Świętej Małgorzaty Panny Męczennicy, added 2026-11-27),
  `way/104784424` (Kościół pw. Świętego Jana Jerozolimskiego za Murami, added 2026-11-27), `way/158699450`
  (Termy Maltańskie, ul. Termalna 1, added 2026-11-28), and `way/107957751` (Kościół pw. Wszystkich Świętych,
  ul. Grobla 1 / Mostowa 1, added 2026-11-28) and `way/164921869` (Kościół pw. Matki Boskiej Bolesnej,
  ul. Głogowska 97, added 2026-11-28) were copied
  into `tools/data/poz_landmarks.json` from the committed `poz_buildings.json` snapshot (identical geometry and tags)
  rather than refetching via Overpass, keeping the core OSM snapshot frozen and reproducible offline.
- The build logs `WARNING landmark query name "…" matches nothing` for every name in the query's `["name"~…]` / `["name"=…]` filters that no snapshot element carries: an OSM rename otherwise drops the landmark silently. Unnamed footprints (Domki Budnicze, Bałtyk) are fetched by id or by another tag.

## Piotrowo campus snapshot (2026-11-12)

All OSM caches are © OpenStreetMap contributors, ODbL. The unchanged `poz_piotrowo.json` contains the expanded
ways/member geometries for lecture centre relation 9084535, library relation 9084537 and sports hall way 497154325,
fetched from `https://api.openstreetmap.org/api/0.6/{type}/{id}/full.json` on 2026-11-12. The equivalent query is
`q_poz_piotrowo.overpassql`. Their generated landmark sites retain courtyard `holes` and `map: false`.

`poz_piotrowo_campus.json` caches expanded relation 7304499 from the same API/date. Chain its outer members:
they form **three** separate university areas, not four polygons or one bounding rectangle. `poz-piotrowo.mjs`
selects buildings by footprint-centre membership from the existing `poz_buildings.json`, excluding relation member
ways, roofs and the three existing landmarks. It emits 42 additional masses under `GEO.piotrowo`, keeping their
concave outlines and holes. This does not refresh city-wide snapshots or alter block statistics. It also selects
fully contained grass/outdoor-pitch ways from `poz_piotrowo_grounds.json`, a subset of the OSM API map response
`map.json?bbox=16.946,52.4005,16.9548,52.4065` fetched on the same date. No raw node duplication is needed at runtime.

Height evidence is cached as roof/ground difference statistics in `poz_piotrowo_heights.json` (GUGiK, fetched
2026-11-12). Sources are the public WCS services
[DSM](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMPT/GRID1/WCS/DigitalSurfaceModel) and
[DTM](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/GRID1/WCS/DigitalTerrainModel).
Both requests use `SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&FORMAT=image/x-aaigrid`, coverage IDs
`DSM_PL-KRON86-NH` / `DTM_PL-KRON86-NH`, `SUBSETTINGCRS=http://www.opengis.net/def/crs/EPSG/0/4326`,
`SUBSET=y(52.3995,52.4075)&SUBSET=x(16.9465,16.9545)`; DSM adds `SCALEFACTOR=0.25` to complete the transfer.
The resulting grids are 256×436 (DSM) and 513×874 (DTM); nearest-cell DSM minus DTM is sampled on a 2 m world grid
inside each footprint, excluding patios. Percentiles describe roof/plant/tree mixtures, not surveyed eaves.
WCS does not provide acquisition dates; chemistry, A30 and the new rectorate have mostly ground-height samples,
so this coverage plainly predates them. Do not interpret their near-zero differences as building heights.

| Building | Model height | Basis and limitation |
| --- | --- | --- |
| Lecture centre | main roof 10 m, drum 17.7 m | DSM median 9.52, p90 17.58, p95 17.66 m; rounded architectural masses, about ±1–2 m |
| Library | 14.8 m | DSM p90 14.77 m; median 13.63; tree/plant maximum rejected; about ±1–2 m |
| A1 / A3 towers | 35.5 m | DSM p90 35.70 / 35.69 m, rounded to 0.5 m; roof/plant mix, about ±1–2 m |
| A1a connector | 7.7 m | [PP tender, PDF p.8](https://info.put.poznan.pl/sites/default/files/zamowienia/4079/siwz/Specyfikacja%20Istostnych%20Warunk%C3%B3w%20Zam%C3%B3wienia%20%C5%81%C4%85cznik_Dachy.pdf), from ground-floor finished floor |
| Chemistry A28 | 18 m | 2024-09-17 NMPT−NMT p90 17.95 m, rounded to 0.5 m; roof/plant mix, about ±1–2 m |
| Sports hall A29 | 12 m | 2024-09-17 NMPT−NMT p90 12.15 m, rounded to 0.5 m; sloping ground, about ±1–2 m |
| A30 | 12 m | [PP tender §2.5, PDF p.7](https://info.put.poznan.pl/sites/default/files/zamowienia/4020/siwz/Specyfikacja%20Istotnych%20Warunk%C3%B3w%20Zam%C3%B3wienia%20WAIWIZ.pdf): 11.80 m above-ground part, rounded to 0.5 m |
| New rectorate | 16.5 m | [PP PFU 06AR §3.2, PDF p.11](https://info.put.poznan.pl/sites/default/files/zamowienia/4668/komunikaty/RPP-PFU%2006AR-Architektura_26.05.2023.pdf): 16.31 m above-ground part, rounded to 0.5 m; design dimension |
| Other older buildings | cached p90 rounded to 0.5 m | at least 10 interior samples; small/missing modern objects retain OSM height/levels or 6 m placeholder |

The **2026-11-13 height follow-up** uses `poz_piotrowo_modern_heights.json` for these four replacements; the
historical cache remains unchanged. The GUGiK NMPT and NMT WFS sheet indexes identify the same
**2024-09-17** laser campaign, sheet **N-33-130-D-d-2-1**, in PL-EVRF2007-NH / EPSG:2180:
[NMPT, 0.5 m cells](https://opendata.geoportal.gov.pl/NumDaneWys/NMPT/80271/80271_1539191_N-33-130-D-d-2-1.asc)
and [NMT, 1 m cells](https://opendata.geoportal.gov.pl/NumDaneWys/NMT/80272/80272_1539297_N-33-130-D-d-2-1.asc).
No 2025/2026 NMPT or LiDAR sheet intersects the campus in the queried indexes. The WCS's other coverage,
`DSM_PL-EVRF2007-NH`, has no acquisition metadata, so the dated original sheets take precedence.

| Building / OSM way | Samples | 2024 median / p90 / p95, m | Use |
| --- | --- | --- | --- |
| A28 / 300946610 | 1,225 | 16.39 / 17.95 / 18.53 | p90 rounded to 18 m |
| A29 / 497154325 | 903 | 10.37 / 12.15 / 12.36 | p90 rounded to 12 m |
| A30 / 536004095 | 1,228 | 14.21 / 16.58 / 17.12 | diagnostic only; documented above-ground part |
| Rectorate / 1330185469 | 338 | 16.71 / 17.77 / 18.04 | diagnostic only; construction-era survey |

Samples use a global even-metre world lattice, nearest source cells and linear percentiles within each cached OSM
outline, excluding mapped holes and NoData. These four ways have no mapped holes. A30's physical atrium is absent
from its OSM polygon, so its lower returns remain in the diagnostic statistics. No footprint is changed here.
A30 ground spans 58.59–63.58 m, while median roof elevation is 75.34 m. The national
[LoD1 2024 Poznań archive](https://opendata.geoportal.gov.pl/InneDane/Budynki3D/LOD1/2024/30/3064.zip)
(24.5 MB; GUGiK, CC BY 4.0) gives A30 `measuredHeight=16.70` m above minimum terrain, and A29 12.78 m.
Those minimum-ground heights differ from the pointwise nDSM and the above-ground architectural dimension.
A30's 11.80 m is also repeated in the university's
[2020 completion magazine](https://info.put.poznan.pl/sites/default/files/GP_11_12_2020_1_0.pdf).
Use that documented above-ground mass on the simulation's flat terrain, without adding the lower slope exposure
or rooftop equipment to every wall. The rectorate's PFU distinguishes 16.31 m above ground from **20.61 m measured
from foundations**, with four above-ground floors and one underground. Its 2024 construction-stage raster cannot
establish the finished roof; a post-completion survey would provide stronger confirmation.

The [GEOPOZ city model](https://sip.poznan.pl/model3d/) exposes LoD1/LoD2 tiles and roof/ground attributes, but
metadata position links did not reliably match these footprints, so they were not used for calibration. GUGiK's
current county index returned LoD1 2024 but no Poznań LoD2 download; A28 and rectorate had no strict footprint-centre
match in that LoD1 sheet. Four-way-only OSM API requests returned 429; Overpass alternatives returned 406/403.
The cached 4/3/3/4 storey tags remain unchanged and are no longer the height basis for these four buildings.
Source responses, calculations and failures are recorded in the task evidence; compact statistics, URLs and
per-building decisions are retained in the modern-height cache. GUGiK PZGiK elevation data is freely reusable;
only derived height statistics are shipped, not raster or CityGML geometry.

The connector document calls the towers nine-storey while OSM records ten above-ground levels. The raster-derived
roof height avoids choosing a storey conversion to resolve that counting convention. The lecture drum/overhang
and tower/chemistry facades were also checked against [A23](https://www.put.poznan.pl/node/16955),
[A1](https://www.put.poznan.pl/node/16956) and [A28](https://www.put.poznan.pl/node/16952) university photos.
Images are references, not shipped assets. Historical DSM can include trees and plant; small ancillary masses
are deliberately schematic. Tennis halls now keep those unchanged upper-percentile heights as barrel-vault ridges.

The 2026-11-13 detail pass retains `sport` and `surface` on campus pitch records. No pitch tags are assumed:

| OSM way | Sport / surface | Mapped long × short span | Painted long × short span |
| --- | --- | --- | --- |
| 129462954 | soccer / artificial_turf | 41.13 × 19.59 m | 25.61 × 16.59 m |
| 129462957 | basketball / rubber | 31.59 × 19.50 m | 28 × 15 m |
| 497629138 | beachvolleyball / sand | 35.54 × 17.05 m | 16 × 8 m |
| 497629147 | tennis / clay | 35.16 × 17.07 m | 23.77 × 10.97 m |
| 497629168 | soccer;field_hockey / carpet | 97.68 × 61.13 m | football 89.77 × 58.13 m; hockey 91.4 × 55 m |

Spans use the longest mapped edge as the longitudinal axis; outlines remain unchanged. Paint layouts are inferred,
not surveyed existing paint. Each sport uses one centred court, with a 1.5 m minimum surface margin and uniform
`min(1, (length - 3) / standardLength, (width - 3) / standardWidth)` scaling. Football's 105 × 68 m reference is a
chosen conventional size within [IFAB Law 1](https://www.theifab.com/laws/latest/the-field-of-play/), with its
16.5/5.5 m areas and 9.15 m circles. Other sources are
[ITF court dimensions](https://www.itftennis.com/media/7221/2024-rules-of-tennis-english.pdf),
[FIBA rules](https://about.fiba.basketball/en/our-sport/official-basketball-rules),
[FIVB beach rules](https://www.fivb.com/wp-content/uploads/2025/02/FIVB-BeachVolleyball_Rules2025_2028-EN-v01.pdf)
and [FIH field specifications](https://www.fih.hockey/static-assets/pdf/fih-Rules-of-hockey-2026-final.pdf).
Rubber is rendered muted red, clay terracotta, sand beige, artificial turf/carpet green; tags identify materials,
not precise colours. The two sports on way 497629168 use white football and ochre hockey paint; this colour split
is a readability choice, not an observed line-colour claim.

| Tennis way | Mapped length × span | Ridge (unchanged) | DSM median / p90 / p95 |
| --- | --- | --- | --- |
| 497629139, Kort 4 | 36.04 × 18.22 m | 8 m | 5.12 / 7.94 / 8.09 m |
| 497629140, Kort 2 | 36.12 × 16.87 m | 7.5 m | 5.39 / 7.73 / 7.93 m |
| 497629141, Kort 1 | 36.07 × 18.31 m | 8 m | 5.00 / 7.89 / 8.04 m |
| 497629148, Kort 3 | 36.12 × 17.32 m | 8 m | 4.89 / 7.84 / 7.97 m |

A 2.2 m low side wall is an estimate from typical arched tennis enclosure clearance, not a DSM eave measurement.
The 32-strip elliptical cross-section is an architectural approximation; the coarse mixed roof raster cannot
recover the exact arch. Its ridge runs along the mapped long axis; the roof is clipped to the original footprint.

`poz_piotrowo_forecourt.json` adds only expanded OSM way 183746311, fetched 2026-11-13 from the public OSM API.
Its `highway=footway`, `surface=concrete:plates` closed circular path is a **walkway centreline**, not the plaza's
outer edge: its bounding-circle centre is `(1092, 551.7)`, radius 20.35 m. The
[university A23 gallery](https://www.put.poznan.pl/node/16955), specifically
[the 2018 aerial](https://www.put.poznan.pl/sites/default/files/2024-07/36_PP_dron_05_2018_%20%285%20of%2024%29.jpg),
shows a central lawn, pale inner coping, dark inset paving band and a pale outer edge. Scaling their photo ratios
against the mapped circle gives estimated 13.5 m lawn / 28.3 m paving radii, inner coping to 14 m and a 22.4–23 m
dark band. Two-metre paving joints and 1.5 cm edging relief are visual estimates. No height survey supports a
raised terrace or retaining wall; only shallow walkable edging is modelled, with no added furniture. The cache
stores original OSM metadata and projected runtime data remains generated by `build-poznan.mjs`.
All generated keys outside `GEO.piotrowo`, and its building heights/outlines/boundary membership, stay identical.

Computing **is present on Piotrowo**: OSM nodes 6669968296 (Instytut Informatyki) and 6952140092 (ECBiG) are inside
the BT/CW complex, Piotrowo 2. The [PP computing contact page](https://www.cs.put.poznan.pl/ksiek/contact.html)
corroborates BT/CW offices. A25 at [Polanka 3](https://www.put.poznan.pl/sites/default/files/2022-03/Deklaracja%20dost%C4%99pno%C5%9Bci%20architektonicznej_A25.pdf)
is outside scope; the library/lecture model also represents the campus computing use, without adding UI entries.

## Poznań snapshots (tools/data/poz_*.json)
Inputs for the Poznań pipeline, OSM via Overpass, **ODbL**. The core snapshots were refetched for the larger
detail box on 2026-10-28 18:40–18:51 CET (OSM base 2026-10-28T17:40–17:49Z), one query at a time, with
`bash tools/overpass.sh tools/data/poz_<name>.json tools/data/q_poz_<name>.overpassql`; the three overpass-api.de
endpoints answered (502s on some tries), no other instance was needed. For the 2026-11-08 west expansion, only the
western strip was fetched (OSM base 2026-11-08T17:54Z) and merged into the committed snapshots with
`tools/merge-extent.mjs`, so the core stayed frozen. Inside the old padded box OSM had not changed since the
2026-10-25/27 fetches (no tag change on any road, rail, tram route, building or signal there).
- **Detail box D3**: 52.383–52.434 N, 16.800–17.000 E. **Padded box**: 52.377–52.437 N, 16.795–17.005 E (≈ 250–330 m
  on each side), selecting whole ways that intersect it, so features crossing the D3 edge are complete. (Etap 1
  reached 16.85686 E / padded 16.852 E. Before the 2026-11-08 west expansion: D3 16.880–17.000 E, padded 16.875–17.005 E.
  Before Phase 13.2: D3 52.392–52.425 N, 16.895–16.985 E, padded 52.389–52.428 N, 16.890–16.990 E.)
- **City**: the Poznań admin_level=8 boundary, relation **165941** (Overpass `area(id:3600165941)`). Area filters return
  elements that are at least partly inside, with full geometry.

| file | query | extent | elements | size |
|---|---|---|---|---|
| `poz_roads.json` | `q_poz_roads.overpassql` | padded box | 12,710 (12,679 ways, 31 relations) | 8.2 MB |
| `poz_signals.json` | `q_poz_signals.overpassql` | padded box | 8,397 nodes | 1.3 MB |
| `poz_rail.json` | `q_poz_rail.overpassql` | padded box | 1,660 (1,649 ways, 11 relations) | 1.9 MB |
| `poz_tram_routes.json` | `q_poz_tram_routes.overpassql` | padded box | 46 `route=tram` relations (members only) | 0.2 MB |
| `poz_water.json` | `q_poz_water.overpassql` | city | 1,571 (1,543 ways, 28 relations) | 2.4 MB |
| `poz_parks.json` | `q_poz_parks.overpassql` | city + padded box | 8,345 (8,181 ways, 164 relations) | 11 MB |
| `poz_landmarks.json` | `q_poz_landmarks.overpassql` | D3 | 70 (61 ways, 8 relations, 1 node) | 0.2 MB |
| `poz_admin.json` | `q_poz_admin.overpassql` | city | 344 (148 relations, 26 ways, 170 nodes) | 2.1 MB |
| `poz_buildings.json` | `q_poz_buildings.overpassql` | padded box | 43,344 (43,161 ways, 183 relations) | 24 MB |
| `poz_industry.json` | `q_poz_industry.overpassql` | padded box | 476 (473 ways, 3 relations): substations, storage tanks, works, chimneys, silos and plants | 0.3 MB |
| `poz_aeroway.json` | `q_poz_aeroway.overpassql` | padded box (west) | 147 ways: 1 runway, 83 taxiways, 22 aprons, 7 terminals, 3 helipads, the aerodrome outline and 30 parking positions | 0.1 MB |
| `poz_trees.json` | `q_poz_trees.overpassql` | padded box | 40,957 `natural=tree` nodes (OSM base 2026-08-25T05:55Z) | 13.5 MB |
| `poz_landuse.json` | `q_poz_landuse.overpassql` | city | 1,772 (ways and relations): allotments 184, garages 56, construction 145, farmland 467, meadow 386, greenfield 31, brownfield 24, farmyard 69, orchard 18, plant_nursery 18, landfill 6, quarry 5, vineyard 2, village_green 39, flowerbed 322 (fetched 2026-11-30) | 3.0 MB |

The 2026-11-08 west expansion fetched the new padded strip and merged it into these committed snapshots; the file sizes
are the compact `JSON.stringify` output of `tools/merge-extent.mjs`, not the raw Overpass pretty print.
`q_poz_landmarks.overpassql` carries the Etap 2 D3 (16.800 E) but `poz_landmarks.json` was not refetched: none of its
49 named sites (52 total including Piotrowo) lies west of 16.85686 E, so the landmark snapshot stays frozen. It carries
`man_made=cooling_tower|chimney|storage_tank|silo|works` and `power=plant|substation`. Only one chimney and no cooling
tower fall inside the detail box (Karolin's two cooling towers
and 204 m chimney are outside it and already in `js/satellite-sites.js`); EC Garbary's towers are a curated runtime fallback.
- Schema (`out body geom`): ways carry `bounds`, `nodes` (ids) **and** `geometry` (`[{lat, lon}]`, same length and
  order). Relations carry `bounds` and `members`: way members have `geometry`, node members have `lat`/`lon`, relation
  members (e.g. `subarea`) have neither. Multipolygon outers are split across member ways and must be chained.
  `poz_landmarks.json` ways use `out tags geom` (no `nodes`); its relations use `body` because `tags` drops `members`.
  `poz_trees.json` contains nodes only: `lat`, `lon` and tags (`species`, `genus`, `height`, `circumference`,
  `diameter_crown`, ...). The snapshot was fetched from `overpass.openstreetmap.fr` because the three usual endpoints
  timed out; `tools/overpass.sh` still works unchanged when one of its endpoints answers.
- Roads drop `footway|path|cycleway|steps|track|bridleway|proposed|construction|…` and `service=driveway|parking_aisle|
  drive-through`. Of `area:highway` only `=pedestrian` is kept: the other ~5,500 outlines (sidewalks, islands, lane
  surfaces) were two thirds of a 23.5 MB first fetch. Plazas come from `highway=pedestrian` areas/multipolygons,
  `area:highway=pedestrian` and `place=square` (Stary Rynek is way 8452544, Plac Wolności 634296533, Plac Kolegiacki
  relation 14445791).
- Rail and tram routes (refetched 2026-10-27, OSM base 20:06Z, and with the rest on 2026-10-28): besides `railway=tram|rail|light_rail`, the rail query
  takes every `railway=disused|razed|construction|abandoned` way that is a member of a `route=tram` relation, and
  `poz-roads.mjs` treats those as tram track. A line closed for rebuilding is retagged that way in OSM (plain
  `railway=disused` or `razed`, no `disused:railway=tram`) but stays in its route relations. In the 2026 data this is
  the whole Ostrów Tumski line (Pl. Wielkopolski – Małe Garbary – Most Chrobrego (razed) – Katedra – Most Mieszka I –
  Rondo Śródka), the Most Teatralny tracks (`construction`) and the Fredry curve: 59 ways (60 over the larger box), which `railway=tram` alone
  dropped. The old snapshot was not stale; its tram ways match the live data. Closed track that no route uses (depot
  yards at Stare Zoo, the Pl. Wielkopolski siding, the Ratajczaka line under construction) stays out.
  `poz_tram_routes.json` holds the relations (PTv2, one per direction; `ref`, `from`, `to`, `name`, ordered way and
  stop members).
- Tram line routes (`GEO.tramRoutes`, `poz-roads.mjs`): the PTv2 relations of the day lines (ref 1–99; not the heritage
  lines 0 and H, the night lines 2xx or the two unversioned line 17 diversion variants), one `{ ref, from, to }` per
  direction, sorted by number and terminus; routes with no track in the box are dropped. Each tram `rail` entry
  carries `routes`, the indices of the routes whose member ways make up at least half its length (`ROUTE_SHARE`: a
  chain is not cut where a dropped tunnel track leaves it). Current output (13.6 × 5.7 km box, Etap 2): 38 routes of 20 lines, 126.6 of 133.2 km of tram track on a route. The
  Etap 1 9.7 × 5.7 km box had 123.9 of 129.6 km; the pre-expansion 8.2 × 5.7 km box had 121.7 of 127.4 km on 479 of 642
  tram chains. Most of the rest is the Głogowska depot yard; Most Chrobrego carries 7, 8 and 17. (6.1 × 3.7 km box: 36
  routes of 19 lines, 76.5 of 76.9 km.)
- `TRAM_ROUTE_EXTENSIONS` in `poz-roads.mjs` completes six existing OSM ways missing from the relations. Rules
  anchor to an adjacent member way, before `ROUTE_SHARE` and chain assignment; raw snapshots stay unchanged.
  Ogrody's `495295031 → 100278290 → 495295027` serves the departure stop of lines 2/7/8/18 (avoiding the
  `service=siding` bypass). At Zawady, relation 4763597 boards on the inner track (`2689845386`, end of way
  `73491169`); the sim has no platform room there (0.44 m gap before the join), so
  `16403985 → 365385517 → 133882284 → 335763489 → 87781251` routes line 5 to depart from the outer `ZAWA42`
  platform instead. Turning tracks retain the arrival route until the first member
  of the return relation, where runtime `turnRoute` changes direction while keeping the line number. At Starołęka,
  `1533059210` extends the routes using `977970537` south across the map boundary; `1533059211` extends the return
  routes using `151435174`. That closes the gap for lines 7/12/13 starting 126 m inside the box. Missing extension
  geometry fails the build explicitly. This adds 13 way memberships and routes six previously unassigned chains
  (1,055.9 m); every other generated value, including track geometry and route metadata, is unchanged.
- Track chains (`GEO.rail`) end at every node where more than two track pieces end, whatever their chaining key
  (`street`, `oneway`, `tracks`). Before 2026-10-28 a switch whose branch had another key (a street track leaving an
  off-street one, a two-way stub off a one-way line) was chained through, so the branch met the other chain mid-way
  and the runtime graph had no junction there: 249 tram chains then, 367 after (645 tram and 527 mainline chains in the
  current 13.6 × 5.7 km output: 1,202 chains, 669 tram and 533 mainline).
- Underground ways (`tunnel=*` other than `building_passage`, or `layer` < 0) are dropped from the roads and the track,
  except railway underpasses (`railwayUnderpasses` in `poz-roads.mjs`): an underground way that crosses an at-grade
  `railway=rail|light_rail` way, plus the underground ways of the same name with an end within 10 m of one. OSM tags the
  road under a rail bridge that way, and the world is flat, so they stay at grade and tram-infra.js cuts the railway
  over them. Before 2026-10-28 they were dropped too: Hetmańska had an 80 m gap under the Górczyn line (both
  carriageways and both tram tracks), with the trackbed drawn across it. Kept on the 2026-10-28 snapshot: 7 road ways
  (Hetmańska 4, Nad Wierzbakiem, two service roads), 3 track ways (Hetmańska's 2 tram tracks, one outside the box);
  still dropped: 74 road ways (garage ramps, courtyard passages, Warmińska under Niestachowska) and 17 track ways (the
  Franowo tram tunnel, a 72 m PST tunnel).
- Level crossings (`GEO.levelCrossings`, flat `[x, z, ...]`, `poz-roads.mjs`): the nodes a drivable piece shares with a
  mainline track way, inside the detail box. OSM joins a road and a track only where they cross at grade (the node
  carries `railway=level_crossing`, which the snapshots do not fetch); bridges and underpasses share no node. 39 on the
  2026-10-28 snapshot: Św. Michała, Krańcowa, Bałtycka, Gdyńska and Wrzesińska, the rest on yard service roads.
  tram-infra.js lays flush rails there instead of the walled cut (`docs/world.md`).
- Signals live in their own file (`poz_signals.json`, nodes with tags); match them to road ways by node id.
- Water includes `natural=water` without a `water=*` subtag (most small ponds). The Warta in D3 is the unnamed closed way
  27942106 (`water=river`); the named `waterway=river` centreline (`Warta`) lies inside it. Jezioro Maltańskie is
  relation 7550595.
- Parks: `park`, `cemetery`, `forest`, `recreation_ground` and `natural=wood` city-wide; `playground`, `pitch`, `garden`
  and `landuse=grass` only in the padded box, and grass/garden ways only with a perimeter over 100 m. City-wide grass
  and gardens were 34 MB of a 40 MB first fetch.
- Landmarks are exact names. Exceptions: Bałtyk has no `name`, only `addr:housename=Bałtyk` (way 490881244); the Poznański
  Czerwiec 1956 crosses are a memorial node (9105702733); Iglica is way 239060359 `Pawilon 11` (`man_made=tower`,
  `tower:type=spire`); the Nowy Rynek towers are the unnamed building ways inside landuse relation 15819392. Delta 4
  is not in OSM; `Delta` (way 106179571, Towarowa 35, 11 levels) is the older building.
- Buildings (first fetched 2026-10-27, OSM base 18:55Z): `building=*` ways and `type=multipolygon` relations, ways
  `out tags geom`, relations `out body geom`. Committed raw like the others: the full tag sets were 1.7 MB of the
  13.4 MB of the smaller box (20.8 MB now), not worth a non-Overpass compaction step. `building:levels` is on 20,190
  elements (82 %), `height` on 223, `roof:levels` on 556. `building=construction` (71) is kept: a site under
  construction (AND2) is a built lot.
- Admin: relation 165941 (level 8), 42 level-9 and 81 level-10 relations, plus `place=suburb|quarter|neighbourhood`
  nodes, ways and relations.
- `poz_places.json` is hand-written, not fetched: area labels OSM has no place element for (Śródmieście, Chwaliszewo,
  Cytadela, Malta), each with a kind and lat/lon read off OSM features in the other snapshots (the `where` field says
  which). `poz-extra.mjs` appends them after the OSM places and skips any name OSM already has. Centrum is left out on
  purpose: it is the same city centre as Śródmieście and would sit on top of it.

## Pipeline (tools/build-poznan.mjs)
The build reads only the committed `poz_*.json` snapshots. The current output contract is documented above and next to the `GEO` literal in `tools/build-poznan.mjs`.
- Modules, in import order. Each one does its work at import time:
  - `poz-base.mjs`: the frame (origin at the Ratusz, 52.40856 N 16.93401 E; bearing 0, so x is east and z is south),
    `toWorld`, `llAffine`, `DETAIL_BOX` and the snapshot loader.
  - `poz-roads.mjs`: drivable ways split at shared nodes into `pieces`, plus plazas (with `holes`), pedestrian ways,
    rail lines, rail corridors, `roads`, tram stops and signal nodes.
  - `poz-water.mjs`: water polygons; `land` (the detail box minus water on a 2 m raster) with `landHoles`; `outskirts`
    with `outskirtsHoles`; `isLandAt`.
  - `poz-extra.mjs`: parks and the park-coverage pass, landmarks (with `ang`), districts and labels. `GEO.parks` keeps
    named parks/gardens/woods from 2,000 m² and other green patches from 1 ha; the three small map lawns around the
    Teatr Polski square are keep-listed by OSM id (way/427596769–71) so the landmark forecourt stays planted. Those
    three records carry `teatr: true`; city-grid draws their full mapped outlines with the Teatr Polski site pass
    instead of the part-park 80 % vertex rule (the long one's south-east corner reaches the 27 Grudnia kerb).
  - `poz-blocks.mjs`: curb islands on a 1 m raster over the detail box (13,612 × 5,677 cells after Etap 2 of the
    2026-11-08 west expansion; 9,743 × 5,677 after Etap 1, 8,168 × 5,677 before it and 6,126 × 3,674 before the
    2026-10-28 enlargement). The Ławica aerodrome outline (`aeroway=aerodrome`, 2.81 km²) is cleared after the railway
    islands and before labelling, so the airfield is drawn only by `js/airport.js`. The nearest-edge loop of
    `blockFrames` uses a bbox prefilter. Block ids keep their old order east of x = −3675.4 and the new west blocks are
    appended, so the core ids move by 2–3 instead of hundreds.
  - `poz-buildings.mjs`: the building footprints rasterised on the block raster (outer minus inner rings), giving
    `blockStats`: per block the built share of the curb island, the area-weighted median `building:levels` of the
    buildings whose centroid lies in it (else the block holding most of their cells), their count, and `program`
    (0 none, 1 hospital/clinic campus, 2 university campus, 3 retail/mall, 4 industrial, 5 rail/depot, 6 sport/stadium/arena,
    7 utility, 8 leisure/water park, 9 office campus, 10 education, 11 sacral, 12 civic/public, from `building`, `amenity`,
    `healthcare`, `office`, `shop`, `power`, `railway`, `leisure`/`sport`, `industrial`, `landuse`, `man_made` and names
    such as Szpital, Klinika, Collegium, Posnania, Dworzec, ZNTK or Elektrociepłownia). `building=office` maps to
    programme 9 (Business Garden and other office campuses); `fillAnchor` keeps King Cross Marcelin at four storeys
    (way 341510638 is under-tagged at two). Campus keeps its old two-building / one-solo-hospital rule; a non-campus
    programme needs
    at least 40 % of the block's mapped footprint area (weighted by raster cells, or the ring area for slivers with no cell centre),
    so one 7.7 ha mall outweighs 30 kamienice. A campus keeps the block when its own footprint is larger; blocks under 0.4 ha
    and uses under 150 m² are left to the district profile.
    `building=roof` (1,038 canopies on the 2026-10-28 snapshot) and `building=no` are skipped, and a way that is also a building relation's outer is
    counted once.
    The pass also reads `poz_industry.json`: cooling towers, chimneys, silos and storage tanks with a built outline join
    the mask (only structures, not `power=plant|substation` or `man_made=works` site polygons, which would count a whole
    landuse ring as built mass); every industrial element inside the detail box becomes a `GEO.industry` entry. The
    ZNTK `building=ruins` outlines therefore classify as industrial (block 846, programme 4) and EC Garbary as utility
    (block 266, programme 7); Termy's unnamed `building=yes` at `addr:street=Termalna` classifies as leisure (611,
    programme 8; the west expansion moved most old ids by 2). A way that is also an industry relation's outer is counted once.
    It also emits `blockFootprints`: for blocks with any park share, the `{ block id: [[x0, x1, z0, z1, area], ...] }`
    envelopes of mapped sport/show/public facilities of at least 150 m² (`leisure=stadium|sports_hall|ice_rink|…`,
    `building=stadium|public|civic|…`, cultural amenities, a name match such as Stadion/Arena/Lodowisko/Termy, or
    `addr:street=Termalna`), with the OSM area so the runtime can shrink the rect to the real outline. The remaining
    footprints are not emitted.
    And `blockParkBuildings`: `{ block id: [[x0, x1, z0, z1, area], ...] }`, the ordinary mapped buildings of at least
    40 m² in blocks with more than 40 % park land (1,104 buildings in 64 blocks on the 2026-11-08 snapshot; the
    2026-11-08 missing-objects pass lowered the threshold from 60 m² so park pavilions and bunkers are not cleared).
    `js/city-config.js` adds them to `parkFootprints` as non-facility lots, so `parkFreeCells` keeps an estate standing
    in parkland instead of clearing it to lawn; `buildings.js` keeps the district's house/kamienica layout on them.
    And `blockAnchors`: `{ block id: [[x0, x1, z0, z1, area, use, levels], ...] }`, the 1–3 largest mapped
    non-residential footprints of a block, with the raster envelope of their own cells in that block (not the full OSM
    bbox, so a footprint clipped by the detail-box edge stays clipped), their in-block area, use (1 retail/mall,
    2 industrial/warehouse, 3 rail/depot, 4 sport/leisure, 5 utility) and storeys. A block is anchored only when its
    non-residential footprints dominate its built mass (≥ 30% of its OSM building cells) and cover ≥ 10% of the island,
    or when one is a mapped park facility; hospital/university campuses stay with their own program. 80 anchors in 47
    blocks after Etap 2 (75 in 43 after Etap 1; 61 in 35 blocks on 2026-10-28).
    And `blockObjects`: `{ block id: [[cx, cz, w, d, ang, area, use, levels], ...] }`, every mapped non-residential
    building of at least 100 m² that the district profile cannot represent (793 objects in 305 blocks on 2026-11-08).
    `cx/cz/w/d/ang` is the oriented minimum-area rectangle of the OSM outline (long side `w`, `ang` east from +x
    towards +z), `area` the OSM ring area. Use codes are the anchor ones plus 6 education, 7 sacral, 8 health, 9 civic
    and 10 office. `buildings.js` builds each on its own oriented envelope: a nave with a tower for a church, wings and
    a gym for a school, light courts for a clinic, hall bays for industry, a podium and shaft for an office. Park-heavy
    and campus blocks are left to their own layouts (the park mesh and campus density stay calibrated).
    And `blockFallbackLots`: `{ block id: [[x0, x1, z0, z1, area, ang], ...] }`, mapped buildings of at least 60 m²
    whose footprint the property-line grid never covered (raw `maskRects`/`fitRects` coverage below 35 %), with the OSM
    minimum-area rectangle's long-axis angle. A candidate is dropped when its shrunk envelope (the runtime
    `fallbackEnvelope`, real OSM area over the raster bbox) reaches a drivable piece (edge clearance below 1 m) or a
    linear pedestrian street corridor (`pedestrianWays`: Wrocławska, Półwiejska, the Stary Rynek lanes); the bbox itself
    may touch a street edge while the building stands clear (Gwarna 6/8's 537 m² frontage lot). 334 candidates were
    rejected on 2026-11-09, leaving 1,236 lots in 325 blocks. The lots are world-frame rects with a real turn:
    `buildings.js` turns each envelope into the frontage frame it fronts (snapping to a block frame within 12°, else
    keeping the OSM angle when no frame models that street), checks every part again against `roadClearance`,
    `pedestrianClearance`, rail clearance and the source block's curb polygon, then lays the district layout on the
    real spot. `city-config.js` adds them as extra lots after subtracting block anchors, objects and landmark reserves.
    Historical measurement on 2026-10-28 over the then 8.2 × 5.7 km box: 23,527 footprints (1,038 roof/no skipped),
    `building:levels` on 85 %; 20,142 in a block, 800 of 1,422 blocks held one at that measurement; 6.60 km² built of
    39.88 km² of block land (17 %). The current Etap 2 output has 43,344 elements, 35,225 in a block, 1,213 of 2,030 blocks,
    9.27 km² built of 66.03 km² of block land (14 %), 414 industry structures/sites and 87 non-campus programme blocks.
  - `poz-canopies.mjs`: the open canopies from the `building=roof` outlines that `poz-buildings.mjs` leaves out of the
    built mass. One canopy per outer ring of at least 60 m² inside the detail box, fitted to an oriented minimum-area
    rectangle; outlines whose rectangle overbuilds by more than 2.4× are dropped unless they are a platform, tram,
    fuel or market canopy. `kind` comes from the OSM tags and proximity to a mainline/tram track or tram stop. Each
    canopy carries its height (roof top 4.8–6.5 m, underside 4.5–5.6 m, above a train/tram body and a pedestrian) and
    its 0.4 m column posts: 2–3 rows at 6–8 m bays, every candidate within 2.6 m of a rail centreline skipped, and a
    canopy that loses every post dropped. Current output: 215 canopies, 8.04 ha, 2,773 posts, of which 12 platform
    (Poznań Główny, Dworzec Letni, Garbary), 5 tram, 14 fuel and 184 ordinary open roofs; 906 rings were under 60 m²,
    12 too irregular, 1 had no clear post and 59 lay outside the box. The snapshot has no `building=roof` market
    hall (market halls are walled buildings in the other snapshots), so `market` has no records here.
  - `poz-trees.mjs`: the individually mapped `natural=tree` nodes. It keeps only nodes inside the detail box, projects
    them through the shared frame, drops a second node within 0.5 m of an already kept one (180 duplicates in the
    2026-08-25 snapshot), and maps `Tilia`/`Acer`/`Aesculus`/`Robinia` taxa to model species 0–3. The output is the
    flat `GEO.trees` array described above: 38,588 in-box trees, of which 13,972 have a model species and 24,017 a
    height. The runtime gives them priority over procedural rows; see [`world.md`](world.md).
  - `poz-landuse.mjs`: `GEO.landuse`, the furnishable landuse patches. On a 2 m raster it keeps the cells of allotments,
    garages, construction, meadow (+ greenfield) and farmland (later class wins where polygons overlap) that lie on
    `poz-blocks.mjs`'s curb islands at least `SIDEWALK + 2` = 6.6 m from every non-island cell (4.6 m property line plus
    two cells of slack, so the traced outline stays 4 m or more from the kerb polygon), outside the park outer rings
    (the runtime ignores a park relation's inner rings, so an allotment mapped inside a park stays park), plazas and
    landmark site boxes grown 3 m (`GEO.landmarks` plus the Enea Stadion fallback of `city-config.js`) and every `water`
    ring grown 2 m (ponds inside a block are not holes of the block raster; an allotment patch lay over one). It opens the mask
    by 2 m, drops components under 400 m² and holes under 100 m², traces the rest (`traceComponents`), simplifies at 1 m
    and stores the dominant edge direction as `ang`. Each class's mask, opening and tracing use only that class's bounding
    box grown by two cells (the 2 m opening's reach), which gives the same output as the full detail box. Output on the
    2026-11-30 snapshot: 114 allotment patches (382 ha, one with the pond cut out as a hole),
    22 garage (7 ha), 83 construction (65 ha), 165 meadow (225 ha), 9 farmland (13 ha), +95 KB. `tools/audit-landuse.mjs`
    measures the blank land per class and block ([record](observations/landuse-2026-11-30.md)).
  - `poz-roadgraph.mjs`: `buildRoadGraph(pieces, signalNodes, { service })`, called by the build script.
- Speed limits (`speedLimit` in `poz-roads.mjs`, the last element of each `roadGraph.links` tuple, km/h): OSM `maxspeed`,
  else the lower of `maxspeed:forward`/`:backward`, else a zone tag (`zone:maxspeed`, `maxspeed:type` or
  `source:maxspeed` of `PL:zone30`/`PL:zone20`/`PL:living_street`/`PL:urban`), else the class: 20 for `living_street`
  (and `service`), 50 for the rest (the built-up limit). Every `maxspeed` in the snapshot is a plain number. Measured on
  the Etap 2 output (13.6 × 5.7 km box, 2026-11-08): tagged on 79.2% of the graph's 700.3 km; 10 km/h 13.2 km,
  20 km/h 104.9 km, 30 km/h 181.5 km, 40 km/h 28.1 km, 50 km/h 322.8 km, 60 km/h 2.4 km, 70 km/h 40.8 km (Warszawska,
  Krzywoustego, Bałtycka, Hlonda, Szwajcarska, Niestachowska, Witosa, Hetmańska, ...), 80 km/h 1.7 km (Św. Wawrzyńca),
  90 km/h 0.4 km and 100 km/h 4.6 km (the western expressway/airport approach).
  The build logs this line as `road graph: speed limits tagged on …`.
- Bus lanes: each `roadGraph.links` tuple ends with `[forward, backward]` vectors (null or left-to-right 0/1 for
  `designated` in `bus:lanes` / `psv:lanes`) and the OSM way ID for a designated vector. Unsuffixed vectors apply
  only to one-way roads. Opposite directions of one-way roads are discarded; count-only and turn tags never infer a
  position. Runtime maps each vector onto the directional runtime lanes instead of suppressing a count mismatch: an
  equal-length vector keeps its own index, otherwise the designated position is placed by its fractional distance
  across the lanes (a narrow two-lane direction becomes the single lane it models; a roundabout's outer lanes stay on
  their side). A designated lane removed by an obstacle paints nothing, while other removed lanes leave it alone. Rail,
  crossing and lane-width clearance are checked when placing each P-22 inscription.
  In the full committed source snapshot, 80 ways have positional bus/PSV tags, all `designated`; 15 more have only
  counts and 22 have only bus/PSV turn tags (these categories exclude positional and count tags). Seven one-way ways
  allow opposite-direction buses/PSVs via `oneway:bus` or `oneway:psv`; none provides a designated
  opposite-direction positional vector, so none produces a contraflow marking. Categories can overlap.
  In the furnished headless measurement, of the 80 designated ways, 46 receive paint, 33 are mapped from a runtime
  lane-count mismatch, 12 have eligible segments too short for a mark, and 22 have no corresponding retained paint
  edge (outside the graph, collapsed, or removed). Track/crossing clearance removes no additional whole way in this
  sample. These are OSM ways, not street names; the same street can have many ways. The marked length and inscription
  count are part of the furnished regression output. The regression prints and checks the following report against this
  document (`node --test tests/zebra-visibility.test.cjs`):

  `P-22 ways: 87 designated, 50 painted, 33 mapped from lane-count mismatch, 12 too short, 0 rail clearance, 0 crossing clearance, 0 blocked lanes, 25 no retained edge; 17 count-only, 22 turn-only, 7 one-way ways allow opposite buses/PSVs`

  The latter seven are a separate, overlapping source-tag count, not seven additional designated ways. See [world.md](world.md#road-network-shared-by-traffic-pedestrians-and-paint) for measurement scope.
- No bike lanes: the OSM `cycleway` tags are ignored since the bike lanes were removed (2026-10-28).
- Tram strips (`roadGraph.links` flags bit 1 tram, bits 3/4): a tram link's width includes `TRAM_W` 6.5 m for the
  tracks. Where the median signed offset of the nearest parallel track (every 4 m, within 12 m) lies beyond the
  carriageway's half width, the tracks run beside it (a divided road's median) and `tramSide` puts the strip on that
  side: flags bit 3 right of a→b, bit 4 left. `poz-blocks.mjs` stamps such a piece about the middle of carriageway and
  strip (3.25 m to the tracks' side), and road-network.js lays its roadway out there with the lanes on the carriageway
  (`docs/world.md`). Centred on every link, the strip put 3.25 m of roadway past the real outer curb. Measured on the
  2026-11-08 west-expansion output: 45 links right, 847 left; the pre-expansion 8.2 × 5.7 km box had 44 right, 799 left
  (52.5 km) and 200 with the tracks on the carriageway (the 6.1 × 3.7 km box: 35, 475 (32 km), 156); the build logs
  `tram strip right … / left … links`. Blocks went from 821 to 796 (outer curbs moved in, slivers merged) when it came in.
- Current committed output (read directly from `js/geodata.js`, 2026-11-09 after the west expansion, the OSM tree
  snapshot and missing objects recovery): around 4.54 MB including its header, 2,030 blocks and block-stat entries,
  80 anchors in 47 blocks, 1,179 mapped objects in 454 blocks, 1,236 fallback lots in 325 blocks, 9,081 road polylines,
  10,032 graph links, 547 parks, 36 osiedla, 1,202 rail chains (669 tram, 533 mainline), 215 canopies with 2,773 columns
  (12 platform, 5 tram, 14 fuel, 184 other) and 38,757 individually mapped trees. There are 247 tram stop nodes and 38
  directional route records.
  Physical tram chains total 129.6 km; mainline chains 127.2 km. Directed runtime tram edges have a different denominator
  (two-way chains contribute twice); see [actors.md](actors.md#trams-jstramsjs). The historical smaller-box output was 1.42 MB.
- Holes are separate keys: `landHoles` and `outskirtsHoles` are `[{ outer, ring }]` with positive winding, where `outer`
  indexes `land` or `outskirts`. `water[i].holes` (islands) and `plazas[i].holes` (buildings on a square) are nested and
  optional. Keep the comments next to the `GEO` literal in `build-poznan.mjs` in sync with the layouts.
- Block raster decisions (`poz-blocks.mjs` header):
  - Unnamed `highway=service` pieces are not stamped. Stamping them added 350 courtyard slivers. Named service roads
    are stamped.
  - `STRIP` is a 10 m riverside strip, measured from `isLandAt`. The detail-box edge is not treated as a shore.
  - Plazas are cleared, then a multipolygon's inner rings of 100 m² and up are given back, grown by `SIDEWALK`. This is
    how Stary Rynek keeps its central block. Plac Wolności's pedestrian relation is excluded in `poz-roads.mjs`: its
    inner rings are planting beds and a fountain, rather than buildings.
  - Pedestrian ways are stamped only outside plazas.
  - `landuse=railway` areas and off-street track corridors are cleared, except the footprint of a mapped railway
    building (station, depot, signal box, or an ordinary warehouse/workshop of at least 60 m² whose centre lies on
    rail-cleared land), given back grown by `SIDEWALK`. A candidate needs
    `building=train_station|transportation|station|railway_station|bus_station|engine_shed`, any `railway=*` tag, a
    station/depot name, or that 60 m² rail-land gate; the restored cells must be cells the rail stamp removed, so a
    building never reopens a road or water cell. The `SIDEWALK` margin stops one metre outside the 5 m mainline / 4 m
    tram track corridor and one cell short of an existing block, so a station becomes its own island and does not
    bridge two blocks across a rail strip; the footprint itself comes back whole (a depot hall covers its yard
    tracks). 50 islands / 70,859 m² on the 2026-11-08 missing-objects snapshot (9 islands / 19,098 m² before the
    warehouse gate); Głogowska depot went from 1,176 m² and no lots to 8,196 m² and 13 lots, and LCS Poznań Główny
    and Dworzec Letni gained their own blocks.
    See [railway building islands](observations/railway-building-islands-2026-11-08.md).
  - Bridges are stamped like any road.
- Water labels (Warta, Cybina, Jezioro Maltańskie, Stare koryto Warty, Jezioro Rusałka; `kind: 'water'`) are appended
  to the place `labels`. Each sits at the point of its water body farthest from the shore inside the detail box
  (Rusałka, two fifths inside the box's west edge, on that part).

## Tests
- The same fresh build must match the committed `js/geodata.js` byte for byte. Landmark coverage requires the exact
  51 site names, finite placement and dimensions, positive sizes and area, positions inside the detail box and
  non-degenerate polygon footprints.
- `tests/geodata.test.mjs` copies `tools/*.mjs` into a temporary directory whose path contains spaces and non-ASCII characters (`'Poznań Zażółć 東京 '`), symlinks `tools/data` into it, runs the build with GEO_DATA unset, the default output path and `--max-old-space-size=8192`, then imports the output and checks the version, ≥ 3 land rings, the Warta, a bridge link, link flags within bits 0-4 with the tram-strip bits only on tram links (> 300 of them), > 100 signals, plausible link speed limits (values, the 50 and ≤ 30 km/h shares, a 70 km/h artery), the Ratusz, > 500 blocks, `blockStats` (one per block, shares in 0..1, programmes 0-12, the blocks within 150 m of the Ratusz over 40 % built, an area-weighted share of 12-35 %), `blockFootprints` (the Hala Arena, Enea Stadion and Chwiałka envelopes in blocks 929/941), `blockAnchors` (≥ 30 anchored blocks; Posnania 959, Castorama 21, ZNTK 851, Hala Arena 929 and the Głogowska depot 1259; every entry seven finite values with a positive envelope and use 1–5), `blockObjects` (≥ 250 blocks; MTP Pawilon 5 in 771 and education/sacral/health objects with use 6/7/8), `blockFallbackLots` (≥ 150 blocks, six finite values each including the long-axis angle, no shrunk lot reaches a pedestrian-street corridor), `industry` (the snapshot's structures in the detail box, with chimney, tank and plant entries), `canopies` (≥ 140 records, finite oriented rectangles, 4.5–6.5 m roofs above their undersides, ≥ 8 platform and ≥ 5 fuel canopies, the long Poznań Główny platform canopy), `aeroway` (the runway, ≥ 80 taxiways, ≥ 20 aprons, ≥ 6 terminals, ≥ 3 helipads and no block over the runway centreline; `tests/airport.test.cjs`), that `frame.ll` puts the Ratusz at the origin, that the tram track closed for rebuilding is kept (every Most Chrobrego, Most Mieszka I and Most Teatralny link carries the tram bit with a track on the deck; the Katedra, Rondo Śródka, Fredry, Most Teatralny and Małe Garbary stop nodes lie on a track), and the tram routes (≥ 30, valid `routes` indices on every tram chain, over 90% of the tram track length on a route (by length: the Głogowska depot yard is many short chains on no route), lines 7, 8 and 17 over Most Chrobrego). It guards path handling: resolve paths with `fileURLToPath(new URL(..., import.meta.url))`, never `URL.pathname`. New tool modules must be `.mjs` files directly in `tools/`, or the test will not copy them. It takes about 90 s (timeout 180 s).
- `tests/overpass.test.mjs` replaces `curl` and `sleep` with stubs on PATH and checks the keep-old-data-on-failure guarantees above, including that all 3 endpoints are tried and no temp files are left behind. If you change the retry or endpoint logic, update the expected call counts.
- `tests/landuse.test.cjs` pins the `GEO.landuse` patch counts and checks the patches against the kerb, parks, plazas, landmark sites and water, and the runtime props against footprints, colliders, canopies, industry boxes, a real city-grid build's props and trees, and rails.
- `tests/canopies.test.cjs` checks `GEO.canopies` against `GEO.rail`: every column lies inside its roof and at least 2.5 m from every track centreline (the closest measured column is printed on failure), and the runtime `buildCanopies` emits one roof instance per record with one thin full-height post collider per column plus a deck collider whose underside is above 4.5 m.
- Run both with `node --test tests/geodata.test.mjs tests/overpass.test.mjs`. Neither needs network access.
