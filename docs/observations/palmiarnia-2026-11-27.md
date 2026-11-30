# Palmiarnia Poznańska (Park Wilsona, Łazarz) — 2026-11-27

Hand-modelled **Palmiarnia Poznańska** (`way/35270118`, ul. Jana Matejki 18, Park Thomasa Woodrowa Wilsona, Łazarz;
originating in 1910/1929 and rebuilt 1982–1992 around the historic botanical collection as a 177.6 m interconnected
aluminium-and-glass greenhouse complex) in `js/landmarks-historic.js` (`buildPalmiarnia`), replacing the generic
south-frontage kamienice previously generated over its footprint on block 867 while keeping untouched street frontages
on blocks 867 and 886 and Park Wilsona's lawns, paths, ponds and trees intact:

- **Explicit time-slice decision (intact pre-construction 1982–1992 exterior):** According to
  [PIM's 19 November 2026 update](https://pim.poznan.pl/aktualnosci/informacje-biezace/rozbiorki-na-terenie-palmiarni-poznanskiej),
  active modernisation works began in November 2026 with demolition in the entrance/cloakroom/ticket zone, dismantling
  of two rear cultivation pavilions, and removal of the old boiler chimney (replaced by a temporary chimney), while the
  exhibition halls retain their collections for later glazing replacement (target partial reopening late 2028, full
  completion 2030). Because those works are temporary, the explicit scope decision for this model is the **intact
  pre-construction 1982–1992 exterior** surveyed in the 2024-09-17 GUGiK LiDAR and orthophoto, with no construction-site
  modelling. (The detached ~30 m boiler chimney at local `u = -7.34, w = -27.81` stood 6.4 m north of `way/35270118`
  beside separate building `way/697114584` and is not part of `way/35270118`.)
- **Translucent greenhouse glazing & interior planting:** All ten pitched-roof pavilions use translucent greenish-clear
  `M.greenhouseGlass` (`color: 0x9ec4b8`, `opacity: 0.44`, `roughness: 0.42`, `metalness: 0.06`, `depthWrite: false`,
  `castShadow: false`, carrying a dim cool `uInteriorGlow` night emissive since 2026-11-30, see
  [night glazing](palmiarnia-night-2026-11-30.md); 302 unique panes) framed
  by slim non-overlapping matte white/concrete mullions, transoms, rafters and sparse roof purlins (`0.07 m` bars, zero
  `M.steel` mirror SSR). Low-poly interior botanical planting beds and palm crowns (batched `M.hedge`, `M.wood`,
  `M.copper`) stand inside every pavilion strictly below the sloped roofs so green foliage reads through the panes in
  daylight on both backends.
- **Shared-wall neighbour (`way/505114890`):** The single-storey *7 kontynentów* cafe building on the north side shares
  a 3.9 m wall with Tall Pavilion 1 (`w = -21.27`, exact shared OSM vertices, `minVertDist = 0.000 m`) and was left blank
  by the generic block generator. It is modelled as a simple stylised 1-storey mass (`4.8 m`, connecting neck `4.2 m`)
  flush to Tall 1's north wall with zero gap.

## 1. Footprint, neighbours, what was replaced, and geodata

The outline was verified in `tools/data/poz_buildings.json` (OSM © OpenStreetMap contributors, ODbL; world origin at
Ratusz `52.40856 N, 16.93401 E`) as a single closed ring `way/35270118` (`building=greenhouse`, 53 vertices including
closure, 52 distinct vertices, area `4,836 m²`) and appended (preserving the exact 2-space pretty-printed formatting;
diff adds only the one element, `+250 / -0` lines) to `tools/data/poz_landmarks.json` (**60 elements** total: 51 ways,
8 relations, 1 node) from the committed `poz_buildings.json` snapshot rather than refetching via Overpass, keeping the
core OSM snapshot frozen and reproducible offline (documented in `docs/geodata.md`).
`tools/data/q_poz_landmarks.overpassql` (`way(35270118);`) and `tools/poz-extra.mjs` (`LANDMARK_ELEMENTS` and
`LANDMARK_H`) were updated and `js/geodata.js` rebuilt offline (**52 landmarks**, 0 query-name warnings; all 51
previously existing landmark sites retain byte-identical transforms vs `b1220ec`).

- **Neighbour distances:** One shared-wall neighbour (`way/505114890`, *7 kontynentów* cafe, `minVertDist = 0.000 m`,
  modelled flush to Tall 1's north wall). Other nearby north service sheds (`way/697114585` at `1.47 m`,
  `way/697114584` at `3.96 m`, `way/697114581` at `7.07 m`) do not share a wall with `way/35270118`.

Area method: `GEO.landmarks['Palmiarnia'].area` is the shoelace area of the projected OSM polygon (`tools/poz-base.mjs`
`toWorld`, rounded to m²). Model coverage and outside area below are measured in the pinned browser Three.js build by
rasterizing the emitted world-space triangle union against the generated, 0.1 m-rounded
`LANDMARK_SITES['Palmiarnia'].ring` at **0.25 m** cell-center resolution (`25 m` pad):

| Landmark | OSM way | Site `(x, z)` | `w × d`, `ang` | `GEO` area | Runtime scale | Browser coverage / outside (0.25 m) |
|---|---|---|---:|---:|---:|---:|
| **Palmiarnia** | `way/35270118` | `(−2228.6, 744.9)` | `177.6 × 48.2 m`, `+9.66°` | 4,836 m² | `1.000` | **99.68 %** (`4,821.94 / 4,837.19 m²`, origin `(−2342.875, 686.125)`, 44 ring verts) / `432.56 m²` (south main entrance vestibule `~144 m²` + flush shared-wall `way/505114890` cafe & neck `~224 m²` + north-wing link/eaves) |

- **No rotated inner groups / exact `scale = 1.000`:** Every mesh in `obj` is authored unrotated at the local origin
  (`rotation = (0, 0, 0)`, `position = (0, 0, 0)`), and `fitToSite([obj], sSite, colliders, c0, { height: 18.7,
  horizontal: 1, offset: [bc.x, bc.z] })` compensates for the north cafe's asymmetric z-extent so local `(0, 0)` lands on
  exact `(site.x, site.z)` at exact `scale = (1.000, 1.000, 1.000)` (guarded in `tests/landmark-heights.test.cjs`).
- **Tight oriented colliders (161 site-aligned OBBs):**
  - Each of the 10 pavilions emits a ground-to-lower-eave wall box plus finely stepped horizontal roof-slope bands
    (`~0.45 m` vertical steps, sampled at 70% up each step) so colliders closely follow both north and south glass
    slopes without blocking open air immediately above them (e.g. Tall 1 at `u = -57, w = 15, feetY = 5.75` is **FREE**).
  - The main entrance vestibule separates the `4.01 m` slate flat deck (`maxY = 4.01`) from the narrow `0.30 m`
    perimeter parapet rim (`minY = 4.01, maxY = 4.15`), leaving the centre of the deck at `(-19.6, 14, feetY = 4.08)`
    **FREE**, and keeps the `1.2 m` deep recessed doorway (`w = 18.00..19.20, y < 3.00`) **FREE**.
  - Verified directly against the real `js/controllers.js` `buildingContact` predicate (`0.48 m` circle, `1.9 m` walker)
    with ray-derived FREE/BLOCKED pairs near both roof slopes, the entrance deck, parapet rim and doorway recess in
    `tests/landmark-heights.test.cjs`.

### What stood on this site before, zero reserve spillover, & Park Wilsona tree preservation
- Palmiarnia sits on **block 867** (`Łazarz`, `parkName: 'Palmiarnia Poznańska'`, `built 0.36`, `levels 2`, `buildings
  23`, `park 0.35`). Using the post-subdivision `commitLandmarkReserves` pattern in `js/buildings.js` (covering
  `way/35270118`, the south entrance vestibule, the open south bay between Tall 2 and Tall 3, and the north cafe
  `way/505114890`) suppresses only overlapping generic kamienice without cutting pre-subdivision lot strips or reshaping
  untouched neighbouring lots.
- In an A/B `buildCityBlocks` comparison against `b1220ec`:
  - City-wide generic building colliders change **`51,726 → 51,702`** (**24 removed, 0 added, 0 reshaped**).
  - **Block 886** (east of Palmiarnia): **44 / 44 footprints byte-identical** to `b1220ec` (`sha256 = e23e841106f74359`,
    guarded in `tests/landmark-heights.test.cjs`).
  - **Block 867**: all **35 / 35** remaining street-frontage footprints (ul. Orzeszkowej, etc.) are byte-identical to
    `b1220ec`, with zero generic colliders inside Palmiarnia's footprint, vestibule or entrance courtyard.
- **Park Wilsona tree preservation (A/B proof vs `b1220ec`):**
  - Procedural park trees (`city-grid.js` `parkTreeSites`): **`61,489 → 61,489`** city-wide; **`125 → 125`** within
    `260 m` of Palmiarnia (**0 removed, 0 added, 0 moved — 100% identical to `b1220ec`**).
  - Surveyed OSM trees (`OSM_TREES`): all **103** OSM trees within `220 m` of Palmiarnia pass `isClearOfWalls` with zero
    rejections (`0` blocked, guarded in `tests/landmark-heights.test.cjs`).
  - Full city-wide `node tools/audit-tree-clearance.mjs`: **0 trunks inside, 0 crown wall overlaps** across all
    `118,133` collected trees (`85,340` audited city-wide).
- Added Polish map pin `palmiarnia` (`Palmiarnia Poznańska`, short `Palmiarnia`, district `Łazarz`) to `CITY_LANDMARKS`
  in `js/city-config.js` and removed Palmiarnia from the `docs/backlog.md` queue.

## 2. Height calibration, sampled vs modeled levels, and sources

Heights were calibrated against the dated **2024-09-17 GUGiK airborne LiDAR** elevation sheets for Łazarz / Park
Wilsona (PL-EVRF2007-NH / EPSG:2180, sheet **`N-33-130-D-d-1-1`**):
- GUGiK 2024 WMS sheet indexes:
  - [NMPT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMPT/WMS/SkorowidzeUkladEVRF2007)
  - [NMT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/WMS/SkorowidzeUkladEVRF2007)
- Direct dated ASCII grid sheets (`2024-09-17`):
  - [GUGiK NMPT 2024 (0.5 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMPT/80271/80271_1539187_N-33-130-D-d-1-1.asc)
  - [GUGiK NMT 2024 (1.0 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMT/80272/80272_1539293_N-33-130-D-d-1-1.asc)

Sampling convention: `way/35270118` was projected to **EPSG:2180 (PL-1992)** via transverse Mercator and raster-masked
by point-in-polygon ray-casting at the **0.5 m NMPT lattice cell centres** (`xllcenter`/`yllcenter`, exact cell-centre
NMPT minus bilinear-interpolated 1.0 m NMT):

- **`way/35270118` (19,327 interior 0.5 m cell centres):**
  - Interior NMT median **`87.19 m`** (min `86.18 m`, max `88.11 m`); `NMPT − NMT` percentiles `p25 = 6.06 m`,
    `p50 = 8.86 m`, `p75 = 12.07 m`, `p90 = 14.57 m`, `p95 = 15.90 m`, `p99 = 18.21 m`. (A single overhanging Park
    Wilsona tree at the SW corner reaches `19.22 m` and is excluded as vegetation.)
  - **Building summit (Central Palm Hall / Tall 2 ridge):** Cell centre EPSG:2180 **`(357234.0, 506073.0)`**, NMPT
    **`105.79 m`**, bilinear NMT **`86.90 m`**: **`18.89 m`** pointwise; **`18.64 m`** vs `±20 m` summit NMT window
    (`1,600` cells around `(357234.0, 506073.0)`, median **`87.15 m`**); **`18.67 m`** vs `±20 m` projected site-centre
    NMT window (`1,600` cells around `(357265.14, 506065.63)`, median **`87.12 m`**). Model top: **`18.70 m`**.

| Pavilion / Feature | Local `(u, w)` span (m) | Sampled `NMPT − NMT` (2024-09-17) | Modeled eaves / ridge |
|---|---|---:|---:|
| West End pavilion | `u -88.78..-66.72, w -11.33..+6.70` | eaves `5.1 m`, ridge `8.79–8.92 m` | **4.80 m / 8.90 m** |
| Tall 1 (West) | `u -66.72..-48.10, w -21.27..+15.57` | N `9.8 m`, ridge `14.80–15.02 m`, S `4.8–5.2 m` | **9.60 / 15.00 / 4.80 m** |
| Conn 1–2 | `u -48.10..-31.78, w -20.08..-2.69` | eaves `8.0 m`, ridge `11.17–11.34 m` | **7.60 m / 11.40 m** |
| **Tall 2 (Central Palm Hall)** | `u -31.78..-9.10, w -21.42..+9.19` | N `14.45 m`, ridge `18.53–18.89 m`, S `9.58 m` | **14.40 / 18.70 / 9.60 m** |
| Main Entrance Vestibule | `u -26.80..-12.40, w +9.19..+19.20` | flat roof `3.90–4.16 m` | **4.15 m** (deck `4.01 m`) |
| Conn 2–3 | `u -9.10..+7.80, w -20.28..-2.91` | eaves `8.0 m`, ridge `11.24–11.39 m` | **7.60 m / 11.40 m** |
| Tall 3 (Central-East) | `u +7.80..+26.19, w -21.62..+15.70` | N `10.1 m`, ridge `14.57–15.14 m`, S `5.1–5.5 m` | **9.60 / 15.00 / 4.80 m** |
| North Parallel Wing | `u +29.70..+59.83, w -24.09..-15.05` | eaves `4.1–4.4 m`, ridge `6.05–6.17 m` | **4.10 m / 6.15 m** |
| Conn 3–4 | `u +26.19..+48.66, w -11.72..+6.97` | eaves `4.8–5.1 m`, ridge `8.04–8.29 m` | **4.60 m / 8.30 m** |
| Tall 4 (East) | `u +48.66..+66.53, w -13.11..+24.09` | N `9.9 m`, ridge `14.39–14.79 m`, S `5.0–5.5 m` | **9.60 / 14.80 / 4.80 m** |
| East End pavilion | `u +66.53..+88.78, w -15.35..+3.26` | eaves `4.5–5.4 m`, ridge `8.25–8.42 m` | **4.60 m / 8.40 m** |
| *7 kontynentów* cafe (`way/505114890`) | `u -66.12..-45.71, w -35.45..-25.28` | `4.59–5.65 m` (north edge shaded by trees) | **4.80 m** (neck `4.20 m`) |

- **Primary visual & archival sources:**
  - [PIM 19 November 2026 update: Rozbiórki na terenie Palmiarni Poznańskiej](https://pim.poznan.pl/aktualnosci/informacje-biezace/rozbiorki-na-terenie-palmiarni-poznanskiej) (November 2026 demolition of entrance/cloakroom/rear cultivation pavilions and old chimney; basis for explicit pre-construction exterior time slice)
  - [Palmiarnia Poznańska official site](https://www.palmiarnia.poznan.pl/) (12-pavilion complex, ~4,600 m² area, 46,000 m³ volume, ~18 m date palm in the subtropical pavilion)
  - [Wikipedia (PL): Palmiarnia Poznańska](https://pl.wikipedia.org/wiki/Palmiarnia_Pozna%C5%84ska) (1910/1929 origins, 1982–1992 envelope-method reconstruction)
  - [GUGiK Geoportal standard-resolution orthophoto WMS](https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/StandardResolution?SERVICE=WMS&REQUEST=GetCapabilities) — queried `LAYERS=Raster`, `CRS=EPSG:4326`, `BBOX=52.4012,16.8995,52.4026,16.9030`, `1000×650` JPEG
  - [Wikimedia Commons: Palmiarnia Poznań RB1](https://commons.wikimedia.org/wiki/File:Palmiarnia_Pozna%C5%84_RB1.JPG)
  - [Wikimedia Commons: Palmiarnia Poznańska](https://commons.wikimedia.org/wiki/File:Palmiarnia_Pozna%C5%84ska.JPG)
  - [Wikimedia Commons: Palmiarnia w Poznaniu – południowe skrzydło](https://commons.wikimedia.org/wiki/File:Palmiarnia_w_Poznaniu_-_po%C5%82udniowe_skrzyd%C5%82o.jpg)
  - [Wikimedia Commons: Palmiarnia w Poznaniu – północne skrzydło](https://commons.wikimedia.org/wiki/File:Palmiarnia_w_Poznaniu_-_p%C3%B3%C5%82nocne_skrzyd%C5%82o.jpg)

## 3. Geometry, materials, and runtime cost

- Built in `js/landmarks-historic.js` (`buildPalmiarnia`) at runtime `scale = 1.000` using merged per-material
  non-indexed `BufferGeometry` (`parts` / `emit`) with zero inner rotations, 302 translucent `M.greenhouseGlass` wall,
  gable and pitched-roof panes, 23 opaque `M.glassLit` entrance/cafe panes, trimmed non-overlapping white/concrete
  framing bars (`0.07 m`, zero duplicate coplanar crossing faces, buried shared pavilion wall faces omitted), and
  batched interior botanical planting beds and palm crowns (`M.hedge`, `M.wood`, `M.copper`). Zero `M.steel` meshes and
  zero mirror SSR.
- **Exact pinned Three.js stock landmark-batch geometry delta** (measured from the live `Landmarks` group in headless
  Chrome after `batchStaticGroupMeshes`, comparing against baseline `b1220ec`'s 62 batch meshes / 152,957 triangles):
  - **Stock landmark batch meshes:** **62 → 63** (**+1** shared translucent `M.greenhouseGlass` batch).
  - **Stock landmark batch triangles:** **152,957 → 160,187** (**+7,230 triangles** including interior palms and foliage).
- **Tests:** `node --test tests/` passes (**715 tests, 715 passed, 0 failed**), including `tests/landmark-heights.test.cjs`
  (18.7 m summit, zero inner rotation, `scale = 1.000`, `M.greenhouseGlass` + interior foliage, zero `M.steel`, 161 OBB
  colliders verified with the real `js/controllers.js` `buildingContact` predicate on ray-derived slope/deck/recess
  pairs, 13 downward unique-surface probes, 5 side-on crossing uniqueness probes, 5 grazing joint probes, block 886
  byte-identical `44/44` digest, block 867 `35/35` untouched street-frontage preservation, and all 103 Park Wilsona OSM
  trees clear), `tests/landmarks-historic.test.cjs` (18 historic landmarks, 1,455 `M.glassLit` panes),
  `tests/geodata.test.mjs` (52 landmarks, byte-for-byte offline rebuild), and `tools/audit-tree-clearance.mjs` (0 trunks
  inside, 0 crown overlaps).

## 4. Headless Chrome browser checks

Verified on `http://127.0.0.1:8580` via headless Chrome (`--headless=new --enable-unsafe-webgpu --use-angle=metal`,
`1280×720`, own `--user-data-dir` under `.agent-task/`, cache disabled via CDP, `CameraSystem.update` pinned via
`Runtime.queryObjects`, HUD hidden via `#btn-toggle-hud`):

- **WebGPU high** (`/?quality=high`, `#hud-backend = WebGPU`, canvas `1280×577`, boot `8.5 s`): **0 console errors, 0 warnings, 0 exceptions**.
- **WebGL2 low** (`/?backend=webgl&quality=low`, `#hud-backend = WebGL2`, canvas `960×432`, boot `9.9 s`): **0 console errors, 0 warnings, 0 exceptions**.

### Views checked in the browser (screenshots not kept in the repo)

- Daytime WebGPU high:
  - Street-level south front view showing the buff-brick entrance vestibule with four glazed door panels and flanking slots below translucent greenish glasshouse walls, slim white framing, and visible interior greenery and palm crowns (midday)
  - Street-level oblique south-west view along the stepped translucent pavilions, south entrance vestibule, street trees and park lawn on the right (midday)
  - North courtyard view showing the 7 kontynentów cafe mass, its connecting neck meeting Tall Pavilion 1's north wall, and interior palms visible through the translucent north glazing (midday)
  - Close grazing view of the central hall south eave, catwalk rail, translucent sloped glazing with visible interior greenery, and the entrance vestibule's matte slate flat deck (midday)
  - Close grazing view of the 18.7 m central hall ridge cap, sparse slim roof bars, translucent roof panes and interior palm crowns (midday)
  - High drone overview of the stepped translucent glasshouse roof run, entrance vestibule, northern ul. Orzeszkowej street wall behind and Park Wilsona foreground (midday)
- Midnight WebGPU high:
  - Street-level south front view at midnight showing warm-lit glasshouse wall and roof bays and illuminated entrance doors and flanking windows
- WebGL2 low verification:
  - Street-level south front view showing translucent greenish glazing, visible interior foliage and buff-brick entrance vestibule on WebGL2 low (midday)
  - Close grazing view of the central hall eave, catwalk rail, translucent glazing with interior foliage and entrance deck on WebGL2 low (midday)
  - High drone overview of the stepped translucent glasshouse roof run and Park Wilsona foreground on WebGL2 low (midday)
