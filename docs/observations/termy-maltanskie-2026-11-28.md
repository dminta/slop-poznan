# Termy Maltańskie (ul. Termalna 1, Malta) — 2026-11-28

Hand-modelled **Termy Maltańskie** (`way/158699450`, ul. Termalna 1, Malta, opened October 2011, designed by ATJ
Architekci) in `js/landmarks-stadium.js` (`buildTermyMaltanskie`), replacing only the generic recreation hall previously
generated on this footprint on block 612 (plus the single generic mass on the eastern entrance landing `way/519931862`)
while leaving Jezioro Maltańskie's shore, Park Tysiąclecia, Novotel Poznań Malta, roads and all 222 remaining non-Termy
footprints on block 612 untouched:

- **Today's state (verified against 2024-09-17 GUGiK LiDAR, GUGiK orthophoto, and Wikimedia Commons photos):**
  The complex stands intact in its 2011 four-wing layout:
  1. **North-West Sports Hall (*Baseny Sportowe*):** `106.3 × 61.5 m` hall housing the 50 m Olympic pool, diving pool
     and grandstands, clad in dark graphite metal (`M.granite`) over a stone-grey podium (`M.stoneGrey`), topped by a
     full-perimeter glazed clerestory band and arched gable crescents (`M.glassLit`) beneath a gently curved,
     barrel-vaulted matte light-grey roof (`M.concrete`, eaves `18.30 m`, crown `21.60 m`).
  2. **East Entrance & Foyer Block (facing ul. Termalna):** two-storey warm sandstone split-brick mass (`M.sandstone`,
     flat dark-grey `M.granite` roof at `10.80 m`, parapet `11.40 m`, south lower step `6.20 / 6.60 m`) with a three-tier
     glazed NE stairwell corner tower (`12.20 m`), central rooftop skylight monitor (`12.60 m`) and low HVAC plant boxes
     (`12.10 m`), regular two-storey window bands, and wide central glazed lobby aligned to the eastern pedestrian bridge.
  3. **Orthophoto-Aligned Main Entrance Bridge, Landing, Portal Gate, 16-Riser Staircase & Paved Forecourt:**
     Centred on the real bridge axis (`w = -38.0`), the elevated pedestrian bridge (`u = 72.25..93.00`, `y = 3.60..4.00 m`
     with `4.95 m` parapets) spans cleanly over the `u = 83.1` (`w = 4 m`) service road with `3.60 m` headroom and four
     columns outside the carriageway (`u = 79.0`, `87.5`). It joins the broad elevated landing (`u = 93.00..104.00`,
     `w = -48.5..-27.5`), crowned by the pale-concrete portal gate (`9.00 m`, open walk-through, plain blue `M.glass`
     wordmark fascia band), a 16-riser shallow grand staircase (`0.25 m` rise × `0.70 m` tread, `u = 104.00..115.20`),
     and a simple matte stone-grey paved forecourt (`u = 115.20..123.50`, `y = 0.46 m`) clear of the ul. Termalna loop.
  4. **West Sauna / Wellness Terrace Wing:** two-tier warm sandstone wing (`11.00 / 11.40 m` north, `6.40 / 6.80 m` south
     terrace with wide horizontal glazing) linking cleanly with the central connecting spine (`10.90 m`).
  5. **South-Central Aquapark Hall (*Baseny Rekreacyjne*):** `61.4 × 60.7 m` hall projecting south toward Jezioro
     Maltańskie under a sweeping curved/sloped matte light-grey roof (`M.concrete`, `15.60 m` at north sloping gently to
     `9.40 m` at south) over panoramic lake-facing `M.glassLit` curtain walls (south vertical mullions split at the
     `5.05..5.25 m` horizontal transom for zero coplanar crossing overlap).
  6. **Orthophoto-Aligned Outdoor Slides & East Splash Basin:** Because the frozen OSM snapshots contain no tagged
     `leisure=swimming_pool` or slide ways here, outdoor props are placed strictly from the georeferenced 2024 GUGiK
     orthophoto and Wikimedia photograph `Termy_Maltańskie_04.JPG`: on the east, the launch platform (`u = 42..58, w = 43..47`),
     three open-profile U-trough racing chutes (deep blue, turquoise, ochre; explicit inner and outer walls) and one
     closed outward-wound terracotta spiral tube descending into the visible rectangular east splash basin
     (`u = 42.5..61.5, w = 71.0..89.5`, `0.56 m` rim / `0.48 m` `M.copper` water); on the west, the launch platform
     (`u = -36..-30.5, w = 19..24`), the multi-loop open turquoise Wild River (*Dzika Rzeka*) channel (`u = -62..-31,
     w = 22..63`) and upper-west closed outward-wound terracotta/ochre coils. No west rectangular basin is modelled
     (the orthophoto shows none there, and omitting it preserves the baseline park tree at local `(-54.13, 68.01)`), and
     other south sun-terrace pools outside the chutes' landing basin are omitted.

## 1. Footprint, neighbours, what was replaced, and geodata

The outline was verified in `tools/data/poz_buildings.json` (OSM © OpenStreetMap contributors, ODbL; world origin at
Ratusz `52.40856 N, 16.93401 E`) as a single closed ring `way/158699450` (`building=yes`, `building:levels=2`,
`addr:street=Termalna`, `addr:housenumber=1`, 58 vertices including closure, 57 distinct vertices, area `14,336 m²`) and
appended (preserving exact 2-space pretty-printed formatting; diff adds only the one element, `+253 / -0` lines) to
`tools/data/poz_landmarks.json` (**68 elements** total: 59 ways, 8 relations, 1 node) rather than refetching via
Overpass, keeping the core OSM snapshot frozen and reproducible offline (documented in `docs/geodata.md`).
`tools/data/q_poz_landmarks.overpassql` (`way(158699450);`) and `tools/poz-extra.mjs` (`LANDMARK_ELEMENTS` and
`LANDMARK_H`) were updated and `js/geodata.js` rebuilt offline (**56 landmarks**, 0 query-name warnings; all 55
previously existing landmark sites retain byte-identical transforms vs `953291e`).

- **Neighbour distances (raw `poz_buildings.json` polygons projected with `GEO.frame.ll`, segment-to-segment):**
  Zero shared party walls. The closest neighbouring OSM buildings are `way/518647101` (*Sauna panorama*, `13.65 m`),
  `way/518647099` (*Sauna Kelo*, `15.37 m`), `way/519931862` (`21.20 m`, the eastern entrance landing structure replaced
  by the modelled entrance landing/stairs), `way/520636028` (`25.84 m`) and `way/518647102` (`27.44 m`). Novotel Poznań
  Malta (`way/50302723`) lies ~150 m north and remains untouched.
- **Road, water & rail clearance:** All building wings, bridge columns (`u = 79.0`, `87.5` straddling the `u = 83.1`
  road), paved forecourt (`u <= 123.5` vs `u = 127.8` loop), and outdoor slides stay clear of roadways. Raw outline
  minimum distance to Jezioro Maltańskie water is **`~88.6 m`** (`~65 m` from the east splash basin). Runtime `GEO.rail`
  clearance is `> 200 m` (the narrow-gauge Maltanka line ~62 m north is excluded from runtime `GEO.rail`).

Area method: `GEO.landmarks['Termy Maltańskie'].area` is the shoelace area of the projected OSM polygon
(`tools/poz-base.mjs` `toWorld`, rounded to m²). Model coverage and outside area below are measured in the pinned
browser Three.js build by rasterizing the emitted world-space triangle union against the generated, 0.1 m-rounded
`LANDMARK_SITES['Termy Maltańskie'].ring` at **0.25 m** cell-center resolution (`60 m` pad):

| Landmark | OSM way | Site `(x, z)` | `w × d`, `ang` | `GEO` area | Runtime scale | Browser coverage / outside (0.25 m) |
|---|---|---|---:|---:|---:|---:|
| **Termy Maltańskie** | `way/158699450` | `(2710.2, 378.6)` | `144.6 × 132.2 m`, `+3.856°` | 14,336 m² | `1.000` | **99.99 %** (`14,328.69 / 14,330.25 m²`, origin `(2573.625, 250.375)`, 12 ring verts) / `1,740.56 m²` (east bridge, landing, 16-riser stairs, paved forecourt, east slides & basin, west looping Wild River) |

- **No rotated inner groups / exact `scale = 1.000`:** Every mesh in `obj` is authored unrotated at the local origin
  (`rotation = (0, 0, 0)`, `position = (0, 0, 0)`), and `fitToSite([obj], tSite, colliders, c0, { height: 21.6,
  horizontal: 1, offset: [bc.x, bc.z] })` places local `(0, 0)` on exact `(2710.2, 378.6)` at exact `scale = (1.000,
  1.000, 1.000)` (guarded in `tests/landmark-heights.test.cjs`).
- **Tight oriented colliders (site-aligned OBBs):**
  - Sports Hall walls (`0..18.30 m`) + 6 midpoint-sampled barrel-arch bands (`18.30..21.60 m`, bounded crown strip
    covering `(-20, -35.375, 21.2)` while air `0.35 m` above stays FREE).
  - East Foyer flat roof (`0..10.80 m`) + 3 perimeter parapet rims (`10.80..11.40 m`, roof centre FREE), NE stairwell
    (`12.20 m`), skylight (`12.60 m`), HVAC boxes (`12.10 m`), south lower step (`6.20 / 6.60 m`).
  - Elevated pedestrian bridge (`minY = 3.60, maxY = 4.00 m`, service roadway underneath FREE at `y = 0`), 4 individual
    bridge column OBBs (`0.50 × 0.50 m`), broad landing (`0..4.00 m`), portal gate piers + lintel (`8.00..9.00 m`,
    walk-through FREE), and 8 stepped staircase bands matching the 16 risers (air above outer treads FREE at `y = 2.0 m`).
  - Aquapark Hall lower walls (`9.40 m`) + 8 midpoint-sampled sloped-roof bands (`9.40..15.60 m`, bounded high-roof
    strip covering `(4, 7, 15.2)` while air `0.35 m` above stays FREE).
  - Slide launch decks (open underneath between individual `0.44 × 0.44 m` column OBBs), narrow segmented chute
    envelopes (empty grass beside east slides FREE at `(60, 56, 0)`), and east splash basin rim (`0..0.56 m`).
  - Verified directly against the real `js/controllers.js` `buildingContact` predicate (`0.48 m` circle, `1.9 m` walker).

### What stood on this site before & tree preservation
- Termy Maltańskie sits on **block 612** (`Warszawskie-Pomet-Maltańskie`, `parkName: 'Park Tysiąclecia'`, `park 0.68`,
  `program 8`). Post-subdivision `commitLandmarkReserves` in `js/buildings.js` (covering `way/158699450` plus tight
  bounds for the orthophoto-aligned east slides/basin, west Wild River, east apron and east entrance bridge/landing/
  forecourt) suppresses only the **17 generic footprints** inside Termy's recreation hall + **1 generic footprint** on
  the eastern entrance landing (`way/519931862`) (`51,668 → 51,649` generic colliders city-wide, `0` reshaped;
  `tests/park-paving.test.cjs` park-block generic footprint union `363,730 → 359,392.5 m²`; block 612 retains all
  **222** remaining non-Termy footprints byte-identically to `953291e`, `sha256` prefix `ae6607cda31395be`, guarded in
  `tests/landmark-heights.test.cjs`).
- **Trees:** `0` surveyed `OSM_TREES` within `120 m` of Termy Maltańskie; removing the unsupported west rectangular
  basin rescued the baseline park tree at local `(-54.13, 68.01)`. Full city-wide `node tools/audit-tree-clearance.mjs`
  passes with **0 trunks inside, 0 crown overlaps** (`118,119` trees collected vs `118,126` baseline = `7` fewer
  procedural park trees, `85,326` audited in the four clearance categories).
- Added Polish map pin `termymaltanskie` (`Termy Maltańskie`, district `Malta`) to `CITY_LANDMARKS` in
  `js/city-config.js` and removed Termy Maltańskie from `docs/backlog.md`.

## 2. Height calibration, sampled vs modeled levels, and sources

Heights were calibrated against the dated **2024-09-17 GUGiK airborne LiDAR** elevation sheets for Malta
(PL-EVRF2007-NH / EPSG:2180, sheet **`N-33-130-D-d-2-2`**):
- GUGiK 2024 WMS sheet indexes:
  - [NMPT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMPT/WMS/SkorowidzeUkladEVRF2007)
  - [NMT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/WMS/SkorowidzeUkladEVRF2007)
- Direct dated ASCII grid sheets (`2024-09-17`):
  - [GUGiK NMPT 2024 (0.5 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMPT/80271/80271_1539192_N-33-130-D-d-2-2.asc)
  - [GUGiK NMT 2024 (1.0 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMT/80272/80272_1539298_N-33-130-D-d-2-2.asc)

Sampling convention: `way/158699450` was projected to **EPSG:2180 (PL-1992)** via transverse Mercator and raster-masked
by point-in-polygon ray-casting at the **0.5 m NMPT lattice cell centres** (nearest 0.5 m NMPT minus bilinear-interpolated
1.0 m NMT):

- **`way/158699450` (`57,298` interior 0.5 m cell centres):**
  - Interior NMT median **`65.560 m`** (min `62.05 m`, max `67.42 m`; natural terrain slopes ~3–4 m down toward the NE);
    pointwise `NMPT − NMT` percentiles `p25 = 12.06 m`, `p50 = 15.96 m`, `p75 = 19.84 m`, `p90 = 21.07 m`, `p95 = 21.30 m`,
    `p99 = 22.53 m`, max `24.16 m` at NE slope cell `(362243.00, 506332.50)` where NMT dips to `62.92 m`.
  - **Building summit (Sports Hall barrel-vaulted roof crown, uniform along `u` at `w ≈ -35.4`):** representative crown
    NMPT **`87.08 m`** (`21.52 m` above interior NMT median `65.560 m`; `22.59 m` vs `41 × 41` site-centre NMT window
    centred at EPSG:2180 `(362210.66, 506290.77)`, median `64.490 m`), with in-mask NMPT maximum **`87.18 m`** at
    EPSG:2180 **`(362243.5, 506325.5)`** (`21.62 m` above interior NMT median `65.560 m`). Both support the flat-terrain
    model top of **`21.60 m`**.

| Wing / Feature | Local `(u, w)` span (m) | Sampled `NMPT − 65.56 m` (2024-09-17) | Modeled level |
|---|---|---:|---:|
| Sports Hall barrel-vaulted roof | `u -72.30..+34.04, w -66.10..-4.65` | eaves `18.24–18.28 m`, crown `21.52–21.62 m` | **18.30 / 21.60 m** |
| East Foyer flat roof / parapet / skylight | `u +34.04..+72.25, w -62.26..+5.50` | deck `10.63–10.89 m`, skylight/plant `12.1–12.7 m` | **10.80 / 11.40 / 12.60 m** |
| East Foyer south lower step | `u +34.04..+72.25, w +5.50..+13.66` | `6.14 m` | **6.20 / 6.60 m** |
| Connecting spine | `u -27.08..+34.04, w -4.65..+5.50` | `10.84–10.89 m` | **10.90 m** |
| West Sauna terrace wing | `u -64.43..-27.08, w -4.65..+10.20` | north `10.8–11.5 m`, south terrace `6.0–6.4 m` | **11.00 / 6.40 m** |
| Aquapark Hall sloped/curved roof | `u -27.08..+34.35, w +5.50..+66.15` | north `15.56 m` → mid `12.5 m` → south `9.36 m` | **15.60 → 9.40 m** |

- **Primary visual & archival sources:**
  - [Termy Maltańskie official site — Aquapark](https://termymaltanskie.com.pl/aquapark/) (ATJ Architekci, 2011; open racing chutes, closed tube slides, outdoor Wild River)
  - [Wikipedia (PL): Termy Maltańskie](https://pl.wikipedia.org/wiki/Termy_Malta%C5%84skie) (51.3 × 25 m Olympic pool, diving pool, ~3,800 seats, opened October 2011)
  - [Pilkington project record: Termy Maltańskie Poznań](https://projects.pilkington.com/show/5760/Termy-Malta%C5%84skie-Pozna%C5%84.aspx) (curtain-wall glazing specification)
  - [GUGiK Geoportal standard-resolution orthophoto WMS](https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/StandardResolution?SERVICE=WMS&REQUEST=GetCapabilities) — queried `LAYERS=Raster`, `CRS=EPSG:4326`, `BBOX=52.4040,16.9720,52.4063,16.9756`, `1200×900` JPEG
  - [Wikimedia Commons: Termy Maltańskie entrance, 2020](https://commons.wikimedia.org/wiki/File:Termy_Malta%C5%84skie_entrance,_2020.jpg)
  - [Wikimedia Commons: Termy Maltańskie w Poznaniu - maj 2019](https://commons.wikimedia.org/wiki/File:Termy_Malta%C5%84skie_w_Poznaniu_-_maj_2019.jpg)
  - [Wikimedia Commons: Termy Maltańskie 01](https://commons.wikimedia.org/wiki/File:Termy_Malta%C5%84skie_01.JPG)
  - [Wikimedia Commons: Termy Maltańskie 04](https://commons.wikimedia.org/wiki/File:Termy_Malta%C5%84skie_04.JPG)
  - [Wikimedia Commons: Makieta w hollu głównego wejścia](https://commons.wikimedia.org/wiki/File:Termy_Malta%C5%84skie_w_Poznaniu,_makieta_w_hollu_g%C5%82%C3%B3wnego_wej%C5%9Bcia_-_kwiecie%C5%84_2017.jpg)

## 3. Geometry, materials, and runtime cost

- Built in `js/landmarks-stadium.js` (`buildTermyMaltanskie`) at runtime `scale = 1.000` using merged per-material
  non-indexed `BufferGeometry` with zero inner rotations, outward `M.glassLit` quads, outward-wound closed slide tubes
  and caps, explicit two-walled open U-trough chutes, split south Aquapark mullions at the horizontal transom, buried
  internal wall faces omitted, and reusing only existing shared `createLandmarkMaterials` (`M.concrete`, `M.sandstone`,
  `M.plasterCream`, `M.granite`, `M.stoneGrey`, `M.darkMetal`, `M.glass`, `M.glassLit`, `M.copper`, `M.tileRed`,
  `M.plasterOchre`; zero `M.steel`).
- **Exact pinned Three.js static `Landmarks` batch geometry delta** (measured from the live `Landmarks` group in
  headless Chrome after `batchStaticGroupMeshes`, comparing against baseline `953291e`'s `63` static batch meshes /
  `177,073` triangles; this counts static batch meshes, not whole-frame rendered draw submissions across visibility,
  shadow cascades and passes):
  - **Static `Landmarks` batch meshes:** **63 → 63** (**+0** static batch meshes on both WebGPU high and WebGL2 low).
  - **Static `Landmarks` batch triangles:** **177,073 → 179,757** (**+2,684 triangles**).
- **Tests:** `node --test tests/` passes (**719 tests, 719 passed, 0 failed**), including `tests/geodata.test.mjs`
  (56 landmarks, byte-for-byte offline rebuild), `tests/landmark-heights.test.cjs` (21.6 m summit, exact `scale = 1.000`,
  zero inner rotations, zero `M.steel`, unique-nearest south mullion/transom crossing, outward-wound closed slide tubes,
  gameplay `buildingContact` probes on crowns, stepped stairs, bridge columns, slide columns, open roadway & empty grass,
  tight `0.25 m` grazing joints incl. spine–Aquapark and stair–landing, and block 612 `222` non-Termy footprint digest),
  `tests/buildings-density.test.cjs`, `tests/park-paving.test.cjs`, `tests/tree-clearance.test.mjs` and
  `tests/tram-clearance.test.cjs`.

## 4. Headless Chrome browser checks

Verified on `http://127.0.0.1:8640` via headless Chrome (`--headless=new --enable-unsafe-webgpu --use-angle=metal`,
`1280×720`, own `--user-data-dir` under `.agent-task/`, cache disabled via CDP, HUD hidden, boot timed to the first-frame
`[init]` console marker):

- **WebGPU high** (`/?quality=high`, `#hud-backend = WebGPU`, canvas `1280×720`, first-frame `[init]` `8.03 s`): **0 app errors/warnings**.
- **WebGL2 low** (`/?backend=webgl&quality=low`, `#hud-backend = WebGL2`, canvas `960×540`, first-frame `[init]` `9.80 s`): **0 app errors/warnings**.

### Views checked in the browser (screenshots in untracked `.agent-task/shots/`, not committed)

- Daytime WebGPU high:
  - `01` Standing eye-height (`y = 1.6 m`) east entrance view from the stone-grey paved forecourt looking up the 16-riser shallow staircase to the pale-concrete portal gate with its plain blue wordmark band, warm sandstone facade, glazed lobby and barrel-vaulted Sports Hall clerestory behind (midday)
  - `02` South-southeast oblique view showing the east launch tower with grounded support columns, three open-profile racing chutes (blue, turquoise, ochre) and outward-wound closed terracotta spiral tube descending into the orthophoto-aligned pale-rimmed turquoise east splash basin beside the glazed Aquapark Hall (midday)
  - `03` West oblique view showing the dark-graphite Sports Hall flank, two-tier sandstone West Sauna wing, multi-loop open turquoise Wild River channel with support posts and upper-west coiled tubes, with no west rectangular basin and the preserved park tree on the right (midday)
  - `04` Close grazing view of the Sports Hall east barrel gable, arched clerestory glazing, dark fascia, and flush junction with the East Foyer roof, skylight and HVAC boxes (midday)
  - `05` Close grazing view from the west looking east along the connecting spine flat roof showing the sealed junction with the Sports Hall south wall on the left and the Aquapark north wall and sweeping sloped roof on the right (midday)
  - `06` High drone overview showing the full Termy Maltańskie complex, elevated east pedestrian bridge, broad landing, 16-riser staircase, paved forecourt beside the ul. Termalna loop, east slides and splash basin, west looping Wild River, Jezioro Maltańskie shore and surrounding Park Tysiąclecia greenery (midday)
- Midnight WebGPU high:
  - `07` Standing eye-height (`y = 1.6 m`) east entrance view at midnight showing the stairs, portal gate silhouette, and warm-lit lobby, NE stairwell and arched Sports Hall clerestory glazing
- WebGL2 low verification:
  - `08` Standing eye-height (`y = 1.6 m`) east entrance view matching shot `01` on WebGL2 low (midday)
  - `09` Close grazing Sports Hall barrel-gable / East Foyer roof view matching shot `04` on WebGL2 low (midday)
  - `10` High drone overview matching shot `06` on WebGL2 low, confirming identical massing, entrance bridge/stairs/forecourt, east basin and west Wild River (midday)
