# Kościół Najświętszego Zbawiciela — 2026-11-25

Hand-modelled **Kościół Najświętszego Zbawiciela** (ul. Aleksandra Fredry 11b, formerly St. Paul's, 1866–69, Friedrich
August Stüler / Juliusz Hochberger) in `js/landmarks-historic.js`: a stylised neo-Gothic red-brick three-aisled hall
church with a single tall west spire, stepped flank buttresses with pinnacles, tall pointed lancet windows, patinated
green copper nave/pavilion/apse roofs, flanking west entrance pavilions, twin front and east gables with circular oculi,
octagonal brick belfry with eight gablets, and slender dark slate octagonal spire topped by a 2.6 m iron cross.

## 1. Footprint, what was replaced, and geodata

The outline was verified in `tools/data/poz_buildings.json` (OSM © OpenStreetMap contributors, ODbL; world origin at
Ratusz `52.40856 N, 16.93401 E`) as `way/45838061` (`name="Kościół pw. Najświętszego Zbawiciela"`, 114 vertices) and
appended (preserving the exact 2-space pretty-printed formatting; diff adds only the single element) to
`tools/data/poz_landmarks.json` (**52 elements** total: 43 ways, 8 relations, 1 node) from the committed
`poz_buildings.json` snapshot rather than refetching via Overpass, keeping the core OSM snapshot frozen and reproducible
offline (documented in `docs/geodata.md`). `tools/data/q_poz_landmarks.overpassql` and `tools/poz-extra.mjs`
(`LANDMARK_ELEMENTS` and `LANDMARK_H`) were updated and `js/geodata.js` rebuilt offline (**44 landmarks**, 0 query-name
warnings).

Area method: `GEO.landmarks['Kościół Najświętszego Zbawiciela'].area` is the shoelace area of the projected OSM polygon
(`tools/poz-base.mjs` `toWorld`, rounded to m²). Model coverage and outside area below are measured in the pinned
browser Three.js build by rasterizing the emitted world-space triangle union at **0.25 m** cell-center resolution
(world `(x, z)` raster origin `(−928.75, −102.25)`, 4 m pad around the raw 114-vertex OSM polygon; converges at
**0.05 m**, origin `(−928.65, −102.10)`, to 98.82 % / 54.76 m²):

| Landmark | OSM way | Site `(x, z)` | `w × d`, `ang` | `GEO` area | Runtime scale | Coverage / outside |
|---|---|---|---:|---:|---:|---:|
| **Kościół Najświętszego Zbawiciela** | `way/45838061` | `(−907.3, −76.8)` | `22.3 × 43.8 m`, `−35.5°` | 755 m² | `1.000` | 98.81 % (`746.13 / 755.13 m²`) / 55.06 m² (eaves overhangs, steps, buttress projections) |

- **No rotated inner groups / exact `scale = 1.000`:** The church's walls are axis-aligned with its `minAreaRect` frame
  (`ang = −0.6189 rad`, `−35.46°`), and every mesh is authored unrotated in `obj` space (measured pinned-Three.js local
  envelope `22.30 × 43.74 × 62.60 m`), so Three.js `Box3.expandByObject` measures tight vertex bounds and `fitToSite`
  keeps `scale = (1.000, 1.000, 1.000)` at runtime (verified directly in headless Chrome and guarded in Node by an
  emulation of Three.js local-AABB `Box3.expandByObject` semantics in `tests/landmark-heights.test.cjs`).
- **OBB wall, tower, and buttress colliders:** `fitToSite` rotates all 31 local-space colliders derived from masonry
  dimensions (main hall nave, all 10 flank buttresses, west tower shaft + 4 corner buttresses + 2 front diagonal spurs
  leaving the central portal step free, 2 west entrance pavilions, 3 inscribed octagonal east apse boxes + 2 apse end
  buttresses, 2 east sacristies + 4 sacristy corner buttresses) into flush OBBs aligned with `site.ang = −0.6189 rad`.

### What stood on this outline before
- The church lies inside **block 525** (`x: −958.0..−697.5, z: −323.0..1.5`, Centrum, `stats: [0.33, 5, 44, 0]`).
  `GEO.blockObjects[525]` carried the church's oriented envelope (`−907.3, −76.8, 43.8 × 22.3 m, 1 level, sacral`), but
  because Centrum uses perimeter-block frontage layouts, `buildings.js` generated **5 generic 4–5 storey kamienice and
  oficyny** (`11.4–17.6 m` tall) directly across the church footprint along ul. Fredry (`(−914.8, −65.0)`,
  `(−909.5, −78.7)`, `(−902.5, −55.6)`, `(−890.2, −64.3)`, `(−927.5, −71.1)`).
- Adding `'Kościół Najświętszego Zbawiciela'` to `LANDMARK_RESERVE` (`js/buildings.js`) clears all 5 overlapping generic
  buildings from the footprint (verified by `tests/landmarks-historic.test.cjs`).
- Added Polish map pin `kosciolzbawiciela` (`Kościół Najświętszego Zbawiciela`, short `Zbawiciel`, district `Centrum`)
  to `CITY_LANDMARKS` in `js/city-config.js`; the `teatr` teleport on ul. Fredry remains intact.

## 2. Height calibration, sampled vs modeled levels, and sources

Heights were calibrated against the dated **2024-09-17 GUGiK airborne LiDAR** elevation sheets for central Poznań
(PL-EVRF2007-NH / EPSG:2180, sheet **`N-33-130-D-d-1-2`**):
- GUGiK 2024 WMS sheet indexes:
  - [NMPT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMPT/WMS/SkorowidzeUkladEVRF2007)
  - [NMT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/WMS/SkorowidzeUkladEVRF2007)
- Direct dated ASCII grid sheets (`2024-09-17`):
  - [GUGiK NMPT 2024 (0.5 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMPT/80271/80271_1539188_N-33-130-D-d-1-2.asc)
  - [GUGiK NMT 2024 (1.0 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMT/80272/80272_1539294_N-33-130-D-d-1-2.asc)

Sampling method: OSM `way/45838061` (114 WGS84 vertices) was projected to **EPSG:2180 (PL-1992)** via transverse
Mercator and raster-masked by point-in-polygon ray-casting at the 0.5 m NMPT lattice cell centers (`3,014` interior
cells; nearest cell center on the 0.5 m NMPT grid, **bilinear interpolation** on the 1.0 m NMT grid). Ground NMT inside
the footprint has median **`74.64 m`** (min `74.42 m`, max `74.79 m`), and interior `NMPT − NMT` percentiles are
`p50 = 20.19 m`, `p75 = 23.19 m`, `p90 = 25.18 m`, `p95 = 32.95 m`, `p99 = 48.86 m`. At the spire summit cell
EPSG:2180 `(358599.00, 506834.50)`, NMPT reads **`134.54 m`**; against the pointwise bilinear NMT ground of
**`74.685 m`**, pointwise `NMPT − NMT` is **`59.85 m`**, whereas against the surrounding tower-window NMT median of
**`74.58 m`** (1.0 m NMT cells in the `±20 m` window `E ∈ [358579, 358619], N ∈ [506814.5, 506854.5]` spanning the
tower and ul. Fredry forecourt), the same `134.54 m` peak is **`59.96 m`**. Both terrain references support the
modelled `60.0 m` slate tip and `62.6 m` cross tip.

| Feature | Sampled `NMPT − NMT` (2024-09-17) | Modeled level | Basis / note |
|---|---:|---:|---|
| Hall nave eaves (`u = ±9, w = −12..+13`) | `16.0–16.8 m` (med `16.4 m`) | **16.4 m** | Directly sampled along both flanks |
| Hall nave ridge (`u = 0, w = −12..+13`) | `24.9–25.3 m` (med `25.2 m`) | **25.2 m** | Directly sampled along full 25 m ridge |
| West front flanking gables (`u = ±6, w = +15`) | `26.4–26.8 m` | **26.6 m** | Directly sampled twin gables with oculi |
| West entrance pavilions (`u = ±6, w = +17..+19`) | `10.4–11.3 m` | **11.2 m** | Sampled copper cap apex; eaves `7.6 m` modeled |
| East central gable (`u = 0, w = −14`) | `31.9 m` | **31.5 m** | Sampled central east gable (+ `1.1 m` gable cross) |
| East flanking aisle gables (`u = ±6..9, w = −13..−14`) | `23.5–24.8 m` | **24.5 m** | Directly sampled |
| East polygonal apse (`u = 0, w = −20..−15`) | `16.8–22.1 m` | **21.8 m** | Sampled copper roof peak; eaves `14.5 m` modeled |
| East flanking sacristies (`u = ±6..9, w = −18..−15`) | `6.9–8.6 m` | **8.4 m** | Sampled copper hip apex; eaves `6.2 m` modeled |
| West tower square shaft cornice (`r ≈ 2.5–3.2 m`) | `33.1–36.2 m` (corners) | **34.0 m** | Shaft cornice `34.0 m`, 4 corner pinnacles to `39.2 m` |
| Octagonal brick belfry (`r ≈ 2.0–2.5 m`) | `41.2–44.6 m` | **43.2 m** | Belfry drum to `43.2 m`, 8 gablets to `45.2 m` |
| Octagonal dark slate spire tip (`r = 0..1.0 m`) | `52.6 m` (`r=1 m`) → `56.1 m` (`r=0.5 m`) → **`59.85 m`** pointwise (`59.96 m` vs tower-window median) | **60.0 m** | Linear `7.4 m/m` cone peaking at `60.0 m` (Wikipedia's `70 m` infobox figure is not supported by the 2024 lidar) |
| Iron spire cross | Not resolved on 0.5 m grid | **62.6 m** | Documented `2.6 m` cross above the `60.0 m` spire apex |

- **Primary visual & archival sources:**
  - [Wikipedia: Kościół Najświętszego Zbawiciela w Poznaniu](https://pl.wikipedia.org/wiki/Ko%C5%9Bci%C3%B3%C5%82_Naj%C5%9Bwi%C4%99tszego_Zbawiciela_w_Poznaniu) (1866–69, F. A. Stüler / J. Hochberger, red brick, 2.6 m spire cross, rose window above portal)
  - [Wikimedia Commons: West front & flank 2017](https://commons.wikimedia.org/wiki/File:Ko%C5%9Bci%C3%B3%C5%82_Naj%C5%9Bwi%C4%99tszego_Zbawiciela_Pozna%C5%84_2017.jpg) (red brick, dark clinker trim, green patinated copper nave/pavilion roofs, dark slate octagonal spire, clock faces, twin front & rear gables with oculi)
  - [Wikimedia Commons: Oblique view from ul. Fredry](https://commons.wikimedia.org/wiki/File:Ko%C5%9Bci%C3%B3%C5%82_Naj%C5%9Bwi%C4%99tszego_Zbawiciela_Pozna%C5%84.JPG)
  - [Wikimedia Commons: Side entrance portal detail](https://commons.wikimedia.org/wiki/File:Pozna%C5%84._Ko%C5%9Bci%C3%B3%C5%82_Naj%C5%9Bwi%C4%99tszego_Zbawiciela_(01).jpg)
- **Sampled vs modeled assumptions:** Overall roof eaves, nave ridge, front/east gables, pavilion/apse/sacristy peaks,
  tower shaft/belfry levels, spire slope/apex, and the 114-vertex OSM outline are directly measured from 2024 GUGiK
  NMPT/NMT and OSM. Window sill/head heights, mullion counts, buttress setback heights (`9.6 m`), pavilion/apse/sacristy
  eaves (`7.6 / 14.5 / 6.2 m`), clock dial diameter (`2.1 m`), and stylised wimperga/oculus proportions are modelling
  assumptions calibrated to the cited photographs and kept consistent with `js/landmarks-historic.js`.

## 3. Geometry, materials, and runtime cost

- Built in `js/landmarks-historic.js` (`buildZbawiciel`) at runtime `scale = 1.000` using merged per-material geometry
  (`parts` / `emit`) and shared `createLandmarkMaterials` (`M.brick`, `M.clinker`, `M.copper`, `M.slate`,
  `M.sandstone`, `M.darkMetal`, `M.wood`, `M.stoneGrey`, `M.plasterWhite`, `M.glassLit`), with `M.glassLit` carrying
  per-pane UV seeds (`+38` panes; `986 → 1,024` across `landmarks-historic.js`) and the `0.20` church lit share.
- **Exact pinned Three.js landmark-batch delta** (measured from the live `Landmarks` group in headless Chrome after
  `batchStaticGroupMeshes`, comparing against baseline `d323a45`'s 62 meshes / 128,565 triangles):
  - **Landmark batch meshes (draw-call delta):** **62 → 62** (**+0** new landmark-batch draw calls; every material
    merges into existing city-wide landmark batches).
  - **Landmark batch triangles:** **128,565 → 131,170** (**+2,605 triangles** in pinned Three.js).
- **Tests:** `node --test tests/` passes (**707 tests, 707 passed, 0 failed**), including `tests/landmark-heights.test.cjs`
  (heights `62.6 / 60.0 / 25.2 m`, Node emulation of Three.js local-AABB `Box3.expandByObject` fit-scale semantics,
  both-sides OBB boundary checks across nave walls, all 10 flank buttresses, west tower shaft/spurs, pavilions, east
  apse and sacristies, `CITY_LANDMARKS` pin and `teatr` teleport), `tests/landmarks-historic.test.cjs` (12
  historic landmarks, ≥ 75 % footprint coverage, 0 generic buildings inside footprint, 0 roadway penetrations, 1,024
  unique lit window panes), and `tests/geodata.test.mjs` (44 landmarks, byte-for-byte offline rebuild).

## 4. Headless Chrome browser checks

Verified on `http://127.0.0.1:8440` via headless Chrome (`--headless=new --enable-unsafe-webgpu --use-angle=metal`,
`1280×720`, own `--user-data-dir` under `.agent-task/`, cache disabled via CDP, `CameraSystem.update` pinned via
`Runtime.queryObjects`, HUD hidden):

- **WebGPU high** (`/?quality=high`, `#hud-backend = WebGPU`, canvas `1280×577`): **0 console errors, 0 warnings, 0 exceptions**.
- **WebGL2 low** (`/?backend=webgl&quality=low`, `#hud-backend = WebGL2`, canvas `960×432`): **0 console errors, 0 warnings, 0 exceptions**.

### Views checked in the browser (screenshots not kept in the repo)

- Daytime WebGPU high:
  - West portal, stone steps, rose window & flanking entrance pavilions (street eye 1.6 m, golden hour)
  - West upper front & spire from ul. Fredry (street eye 1.6 m, midday)
  - Oblique side flank, buttresses & tower from ul. Fredry (street eye 1.6 m, midday)
  - View from Teatr Wielki down ul. Fredry showing Teatr Wielki, Collegium Maius & Zbawiciel
  - East polygonal apse, sacristies & east gables
  - Drone overview over ul. Fredry & Dzielnica Cesarska
- Midnight WebGPU high:
  - Side flank midnight (lit lancet & oculus windows)
  - Drone overview midnight
- WebGL2 low verification:
  - West front midday (WebGL2 low)
  - Drone overview midday (WebGL2 low)
