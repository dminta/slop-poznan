# Hala Arena (Park Kasprowicza, Łazarz) — 2026-11-26

Hand-modelled **Hala Widowiskowo-Sportowa Arena** (`way/279682863`, ul. Stanisława Wyspiańskiego 33, Łazarz,
1972–1974 late-modernist circular sports and concert hall designed by Jerzy Turzeniecki after Pier Luigi Nervi's
*Palazzetto dello Sport* in Rome) in `js/landmarks-stadium.js` (`buildHalaArena`), replacing the generic facility hall
at this site while leaving Park Kasprowicza and every other `arena`-kind block in the city untouched:

- **Today's state (verified against 2024-09-17 GUGiK LiDAR, GUGiK orthophoto, Wikimedia Commons photos and the October
  2026 PIM update):** The hall is currently closed for modernisation and stands intact in its original 1974 exterior
  silhouette. In October 2026, Poznańskie Inwestycje Miejskie (PIM) signed a contract to prepare the revised
  modernisation concept and documentation (preliminary capacity ~3,500–4,500 seats), preserving the exterior dome and
  radiating buttresses. Today's weathered aluminium-sheet dome renders in matte light-grey (`M.stoneGrey`, roughness
  0.86, batched with zero mirror SSR), contrasted against the pale concrete gallery ring and 24 inclined buttresses
  (`M.concrete`), dark recessed glazing (`M.glassLit`) with four 8-leaf framed glazed entrance door banks, and the
  bronze-toned central lantern drum (`M.bronze`) topped by a blank white circular crown ring and central flagpole mast
  (`M.plasterWhite`).
- **OSM tags vs LiDAR:** `way/279682863` carries `building=commercial`, `building:levels=3`, `height=5.0`,
  `min_height=4`, `roof:shape=cone`, `name=Arena`. Both `height=5.0` and `building:levels=3` disagree with the
  2024-09-17 GUGiK NMPT − NMT measurements (`32.61 m` flagpole summit, `26.8 m` dome apex, `6.0 m` gallery terrace) and
  are overridden by the curated LiDAR height.

## 1. Footprint, neighbours, what was replaced, and geodata

The outline was verified in `tools/data/poz_buildings.json` (OSM © OpenStreetMap contributors, ODbL; world origin at
Ratusz `52.40856 N, 16.93401 E`) as `way/279682863` (38 vertices including closure, 37 distinct vertices, near-circular
radius `50.04 m`, diameter `99.9 × 100.0 m`) and appended (preserving the exact 2-space pretty-printed formatting; diff
adds only the one element, `+182 / -0` lines) to `tools/data/poz_landmarks.json` (**59 elements** total: 50 ways, 8
relations, 1 node) from the committed `poz_buildings.json` snapshot rather than refetching via Overpass, keeping the
core OSM snapshot frozen and reproducible offline (documented in `docs/geodata.md`).
`tools/data/q_poz_landmarks.overpassql` (`way(279682863);`) and `tools/poz-extra.mjs` (`LANDMARK_ELEMENTS` and
`LANDMARK_H`) were updated and `js/geodata.js` rebuilt offline (**51 landmarks**, 0 query-name warnings; all 50
previously existing landmark sites retain byte-identical transforms vs `efb7299`).

- **Neighbour distances (exact segment distance from fitted site centre `(−2853.6, 1207.1)`):** Zero shared party
  walls. The nearest neighbouring OSM building is `way/499431521` at **`80.53 m`** from fitted centre (`> 17 m` outside
  the `63.2 m` buttress anchor feet).
- **Road & tram clearance:** `roadClearance` is clear everywhere at both `r = 50 m` and `r = 63.2 m`, and the closest
  `GEO.rail` tram/rail segment lies **`236.46 m`** from fitted centre.

Area method: `GEO.landmarks['Hala Arena'].area` is the shoelace area of the projected OSM polygon (`tools/poz-base.mjs`
`toWorld`, rounded to m²). Model coverage and outside area below are measured in the pinned browser Three.js build by
rasterizing the emitted world-space triangle union against the generated, 0.1 m-rounded `LANDMARK_SITES['Hala Arena'].ring`
at **0.25 m** cell-center resolution (`16 m` pad):

| Landmark | OSM way | Site `(x, z)` | `w × d`, `ang` | `GEO` area | Runtime scale | Browser coverage / outside (0.25 m) |
|---|---|---|---:|---:|---:|---:|
| **Hala Arena** | `way/279682863` | `(−2853.6, 1207.1)` | `99.9 × 100.0 m`, `−33.12°` | 7,843 m² | `1.000` | **99.79 %** (`7,825.94 / 7,842.25 m²`, origin `(−2919.625, 1141.125)`, 37 ring verts) / `328.38 m²` (24 radiating concrete buttresses extending to `r = 63.2 m`) |

- **No rotated inner groups / exact `scale = 1.000`:** Every mesh in `obj` is authored unrotated at the local origin
  (`rotation = (0, 0, 0)`, `position = (0, 0, 0)`), so `fitToSite(..., { height: 32.6, horizontal: 1 })` keeps exact
  `scale = (1.000, 1.000, 1.000)` and exact fitted origin `(−2853.60, 1207.10)` (verified in headless Chrome and
  guarded in `tests/landmark-heights.test.cjs`).
- **Tight circular & buttress-aligned colliders (236 colliders: 20 circles + 216 rotated OBBs):**
  - Exact `c.circle` collider for the recessed circular foyer drum (`r = 44.45 m`, within `±4.5 cm` of the 48-segment
    foyer glazing everywhere, `y = 0..5.0 m`), leaving the walkway underneath the overhanging `r = 50.0 m` gallery slab
    (`minY = 5.0, maxY = 6.88 m`) **FREE**.
  - 16 stepped `c.circle` roof bands (`~1.0 m` vertical steps) sampled directly against the rendered valley dome slope
    `yValley(r)` from `10.8 m` to `26.74 m`, leaving open air directly above the rendered roof (e.g. `r = 38 m, y = 14.20 m`)
    **FREE**, plus crown lantern (`r = 3.55 m`, `26.74..29.30 m`) and flagpole mast (`r = 0.16 m`, `29.30..32.60 m`).
  - 8 continuous narrow rotated OBB slices (`width = 0.90 m`, `5 cm` radial overlap) plus grounded anchor pedestal OBB
    (`r = 60.4..63.2 m`, `width = 1.45 m`, `y = 0..0.95 m`) along every one of the 24 radiating concrete buttresses
    (exact radial orientation `cs = cos(θ_k), sn = -sin(θ_k)`), eliminating vertical/radial gaps (e.g. `r = 58 m, y = 1.40 m`
    BLOCKED).
  - Verified against gameplay `buildingContact` (`0.48 m` circle, `1.9 m` walker height) with paired ray-derived
    FREE/BLOCKED probes at vertices, mid-chords, entrance bays, oblique strip edges, along buttresses, and above the
    rendered roof in `tests/landmark-heights.test.cjs`.

### What stood on this site before (zero reshaped neighbours, `arenaBlock` and Park Kasprowicza trees preserved)
- Hala Arena sits on **block 927** (`Łazarz`, Park Kasprowicza, `built 0.11`, `levels 3`, `buildings 41`, `program 6`,
  `park 0.50`). Adding `'Hala Arena'` to post-subdivision `commitLandmarkReserves` in `js/buildings.js` suppresses only
  the generic facility hall on Hala Arena's footprint without cutting block 927's frontage frames or reshaping untouched
  neighbours.
- In an A/B `buildCityBlocks` comparison against `efb7299`, city-wide generic colliders change **51,729 → 51,726**
  (**exactly 3 removed** inside Hala Arena's footprint, **0 added**, **0 reshaped**). Every other `arena`-kind block in
  the city — blocks **50** (Sołacz, SHA-256 `0e24cdc70333f5f0`) and **215** (Stare Winogrady, SHA-256
  `f08c73502a57cb88`) — compares **byte-for-byte identical** to `efb7299` and is guarded in `tests/landmark-heights.test.cjs`.
- **Park Kasprowicza tree-crown-to-buttress clearance (exact 3D check across all 24 buttresses):** `createTreeWallChecker`
  in `js/city-config.js` and `tools/audit-tree-clearance.mjs` use exact `c.circle` distance for circular colliders and
  full OBB crown clearance against all 24 buttresses (no `noTreeWall` exemption). Evaluating all 33 park trees within
  `85 m` of centre against each buttress rib's height band (`yTop >= crownBaseY`, using `js/trees.js` `SPECIES` limb
  base heights `3.0 / 2.4 / 2.4 / 2.6 × scale` and `SPECIES_CROWN_R` `[4.53, 4.74, 6.07, 4.55] × scale`):
  - **3 south procedural trees intersect buttress ribs `k = 6, 7, 8` in 3D** and are therefore rejected by
    `isClearOfWalls` (`501 → 498` within `260 m`): `(−2843.28, 1267.77)` at `k = 6` (`77°`, chestnut `scale 0.98`,
    trunk-to-rib `2.87 m`, `crownR 5.94 m`, 3D crown-to-rib clearance **`−1.69 m`**), `(−2860.64, 1267.35)` at `k = 7`
    (`92°`, chestnut `scale 1.02`, trunk `4.21 m`, `crownR 6.17 m`, 3D clearance **`−1.23 m`**), and
    `(−2868.16, 1264.96)` at `k = 8` (`107°`, lime `scale 1.02`, trunk `2.54 m`, `crownR 4.61 m`, 3D clearance
    **`−1.03 m`**).
  - **Every surviving tree around all 24 buttresses clears all ribs and anchors with zero crown intersection** (minimum
    3D crown-to-rib clearance across the closest surviving trees: `k = 9` at `(−2892.24, 1257.43)` **`+2.60 m`**,
    `k = 10` at `(−2904.72, 1245.86)` **`+3.27 m`**, `k = 19` at `(−2846.03, 1143.60)` **`+3.62 m`**, `k = 11` **`+6.02 m`**,
    `k = 15` **`+6.72 m`**, `k = 20` **`+7.81 m`**, `k = 1` **`+8.53 m`**, `k = 2` **`+8.71 m`**, `k = 14` **`+10.53 m`**,
    `k = 5` **`+11.68 m`**, `k = 4` **`+13.31 m`**, `k = 12` **`+14.64 m`**, `k = 18` **`+15.10 m`**, `k = 3` **`+15.28 m`**,
    `k = 21` **`+16.12 m`**, `k = 16` **`+16.16 m`**, `k = 13` **`+17.42 m`**, `k = 17` **`+19.74 m`**, `k = 0` **`+21.12 m`**,
    `k = 22` **`+26.94 m`**, `k = 23` **`+36.16 m`**). Guarded in `tests/landmark-heights.test.cjs` and `tests/tree-clearance.test.mjs`.
- Added Polish map pin `halaarena` (`Hala Arena`, district `Łazarz`) to `CITY_LANDMARKS` in `js/city-config.js` and
  removed Hala Arena from the `docs/backlog.md` queue.

## 2. Height calibration, sampled vs modeled levels, and sources

Heights were calibrated against the dated **2024-09-17 GUGiK airborne LiDAR** elevation sheets for Łazarz / Park
Kasprowicza (PL-EVRF2007-NH / EPSG:2180, sheet **`N-33-130-D-d-1-1`**):
- GUGiK 2024 WMS sheet indexes:
  - [NMPT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMPT/WMS/SkorowidzeUkladEVRF2007)
  - [NMT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/WMS/SkorowidzeUkladEVRF2007)
- Direct dated ASCII grid sheets (`2024-09-17`):
  - [GUGiK NMPT 2024 (0.5 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMPT/80271/80271_1539187_N-33-130-D-d-1-1.asc)
  - [GUGiK NMT 2024 (1.0 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMT/80272/80272_1539293_N-33-130-D-d-1-1.asc)

Sampling method: `way/279682863` was projected to **EPSG:2180 (PL-1992)** via transverse Mercator and raster-masked by
point-in-polygon ray-casting at the 0.5 m NMPT lattice cell centers (nearest cell center on 0.5 m NMPT, bilinear
interpolation on 1.0 m NMT):

- **`way/279682863` (31,344 interior 0.5 m cells):**
  - Interior NMT median **`87.430 m`** (min `87.30 m`, max `87.50 m`); `NMPT − NMT` percentiles `p25 = 7.78 m`,
    `p50 = 16.05 m`, `p75 = 21.45 m`, `p90 = 24.78 m`, `p95 = 25.85 m`, `p99 = 26.74 m`.
  - Summit cell (central flagpole mast) EPSG:2180 `(356627.00, 505622.00)` (`0.22 m` from polygon centre), NMPT
    **`120.06 m`**: **`32.61 m`** pointwise (bilinear NMT `87.45 m`), **`32.62 m`** vs `±20 m` site NMT window
    (`1,600` cells around `(356627.21, 505622.07)`, median `87.44 m`), **`32.62 m`** vs `±20 m` summit NMT window
    (`1,681` cells, median `87.44 m`). Model top: **`32.60 m`**.

| Feature | Sampled `NMPT − NMT` (2024-09-17) | Modeled level | Basis / note |
|---|---:|---:|---|
| Circular gallery terrace (`r = 44..49 m`) | `5.93–6.01 m` (parapet `6.26 m`) | **6.00 m** (parapet `6.40 m`, rail `6.88 m`) | Directly sampled across all 24 mid-bay rays |
| 24 radiating concrete buttresses (`13° + k × 15°`) | `11.25 m` (`r = 41 m`) → `0.86 m` (`r = 62 m`) → `0.24 m` (`r = 63 m`) | **10.80 → 0.75 m** (anchor to `r = 63.2 m`) | Median across all 24 buttress rays |
| 24-fold pleated dome eaves (valleys / peaks) | `11.03 m` (`r = 41 m`) / `13.28–13.37 m` (`r = 43 m`) | **10.80 m** (`r = 41.2 m`) / **13.30 m** (`r = 43.8 m`) | Exact 24-bay zig-zag profile |
| Spherical-cap dome (`r = 5..35 m`) | `r = 5: 26.74 m`, `r = 20: 23.47 m`, `r = 35` valley `15.72 m` / peak `16.67 m` | `r = 3.55: 26.74 m`, `r = 20: 23.35 m`, `r = 35` valley `15.44 m` / peak `17.30 m` | Parabolic cap `26.85 − 0.00875 r²` + radial pleat blend (`−0.28 m` valley / `+0.63 m` peak at `r = 35 m`) |
| Central crown lantern drum & blank white crown ring | `27.93 m` (`r = 1..2 m`) / `28.39–29.06 m` (`r = 3 m`) | **28.00 m** / **29.30 m** | Bronze drum sharing 48-seg dome ring + blank white ring |
| Central flagpole mast (`r = 0`) | **`32.61 m`** pointwise (`32.62 m` vs `±20 m` NMT med) | **32.60 m** | Tapered white mast at dome centre |

- **Primary visual & archival sources:**
  - [PIM October 2026 update: Hala Arena — ruszają prace nad ważną dokumentacją](https://www.pim.poznan.pl/aktualnosci/informacje-biezace/hala-arena-ruszaja-prace-nad-wazna-dokumentacja) (intact exterior, current closure, contract to prepare the revised concept, preliminary 3,500–4,500 capacity)
  - [Kultura Poznań: Municipal Arena roof history](https://kultura.poznan.pl/mim/kultura/news.html?category=8&co=print&id=56253&instance=1200&lang=&parent=) (1972–1974 Jerzy Turzeniecki design and aluminium dome cladding history)
  - [Wikipedia (PL): Arena Poznań](https://pl.wikipedia.org/wiki/Arena_Pozna%C5%84) (1972–1974, 100 m diameter)
  - [GUGiK Geoportal standard-resolution orthophoto WMS](https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/StandardResolution?SERVICE=WMS&REQUEST=GetCapabilities) — queried `LAYERS=Raster`, `CRS=EPSG:4326`, `BBOX=52.3968,16.8905,52.3986,16.8937`, `800×800` JPEG (24-bay buttress layout, pleated aluminium dome, 4 paved park approaches)
  - [Wikimedia Commons: Arena Poznań exterior (RB1)](https://commons.wikimedia.org/wiki/File:Arena_Pozna%C5%84_RB1.JPG) (weathered silvery dome, 24 zig-zag eaves, triangular clerestory glazing, concrete gallery & buttresses, crown drum & flagpole)
  - [Wikimedia Commons: Arena Poznań w parku Kasprowicza na Łazarzu](https://commons.wikimedia.org/wiki/File:Arena_Pozna%C5%84_w_parku_Kasprowicza_na_%C5%81azarzu.png) (ground-floor framed glazed door bank, balustrade, buttress anchor wedges)
  - [Wikimedia Commons: Hala Arena close-up of entrance B and buttress anchor](https://commons.wikimedia.org/wiki/File:Hala_Arena_-_panoramio.jpg)

## 3. Geometry, materials, and runtime cost

- Built in `js/landmarks-stadium.js` (`buildHalaArena`) at runtime `scale = 1.000` using merged per-material
  non-indexed `BufferGeometry` with zero inner rotations, outward `M.glassLit` foyer & clerestory quads (four 8-leaf
  framed entrance door banks at South, North, SE and WSW park approaches), sealed dome overhang soffits, shared
  48-segment vertices between the dome opening and lantern drum bottom (`y = 26.74 m`), and unique exposed top surfaces
  on every deck/parapet/dome/lantern. Reuses only existing batched `createLandmarkMaterials` (`M.stoneGrey`, `M.concrete`,
  `M.glassLit`, `M.darkMetal`, `M.bronze`, `M.plasterWhite` — zero `M.steel` meshes and zero mirror SSR).
- **Exact pinned Three.js stock landmark-batch geometry delta** (measured from the live `Landmarks` group in headless
  Chrome after `batchStaticGroupMeshes`, comparing against baseline `efb7299`'s 62 batch meshes / 147,221 triangles):
  - **Stock landmark batch meshes:** **62 → 62** (**+0** new landmark batches; **+0** new materials).
  - **Stock landmark batch triangles:** **147,221 → 152,957** (**+5,736 triangles**).
  - **Whole-frame `?stats=1` render cost (paired review camera, cache disabled, includes shadows/post-processing):**
    WebGPU high (`1280×577`): `1,184.5 → 1,194.1` avg draws (~`+9.6` whole-frame draws); WebGL2 low (`960×432`):
    `612.6 → 623.0` avg draws (~`+10.4` whole-frame draws).
- **Tests:** `node --test tests/` passes (**714 tests, 714 passed, 0 failed**), including `tests/landmark-heights.test.cjs`
  (32.6 m summit, zero inner rotation, `scale = 1.000`, 236 circular + buttress OBB colliders verified with paired
  ray-derived `buildingContact` probes, sealed 48-segment crown-to-dome seam at both vertices and mid-chords, Park
  Kasprowicza tree preservation for the 3 pre-existing trees outside the footprint, and scoped SHA-256 byte-equality
  digests for blocks 50 and 215), `tests/buildings-density.test.cjs`, and `tests/geodata.test.mjs` (51 landmarks,
  byte-for-byte offline rebuild).

## 4. Headless Chrome browser checks

Verified on `http://127.0.0.1:8560` via headless Chrome (`--headless=new --enable-unsafe-webgpu --use-angle=metal`,
`1280×720`, own `--user-data-dir` under `.agent-task/`, cache disabled via CDP, `CameraSystem.update` pinned via
`Runtime.queryObjects`, HUD hidden via `#btn-toggle-hud`):

- **WebGPU high** (`/?quality=high`, `#hud-backend = WebGPU`, canvas `1280×577`, boot `8.1 s`): **0 console errors, 0 warnings, 0 exceptions**.
- **WebGL2 low** (`/?backend=webgl&quality=low`, `#hud-backend = WebGL2`, canvas `960×432`, boot `8.1 s`): **0 console errors, 0 warnings, 0 exceptions**.

### Views checked in the browser (screenshots not kept in the repo)

- Daytime WebGPU high:
  - Street-level south front view framed on the unobstructed 8-leaf framed glazed entrance door bank with projecting canopy and portal piers between two concrete buttresses under the matte light-grey pleated dome (midday)
  - Street-level oblique side view showing the radiating concrete buttress rhythm, recessed foyer glazing, pleated dome, foreground park trees and Łazarz buildings behind (midday)
  - Close grazing view of the zig-zag pleated dome eaves, sealed stoneGrey soffits, triangular clerestory glazing, gallery handrail and concrete buttress-to-valley joints (midday)
  - Close-up view (~9 m) of the matte light-grey dome (no mirror SSR), sealed 48-segment lantern-to-dome seam, bronze drum, blank white crown ring on dark posts and tapered central flagpole mast (midday)
  - High drone overview of Hala Arena and adjacent Park Kasprowicza showing the matte light-grey circular pleated dome, visible buttresses and absence of the old generic hall; block and tree clearance preservation are verified by the automated A/B tests (midday)
- Midnight WebGPU high:
  - Street-level south front view at midnight showing warm-lit M.glassLit panes across the 8-leaf framed entrance door bank, foyer and triangular clerestory glazing
- WebGL2 low verification:
  - Street-level south front view framed on the unobstructed 8-leaf framed glazed entrance door bank and matte pleated dome on WebGL2 low (midday)
  - Close-up view of the matte light-grey dome, sealed 48-segment lantern-to-dome seam, bronze drum, blank white crown ring and central flagpole mast on WebGL2 low (midday)
  - Close grazing view of the zig-zag dome eaves, sealed soffits, clerestory glazing, gallery balustrade and concrete buttresses on WebGL2 low (midday)
  - High drone overview of Hala Arena with the matte pleated dome and old generic hall absent on WebGL2 low (midday)
