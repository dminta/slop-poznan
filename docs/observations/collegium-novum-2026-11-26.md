# Collegium Novum UAM — 2026-11-26

Hand-modelled **Collegium Novum Uniwersytetu im. Adama Mickiewicza** (al. Niepodległości 4, built 1968 by Lech Sternal,
Witold Milewski and Zygmunt Skupniewicz) in `js/landmarks-towers.js`: a stylised late-modernist academic complex in
weathered pale-grey concrete and dark-framed horizontal window ribbons with alternating pale-concrete vertical mullions,
comprising two offset slab wings — the 7-level **Blok A** set back along ul. Kościuszki (`26.5 m` parapet, `26.25 m`
deck, rooftop penthouse `29.1 m`, mechanical vent enclosure `29.9 m`) and the 6-level **Blok B** fronting al.
Niepodległości (`22.7 m` parapet, `22.45 m` deck, rooftop penthouse `24.7 m`, mechanical curb `25.2 m`) — joined by the
2-storey **glazed entrance link** (`6.65 m`) with its projecting 1-storey **main entrance vestibule** (`4.25 m`
elevated canopy from `3.55 m` over granite steps and recessed entry glass at `w = −17.15`), the low **Blok C**
lecture-hall wing along ul. Kościuszki (`5.4 m` corridor spine and three projecting double-height lecture halls at
`7.1 / 7.1 / 7.4 m`), and the low **courtyard bridge** (`4.6 m`), framing a large **open, walkable central courtyard**
(`~19.8 × 40.8 m`) with its surviving OSM courtyard trees and a `2.55 m` south pedestrian passage.

> **Note on Biblioteka Filologiczna Novum:** The 2001–2005 glazed **Biblioteka Filologiczna Novum** to the south is a
> separate OSM building (`way/436762070`, 3 levels) outside `way/34239935` and is not part of this footprint.

## 1. Footprint, what was replaced, tram clearance, and geodata

The outline was verified in `tools/data/poz_buildings.json` (OSM © OpenStreetMap contributors, ODbL; world origin at
Ratusz `52.40856 N, 16.93401 E`) as `way/34239935` (`name="Collegium Novum"`, `building="university"`,
`building:levels="6"`, 47 vertices) and appended (preserving the exact 2-space pretty-printed formatting; diff adds only
the single element, `+213 / -0` lines) to `tools/data/poz_landmarks.json` (**55 elements** total: 46 ways, 8 relations,
1 node) from the committed `poz_buildings.json` snapshot rather than refetching via Overpass, keeping the core OSM
snapshot frozen and reproducible offline (documented in `docs/geodata.md`). `tools/data/q_poz_landmarks.overpassql`
and `tools/poz-extra.mjs` (`LANDMARK_ELEMENTS` and `LANDMARK_H`) were updated and `js/geodata.js` rebuilt offline
(**47 landmarks**, 0 query-name warnings; all 46 previously existing landmark sites retain identical transforms vs
`2abcc05`).

Area method: `GEO.landmarks['Collegium Novum'].area` is the shoelace area of the projected OSM polygon
(`tools/poz-base.mjs` `toWorld`, rounded to m²). Model coverage and outside area below are measured in the pinned
browser Three.js build by rasterizing the emitted world-space triangle union against the generated, 0.1 m-rounded
`LANDMARK_SITES['Collegium Novum'].ring` (30 vertices) at **0.25 m** cell-center resolution (world `(x, z)` raster
origin `(−908.875, 480.125)`, 4 m pad; converges at **0.10 m**, origin `(−908.95, 480.05)`, to 99.53 % / 74.01 m²):

| Landmark | OSM way | Site `(x, z)` | `w × d`, `ang` | `GEO` area | Runtime scale | Coverage / outside |
|---|---|---|---:|---:|---:|---:|
| **Collegium Novum** | `way/34239935` | `(−874.6, 546.5)` | `55.1 × 110.5 m`, `+30.7°` | 3,075 m² | `1.000` | 99.54 % (`3,061.38 / 3,075.50 m²`) / 73.56 m² (~62.5 m² rectangular ground-level plinth approximation to the 30-vertex polygon, plus granite entrance steps and facade trim/canopy) |

- **No rotated inner groups / exact `scale = 1.000`:** Every mesh is authored unrotated at the local origin in `obj`
  space (aligned with `minAreaRect` `ang = +0.5360 rad`, `+30.71°`), so Three.js `Box3.expandByObject` matches vertex
  bounds and `fitToSite` keeps `scale = (1.000, 1.000, 1.000)` and exact site origin `(−874.6, 546.5)` at runtime
  (verified directly in headless Chrome and guarded in `tests/landmark-heights.test.cjs` via direct zero-rotation /
  origin assertions).
- **OBB colliders, split vestibule, separated roof decks vs parapets, and walkable courtyard:** `fitToSite` rotates 60
  local-space colliders into flush OBBs aligned with `site.ang = +0.5360 rad`: every roofed wing separates its main body
  (`0..yRoof`) from its four raised perimeter parapet walls (`yRoof..yParapet`) so air above every recessed roof deck
  inside its parapet stays FREE; the entrance vestibule is split into its west/east side piers (`0..3.55 m`), recessed
  entry body flush with the entry glass (`w = −17.15`, `0..3.55 m`), and elevated canopy (`minY = 3.55 m`, deck
  `4.05 m`, parapet `4.25 m`) so the player walks underneath the canopy right to the glass; glazing panes sit `0.02 m`
  behind the main wall plane (`u = 12.02` on Blok A) to align with the OBB edges. Ray-derived both-sides probes against
  the gameplay `buildingContact` predicate (`js/controllers.js`, `0.48 m` circle, `1.9 m` walker height) verify exposed
  edges at `0.48 ± 0.04 m`, under-canopy entry glass, Blok B's `22.45 m` roof deck (`(−20, 22.55, 20)` FREE) and inner
  parapet face, all lower-roof decks, both Blok C lecture-hall pockets, the `2.55 m` south courtyard passage, and the
  entire open central courtyard (`u ∈ [−12.0, +7.85], w ∈ [0, 40.8]`).
- **Road & tram clearance:** Minimum `roadClearance` along the OSM outline is **9.293 m** (at `(−869.8, 607.4)`), and
  the nearest `GEO.rail` tram track centreline lies **142.530 m** away. `tests/tram-clearance.test.cjs` passes with zero
  tram tracks inside any landmark outline.

### What stood on this outline before
- The building lies inside **block 816** (`Stare Miasto`, `built 0.40`, `levels 6`, `buildings 12`, `program 2`
  university campus, `38,450 m²`). Previously `buildings.js` filled Collegium Novum's `3,075 m²` footprint with generic
  university/office buildings (bringing block 816's generic built share to `32.0%` / `26.4%` pre-office-fill) and
  blocked 5 surveyed OSM courtyard/forecourt trees.
- Adding `'Collegium Novum'` to `LANDMARK_RESERVE` (`js/buildings.js`) clears the generic buildings from the footprint
  (lowering block 816's generic built share to `19.7%` and freeing 5 surveyed OSM trees: `osmParkTrees` `25,611 → 25,616`,
  `osm` total `32,800 → 32,805`; updated in `tests/buildings-density.test.cjs`, `tests/street-tree-colliders.test.cjs`,
  and `tests/tree-distribution.test.cjs`).
- Added Polish map pin `collegiumnovum` (`Collegium Novum`, district `Centrum`) to `CITY_LANDMARKS` in
  `js/city-config.js` and removed Collegium Novum from the `docs/backlog.md` queue.

## 2. Height calibration, sampled vs modeled levels, and sources

Heights were calibrated against the dated **2024-09-17 GUGiK airborne LiDAR** elevation sheets for central Poznań
(PL-EVRF2007-NH / EPSG:2180, sheet **`N-33-130-D-d-1-2`**):
- GUGiK 2024 WMS sheet indexes:
  - [NMPT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMPT/WMS/SkorowidzeUkladEVRF2007)
  - [NMT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/WMS/SkorowidzeUkladEVRF2007)
- Direct dated ASCII grid sheets (`2024-09-17`):
  - [GUGiK NMPT 2024 (0.5 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMPT/80271/80271_1539188_N-33-130-D-d-1-2.asc)
  - [GUGiK NMT 2024 (1.0 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMT/80272/80272_1539294_N-33-130-D-d-1-2.asc)

Sampling method: OSM `way/34239935` (46 unique WGS84 vertices; 47 with closing vertex) was projected to **EPSG:2180
(PL-1992)** via transverse Mercator and raster-masked by point-in-polygon ray-casting at the 0.5 m NMPT lattice cell
centers (`12,283` interior cells; literal closed-polygon mask gives `12,285` cells; nearest cell center on the 0.5 m
NMPT grid, **bilinear interpolation** on the 1.0 m NMT grid). Ground NMT inside the footprint has unrounded median
**`74.875 m`** (rounded `74.88 m`; min `73.04 m`, max `75.49 m`), and interior `NMPT − NMT` percentiles are
`p25 = 6.87 m`, `p50 = 22.37 m`, `p75 = 25.90 m`, `p90 = 26.44 m`, `p95 = 26.79 m`, `p99 = 28.95 m`. At the Blok A
rooftop mechanical summit cell EPSG:2180 `(358641.00, 506244.50)` (local `u = +24.56, w = −8.94`), NMPT reads
**`104.81 m`**:
- against the pointwise bilinear NMT ground (`74.89 m`): **`29.92 m`**;
- against the unrounded building-interior NMT median (`74.875 m`): **`29.935 m`** (rounded `29.94 m`);
- against the `±20 m` NMT window (1,600 1.0 m cells) centred on the building site (`52.40365 N, 16.92116 E`, median
  `74.94 m`): **`29.87 m`** (centring the `±20 m` window on the summit cell `(358641.00, 506244.50)` gives median
  `74.80 m` and `30.01 m`).
The model top is set to **`29.9 m`**.

| Feature | Sampled `NMPT − NMT` (2024-09-17) | Modeled level | Basis / note |
|---|---:|---:|---|
| Blok A roof (`u = 12..27.5, w = −55..0`) | `26.21 m` med (`26.47 m` p75) | **26.5 m** parapet (`26.25 m` deck) | 7-level east slab set back from al. Niepodległości |
| Blok A rooftop penthouse (`u = 19.8..25.4, w = −17.2..−5.0`) | `28.93 m` med (`29.18 m` p90) | **29.1 m** (`28.85 m` deck) | Elevator/stair penthouse on Blok A roof |
| Blok A rooftop mechanical unit (`u = 23.2..25.0`) | **`29.92 m`** max (`29.87 m` vs site `±20 m` NMT med) | **29.9 m** | Mechanical/vent enclosure at summit |
| Blok B roof (`u = −27.5..−12, w = −11.5..54.7`) | `22.52 m` med (`22.73 m` p75) | **22.7 m** parapet (`22.45 m` deck) | 6-level west slab directly along al. Niepodległości |
| Blok B rooftop penthouse (`u = −19.4..−12.8, w = −1..7.4`) | `24.57 m` med (`25.34 m` max) | **24.7 m** + **25.2 m** curb | Elevator/stair penthouse on Blok B roof |
| Glazed entrance link (`u = −12..12, w = −11.5..0`) | `6.46 m` med (`6.62 m` p90) | **6.65 m** parapet (`6.40 m` deck) | 2-storey glazed hol wejściowy joining Blok A & B |
| Main entrance vestibule (`u = −5.8..2.7, w = −17.8..−11.5`) | `4.22 m` med (`4.29 m` p90) | **4.25 m** parapet (`4.05 m` deck) | 1-storey north entrance porch with granite steps & elevated canopy |
| Blok C corridor spine (`u = 7.85..16, w = 0..55.2`) | `4.50–5.32 m` (p25–med) | **5.4 m** parapet (`5.15 m` deck) | Low courtyard-facing lecture corridor |
| Blok C lecture halls 1 & 2 (`u = 16..24.9`) | `6.95 / 6.92 m` med (`7.09 m` p90) | **7.1 m** parapet (`6.85 m` deck) | Projecting double-height lecture halls along ul. Kościuszki |
| Blok C lecture hall 3 south (`u = 12..24.8, w = 42.2..55.2`) | `7.24 m` med (`7.74 m` p90) | **7.4 m** parapet (`7.15 m` deck) | South lecture hall along ul. Kościuszki |
| Courtyard bridge (`u = −9.45..7.85, w = 40.8..47.7`) | `4.41 m` med (`4.70 m` p75) | **4.6 m** parapet (`4.35 m` deck) | Low corridor leaving open `2.55 m` west passage |
| Central courtyard (`u = −11..7, w = 2..39`) | `0.22 m` med (`0.00 m` p25) | **Open ground** | Walkable open courtyard with surviving OSM trees |

- **Primary visual & archival sources:**
  - [Wikipedia: Collegium Novum w Poznaniu](https://pl.wikipedia.org/wiki/Collegium_Novum_w_Poznaniu) (1968 design by Lech Sternal, Witold Milewski and Zygmunt Skupniewicz; 6-upper-storey Blok A, 5-upper-storey Blok B, glazed entrance link, low Blok C lecture halls)
  - [SARP building card #816](https://obiekty.architektsarp.pl/pdf/karta%2C816) (architectural attribution and 1968 completion date)
  - [Wikimedia Commons: West view from al. Niepodległości showing Blok A, Blok B, modernist grid & Collegium Altum](https://commons.wikimedia.org/wiki/File:Pozna%C5%84_Collegium_Novum_UAM1.JPG)
  - [Wikimedia Commons: South end gable of Blok B, stairwell window strip & Biblioteka Filologiczna Novum](https://commons.wikimedia.org/wiki/File:Coll.Novum_Poznan.jpg)
- **Sampled vs modeled approximations:** Major wing roof heights, rooftop penthouse positions/heights, summit height
  (`29.9 m`), and courtyard opening are measured from 2024 GUGiK NMPT/NMT and OSM `way/34239935`. The orthogonal
  rectangular wing fits to the 30-vertex outline, the uniform `0.20–0.25 m` parapet-above-deck offsets, the stylised
  alternating mullion rhythm (`2.6 / 3.2 / 2.6 / 2.9 m`), ribbon sill/head heights, and entrance door framing are
  modelled approximations calibrated to the cited photographs.

## 3. Geometry, materials, and runtime cost

- Built in `js/landmarks-towers.js` (`buildTowerLandmarks`, Collegium Novum section) at runtime `scale = 1.000` using
  merged per-material `BufferGeometry` meshes with single outward quads for glazing panes (`M.glassLit`, carrying unique
  integer pane IDs `4001+` in `uv.x` and `0.35–0.70` lit share in `uv.y`) and roof membrane decks (`M.slate`), with
  buried faces omitted on stacked plinths, cores, spandrels, mullions, and parapets, and every core/attic volume stopped
  `0.12 m` below its roof membrane deck so each roof deck has a unique exposed top surface (zero coplanar z-fighting).
  All materials reuse shared `createLandmarkMaterials` (`M.concrete`, `M.plasterWhite`, `M.stoneGrey`, `M.granite`,
  `M.slate`, `M.darkMetal`, `M.glassLit`).
- **Exact pinned Three.js landmark-batch delta** (measured from the live `Landmarks` group in headless Chrome after
  `batchStaticGroupMeshes`, comparing against baseline `2abcc05`'s 62 meshes / 134,346 triangles):
  - **Landmark batch meshes (draw-call delta):** **62 → 62** (**+0** new landmark-batch draw calls; every material
    merges into existing city-wide landmark batches).
  - **Landmark batch triangles:** **134,346 → 137,330** (**+2,984 triangles** in pinned Three.js).
- **Tests:** `node --test tests/` passes (**710 tests, 710 passed, 0 failed**), including `tests/landmark-heights.test.cjs`
  (29.9 m height, zero-inner-rotation / site-origin / `scale = 1.000` guards, 60 OBB colliders verified with ray-hit
  derived `0.48 ± 0.04 m` probes and `1.9 m` walker height across under-canopy entry glass, canopy fascia, side piers,
  recessed glazing planes, roof decks inside parapets, lecture-hall pockets, south passage, and open courtyard, unique
  nearest-surface downward probes at all 13 roof decks confirming zero coplanar z-fighting, nearest-hit grazing joint
  probes, and `CITY_LANDMARKS` pin), `tests/tram-clearance.test.cjs`, `tests/geodata.test.mjs` (47 landmarks,
  byte-for-byte offline rebuild), `tests/buildings-density.test.cjs`, `tests/street-tree-colliders.test.cjs`, and
  `tests/tree-distribution.test.cjs`.

## 4. Headless Chrome browser checks

Verified on `http://127.0.0.1:8500` via headless Chrome (`--headless=new --enable-unsafe-webgpu --use-angle=metal`,
`1280×720`, own `--user-data-dir` under `.agent-task/`, cache disabled via CDP, `CameraSystem.update` pinned via
`Runtime.queryObjects`, HUD hidden via `#btn-toggle-hud`):

- **WebGPU high** (`/?quality=high`, `#hud-backend = WebGPU`, canvas `1280×577`): **0 console errors, 0 warnings, 0 exceptions**.
- **WebGL2 low** (`/?backend=webgl&quality=low`, `#hud-backend = WebGL2`, canvas `960×432`): **0 console errors, 0 warnings, 0 exceptions**.

### Views checked in the browser (screenshots not kept in the repo)

- Daytime WebGPU high:
  - Street level along al. Niepodległości through Park Marcinkowskiego trees showing Blok B and set-back Blok A (midday)
  - North forecourt view of the granite steps, recessed entrance doors, elevated pale canopy and 2-storey glazed link (midday)
  - East street view from ul. Kościuszki showing Blok A, two projecting Blok C lecture halls and Blok B behind (midday)
  - Inside the open central courtyard with surviving OSM trees, Blok B on the left, Blok C corridor on the right and glazed link ahead (midday)
  - Close NW grazing view across Blok B roof deck, parapet, penthouse, entrance link deck and Blok A — uniform slate decks, zero z-fighting or sky slivers (midday)
  - Opposing SE grazing view across all three Blok C lecture-hall roofs, courtyard bridge, Blok A and Blok B parapets — uniform slate decks, zero z-fighting or sky slivers (midday)
  - High SE drone overview showing the open central courtyard, all three Blok C lecture halls, courtyard bridge, Blok A, Blok B and both penthouses (midday)
- Midnight WebGPU high:
  - Street level along al. Niepodległości at midnight showing warm-lit horizontal window panes through park trees
- WebGL2 low verification:
  - Street level along al. Niepodległości midday (WebGL2 low)
  - High SE drone overview midday confirming uniform slate roof decks and zero z-fighting (WebGL2 low)
