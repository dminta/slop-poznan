# Stary Rynek central block landmarks — 2026-11-25

Hand-modelled the four remaining buildings of the Stary Rynek central block around the existing Ratusz and Domki
Budnicze in `js/landmarks-rynek.js`: **Waga Miejska**, **Odwach (Muzeum Powstania Wielkopolskiego 1918–1919)**,
**Wielkopolskie Muzeum Wojskowe**, and **Galeria Miejska Arsenał**. Updated on 2026-11-25 after Fix Round 3
(moved Arsenał's 2024 open-cell concrete screen and two-leaf door to the gabled north end per elevation BB, strengthened
the Odwach local-AABB shrink regression test, and corrected the north roof-start lidar row to 10.03 m sampled / 9.8 m
modeled).

## 1. Footprints, what was replaced, and geodata

All four outlines were verified in `tools/data/poz_buildings.json` (OSM © OpenStreetMap contributors, ODbL; world
origin at Ratusz 52.40856 N, 16.93401 E) and appended (preserving the original 2-space pretty-printed formatting) to
`tools/data/poz_landmarks.json` (51 elements total) from the committed `poz_buildings.json` snapshot rather than
refetching via Overpass, keeping the core OSM snapshot frozen and reproducible offline (matching the 2026-11-05
historic-landmark convention; documented in `docs/geodata.md`). `tools/data/q_poz_landmarks.overpassql` and
`tools/poz-extra.mjs` (`LANDMARK_ELEMENTS` and `LANDMARK_H`) were updated and `js/geodata.js` rebuilt offline
(43 landmarks, 0 query-name warnings).

Area method: `GEO.landmarks[name].area` is the shoelace area of the projected OSM polygon (`tools/poz-base.mjs`
`toWorld`, rounded to m²). Model coverage and outside area below are measured by rasterizing the emitted world-space
triangle union at 0.25 m against the raw OSM way polygon:

| Landmark | OSM way | Site `(x, z)` | `w × d`, `ang` | `GEO` area | Runtime scale | Coverage / outside |
|---|---|---|---:|---:|---:|---:|
| **Waga Miejska** | `way/30611685` (dup `way/343867709`) | `(−43.8, −2.6)` | `25.8 × 17.6 m`, `−12.5°` | 352 m² | `1.000` | 99.8 % / 29.4 m² (portal bay & roof eaves) |
| **Odwach** | `way/262848267` | `(−63.2, 32.9)` | `18.3 × 51.2 m`, `−5.4°` | 472 m² | `1.000` | 98.1 % / 77.9 m² (~45 m² west portico overhang/steps) |
| **Wielkopolskie Muzeum Wojskowe** | `way/35273660` | `(−24.7, 40.9)` | `14.1 × 58.9 m`, `−6.8°` | 634 m² | `1.000` | 100.0 % / 12.1 m² (fascia/parapet trim) |
| **Galeria Miejska Arsenał** | `way/35273661` (unnamed, Stary Rynek 6) | `(−44.7, 39.1)` | `14.9 × 57.4 m`, `−7.2°` | 695 m² | `1.000` | 99.5 % / 27.3 m² (fascia/parapet trim) |

- **Odwach runtime scale, outline alignment & rotated OBB colliders:** Odwach's surveyed walls run `−0.087 rad`
  (`−5.0°`) relative to its `minAreaRect` axis. Baking `rotY = −0.087` directly into vertex coordinates and normals
  inside `partsGeometry(list, rotY)` keeps every mesh unrotated in `obj` space so Three.js `Box3.expandByObject`
  measures tight vertex bounds and `fitToSite` keeps `scale = (1.000, 1.000, 1.000)` at runtime (avoiding the
  `0.813` local-AABB inflation shrink). After `fitToSite`, every Odwach collider OBB is rotated by `−0.087 rad`
  (`s.ang + alpha`) so long east/west wall colliders align flush with the walls, while four individual `0.84 × 0.84 m`
  colliders block the Tuscan column shafts and leave ~2.2 m walkable passages between and behind them (verified in
  `tests/landmark-heights.test.cjs`).

### What stood on these outlines before
- The central block is **block 668** (`x: −76.5..23.5, z: −18.5..75.5`, 6,796 m², `program: 12` civic). Because Stare
  Miasto is in `LEGACY_LAYOUT_DISTRICTS` (`js/buildings.js`), its 5 mapped `objects` and 1 `fallbackLot` were ignored.
- `buildings.js` instead filled block 668's `frames` via `RYNEK` / `rynekSides`:
  - `Stare Miasto_-49_29` (`rynekSides = { n, s, w, e }`): **11 generic pastel `rynekHouse` kamienice** (10.8–15.2 m)
    plus 1 courtyard across `x: −61.0..−37.8, z: −6.9..59.4`, standing directly on **Waga Miejska** and **Arsenał** and
    encroaching on **Odwach**'s east edge.
  - `Stare Miasto_-19_61` (`rynekSides = { s, w }`): **1 generic house** (11.4 m) at `x: −30.0..−22.9, z: 62.4..69.5`
    overlapping the south end of **Wielkopolskie Muzeum Wojskowe**, plus 1 courtyard.
  - Most of **Odwach** and **Wielkopolskie Muzeum Wojskowe** stood empty.
- Adding all four names to `LANDMARK_RESERVE` (`js/buildings.js`) clears block 668 completely (**0 generic sub-blocks
  remaining**). `city-grid.js` also drops 1 colliding Stary Rynek plaza planter (`142 → 141` citywide, 0 empty).
- Map pins with Polish diacritics were added to `CITY_LANDMARKS` in `js/city-config.js` (`wagamiejska`, `odwach`,
  `muzeumwojskowe`, `arsenal`).

## 2. Height calibration, sampled vs modeled levels, and sources

Heights were calibrated against the dated **2024-09-17 GUGiK airborne LiDAR** elevation sheets for central Poznań
(PL-EVRF2007-NH / EPSG:2180, sheet **`N-33-130-D-d-1-2`**):
- GUGiK 2024 WMS sheet indexes:
  - [NMPT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMPT/WMS/SkorowidzeUkladEVRF2007)
  - [NMT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/WMS/SkorowidzeUkladEVRF2007)
- Direct dated ASCII grid sheets (`2024-09-17`):
  - [GUGiK NMPT 2024 (0.5 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMPT/80271/80271_1539188_N-33-130-D-d-1-2.asc)
  - [GUGiK NMT 2024 (1.0 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMT/80272/80272_1539294_N-33-130-D-d-1-2.asc)

Each building's OSM polygon was sampled on the 0.5 m NMPT lattice (interior cells ≥ 1.0 m from the outline edge). The
table separates **sampled interior `NMPT − NMT` statistics** from **modeled wing/cornice levels**:

| Building | Ground NMT med | Sampled interior `NMPT − NMT` (p50 / p90 / p99 / max) | Modeled overall top & wing/cornice levels | Primary visual & archival sources |
|---|---:|---|---|---|
| **Waga Miejska** | 59.11 m | 14.28 / 21.47 / 23.04 / 23.68 m | Top **23.6 m** (sampled); modeled eaves 11.5 m, ridge 23.0 m, NE wing 14.5 m, east annex 5.9 m | 1950s design (Z. Zieliński, R. Pawulanka), built **1958–60**: [CYRYL WUIA archive](https://cyryl.poznan.pl/kolekcja/waga-miejska-powojenna-rekonstrukcja-1956-1962-dokumentacja-wuia-ump/), [west elevation c. 1965](https://cyryl.poznan.pl/content/archive/825/RkkIOyf5YnHBNQSozOwa.jpg), [southwest elevation 1968](https://cyryl.poznan.pl/content/archive/825/TPlJbzMtuEuLgNdL41Fm.jpg) |
| **Odwach** | 59.21 m | 5.27 / 6.09 / 6.85 / 7.51 m | Top **7.5 m** (sampled); modeled cornice 5.6 m, balustrade 6.65 m, N/S wings 4.9–5.9 m | 1786–87 classicist guardhouse (J. Ch. Kamsetzer): [CYRYL MKZ Odwach collection](https://cyryl.poznan.pl/kolekcja/odwach-mkz/), [1963 municipal conservator photo](https://cyryl.poznan.pl/content/archive/831/WjHT5EElSIUh546hRfWw.jpg), [2001 NW photo](https://cyryl.poznan.pl/content/archive/831/bSN1dJfCu9hezryaumxA.jpg) |
| **Wielkopolskie Muzeum Wojskowe** | 58.73 m | 8.65 / 8.82 / 8.91 / 9.83 m | Top **8.9 m** (sampled p99); modeled ground slab 3.8 m, flat roof 8.55 m / parapet 8.9 m, SW wing 8.4 m | 1959–62 modernist pavilion (J. Cieśliński et al.): [MNP visitor record](https://mnp.art.pl/profile/wizyta-wielkopolskie-muzeum-wojskowe), [city 1:100 elevation CC](https://www.estrada.poznan.pl/content/uploads/2025/02/rysunek-techniczny.pdf) |
| **Galeria Miejska Arsenał** | 58.83 m | 8.70 / 11.58 / 12.14 / 12.24 m | Top **12.1 m** (sampled p99); modeled ground slab 3.8 m, south flat roof 8.9 m, north hall 9.8 m + 3 pitched roof bays peaking at 12.1 m | 1962 twin pavilion (J. Cieśliński et al.), renovated 2024: [city 1:100 elevation BB](https://www.estrada.poznan.pl/content/uploads/2025/02/rysunek-techniczny.pdf), [2024 exterior photo](https://dynks.poznan.pl/wp-content/uploads/2024/08/rozmowa-z-markiem-wasilewskim-1-1600x1067.jpg), [2024 interior roof glazing photo](https://dynks.poznan.pl/wp-content/uploads/2024/08/rozmowa-z-markiem-wasilewskim-13-800x533.jpg), [Arsenał renovation account](https://arsenal.art.pl/exhibition/zapis-a/) |

### Arsenał northern hall lidar profile (`u = −1.0 m`, 2024-09-17 `NMPT − NMT`)

| Local `w` (m) | Sampled `NMPT − NMT` | Feature |
|---:|---:|---|
| `−27.5` | `10.03 m` | North roof start (modeled trough level: 9.8 m) |
| `−24.0` | `11.91 m` | Bay 1 ridge crest |
| `−20.5` | `9.78 m` | Valley trough between bays 1 and 2 |
| `−17.0` | `12.16 m` | Bay 2 ridge crest |
| `−13.5` | `9.84 m` | Valley trough between bays 2 and 3 |
| `−10.0` | `12.11 m` | Bay 3 ridge crest |
| `−6.5` | `~10.2 m` | South edge of northern gallery hall |

Note: Elevation BB shows a gable at one end of the elevation rather than all three pitches; the three-bay transverse
sawtooth/pitched geometry is directly measured from the 0.5 m NMPT profile above, and the 2024 interior photograph
(`rozmowa-z-markiem-wasilewskim-13`) shows glazing in the roof slopes, modelled as inset `M.glassLit` skylight bands
on the north-facing slopes.

- **Sampled vs modeled assumptions:** Overall roof tops, Arsenał's northern roof crests/troughs, and all four OSM
  footprints are directly sampled from 2024 GUGiK NMPT/NMT and OSM. Intermediate wing/cornice levels (Waga eaves
  11.5 m, Odwach cornice 5.6 m / balustrade 6.65 m, pavilion ground slab 3.8 m, Arsenał north roof-start trough 9.8 m),
  window recess/mullion depths, baluster spacing (0.42 m), simplified sculptural silhouettes, and rear courtyard/east-flank
  window rhythms where not covered by the cited elevations are modelling assumptions kept consistent with the historic
  landmarks kit.

## 3. Geometry, materials, and runtime cost

- All four models are built in `js/landmarks-rynek.js` at runtime `scale = 1.000` using merged per-material geometry
  (`parts` / `emit`: boxes, convex panels only, frustum rings) and shared `createLandmarkMaterials` (`M.*`), with
  `M.glassLit` per-pane UV seeds (`uv.x > 2000`, `uv.y = 0.45`) for warm night window lighting.
- **Exact pinned Three.js landmark-batch delta** (measured from the live `Landmarks` group in headless Chrome after
  `batchStaticGroupMeshes`, comparing against baseline `7fae3af`'s 62 meshes / 121,884 triangles):
  - **Landmark batch meshes (draw-call delta):** **62 → 62** (**+0** new landmark-batch draw calls; every material
    merges into existing city-wide landmark batches).
  - **Landmark batch triangles:** **121,884 → 128,565** (**+6,681 triangles** in pinned Three.js).
- **Tests:** `node --test tests/` passes (**706 tests, 706 passed, 0 failed**), including extended
  `tests/landmark-heights.test.cjs` (heights, real-Three.js local-AABB `Box3.expandByObject` fit-scale guard for Odwach
  verified red→green against the round-2 `0.81283` shrink, rotated wall collider alignment along the east wall, Odwach
  column-axis blocked / portico-passage walkable checks, and lit windows), `tests/geodata.test.mjs` (43 landmarks,
  byte-for-byte offline rebuild), and `tests/park-paving.test.cjs` (141 planters).

## 4. Headless Chrome browser checks

Verified on `http://127.0.0.1:8420` via headless Chrome (`--headless=new --enable-unsafe-webgpu --use-angle=metal`,
`1280×720`, cache disabled via CDP, `CameraSystem.update` pinned via `Runtime.queryObjects`, HUD hidden):

- **WebGPU high** (`/?quality=high`, `#hud-backend = WebGPU`, canvas `1280×577`): **0 console errors, 0 warnings, 0 exceptions**.
- **WebGL2 low** (`/?backend=webgl&quality=low`, `#hud-backend = WebGL2`, canvas `960×432`): **0 console errors, 0 warnings, 0 exceptions**.

### Views checked in the browser (screenshots not kept in the repo)

- Midday WebGPU high (street eye `1.6 m`, close-ups + drone):
  - Waga Miejska west gable close-up midday
  - Waga Miejska street midday
  - Odwach street midday
  - Odwach balustrade & attic close-up midday
  - Wielkopolskie Muzeum Wojskowe street midday
  - Galeria Miejska Arsenał street midday
  - Galeria Miejska Arsenał gabled north entrance & screen midday
  - Stary Rynek central block drone midday
- Midnight WebGPU high:
  - Waga Miejska west gable midnight
  - Odwach midnight
  - Stary Rynek central block drone midnight
- WebGL2 low verification:
  - Stary Rynek drone midday (WebGL2 low)
