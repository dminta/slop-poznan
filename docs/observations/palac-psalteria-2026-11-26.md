# Pałac Arcybiskupi and Psałteria (Ostrów Tumski) — 2026-11-26

Hand-modelled **Pałac Arcybiskupi** (`way/442010243`, ul. Ostrów Tumski 1, 1852–1854 late-Classical main west wing
attributed by the National Heritage Institute to Juliusz Salkowski or Gustaw Schulz, authorship uncertain, with older
north gate wing, east wing, low dark-grey-roofed south annex and adjoining southern outbuilding `way/238042132`) and
**Psałteria** (`way/50350284`, ul. Ostrów Tumski 9, 1518 late-Gothic brick house of the cathedral psalmists founded by
Bishop Jan Lubrański, rebuilt 1948, restored 2016) in `js/landmarks-historic.js` as two separate landmark sites on
Ostrów Tumski, leaving Katedra, Kościół NMP in Summo and Brama Poznania untouched:

- **Pałac Arcybiskupi:** warm yellow-ochre plaster (`M.plasterOchre`) with off-white rusticated corner quoins, string
  courses, closed-top dentil cornices, window frames and classical porticos (`M.plasterWhite`), dark clinker plinth and
  chimneys (`M.clinker`), verdigris patinated green copper roofs (`M.copper`, verified against 2025 photos and GUGiK
  orthophoto) on the three main wings, and dark-grey `M.slate` on the low east-south annex and adjoining southern
  outbuilding (`way/238042132`). The west main wing (`12.8 m` eaves, `16.0 m` hipped ridge, chimneys to `17.9 m`) faces
  the Cathedral across its forecourt with a 3-bay central avant-corps, an open 4-column Ionic portico over a stepped
  granite entrance platform supporting a `6.0 m` balcony slab with wrought-iron railings, three arched piano-nobile
  windows and two arched niches holding white marble statues of Sts. Peter and Paul. The lower north gate wing (`9.2 m`
  eaves, `11.8 m` ridge) fronts ul. Ostrów Tumski with a monumental two-storey columned gate portal, arched dark-wood
  carriage gate, stepped attic and sculpted white coat-of-arms cartouche; its entrance approach is registered in
  `entranceClearances` so procedural street trees shift clear of the portal. The east wing shares the `9.2 / 11.8 m`
  L-mitred copper roof in its northern section and steps down to a low 1-storey `4.0 / 6.0 m` dark-grey-roofed annex
  along its southern 28 m, connected by a `1.87 m` masonry wall (`3.2 m` tall) to the simple ochre-plaster / dark-grey
  hipped-roof southern outbuilding (`way/238042132`, `3.8 / 5.4 m`), framing an open, walkable U-shaped central
  courtyard.
- **Psałteria:** 3-storey rectangular late-Gothic house in warm buff/tan weathered brickwork (`M.sandstone`, matching
  the 2018–2019 Wikimedia Commons photographs and clearly distinct from the terracotta red roof, with `M.brick`
  segmental window arches, hoods, plinth and flat dark-brick gable blende panels) under a steep red clay-tile gabled
  roof (`M.tileRed`, `12.0 m` eaves, `20.0 m` ridge) flanked by two 4-tier stepped Gothic gables (`21.1 m` masonry
  peaks with brick step pinnacles, recessed blendes, two tiny attic windows and `21.4 m` iron weathervane finials) and
  two brick ridge chimneys (`21.4 m` north, `21.2 m` south) with rectangular brick caps. The 7-bay east facade facing
  Kościół NMP in Summo and the Cathedral carries a central pointed-arch Gothic wood portal with pointed-arch windows
  directly above it on the 2nd and 3rd floors.

> **Note on today's state vs brief:**
> - **Psałteria ground floor & masonry tone:** Today's Psałteria has **no open ground-floor arcade** (confirmed by
>   2018–2019 Wikimedia Commons photographs taken after the 2016 restoration). Its long east facade facing Kościół NMP in
>   Summo and the Cathedral is a solid 3-storey buff/tan brick wall with a central pointed-arch Gothic portal and pointed
>   upper windows, flanked by three rectangular window bays on each side. The model reflects today's un-arcaded facade
>   and buff/tan masonry contrasting against the red clay-tile roof.
> - **Pałac Arcybiskupi roofs, east-south annex & southern outbuilding:** Current 2025 photographs and GUGiK's
>   orthophoto show **patinated green copper** roofs on the west, north and east-north wings and a **dark-grey** roof on
>   the low 1-storey `4.0 / 6.0 m` east-south annex (`u ∈ [+21.35, +28.21], w ∈ [-1.80, +26.21]`). Across the `1.87 m`
>   south-east seam to `way/238042132`, 2024 LiDAR reads `2.6–3.7 m` and the NID record describes connected southern
>   outbuildings; `way/238042132` (`3.8 / 5.4 m`, dark-grey hipped roof) and its `3.2 m` connector wall are modelled
>   flush to the annex.

## 1. Footprints, neighbours, what was replaced, and geodata

Both outlines were verified in `tools/data/poz_buildings.json` (OSM © OpenStreetMap contributors, ODbL; world origin at
Ratusz `52.40856 N, 16.93401 E`) as `way/442010243` (`name="Pałac Arcybiskupi"`, `addr:housenumber=1`, 46 vertices) and
`way/50350284` (`name="Psałteria"`, `addr:housenumber=9`, 5 vertices) and appended (preserving the exact 2-space
pretty-printed formatting; diff adds only the two elements, `+256 / -0` lines) to `tools/data/poz_landmarks.json`
(**58 elements** total: 49 ways, 8 relations, 1 node) from the committed `poz_buildings.json` snapshot rather than
refetching via Overpass, keeping the core OSM snapshot frozen and reproducible offline (documented in `docs/geodata.md`).
`tools/data/q_poz_landmarks.overpassql` and `tools/poz-extra.mjs` (`LANDMARK_ELEMENTS` and `LANDMARK_H`) were updated
and `js/geodata.js` rebuilt offline (**50 landmarks**, 0 query-name warnings; all 48 previously existing landmark sites
retain byte-identical transforms vs `7a64ac3`).

- **Neighbour distances (raw `poz_buildings.json` polygons in world frame):** Neither building shares an OSM party wall.
  For Pałac Arcybiskupi (`way/442010243`), the nearest neighbouring OSM polygons are the southern outbuilding
  `way/238042132` (`1.87 m` across the south-east seam, modelled with its `3.2 m` connector wall) and Katedra
  (`way/279545051`, `15.39 m` west). For Psałteria (`way/50350284`), the nearest neighbouring OSM polygons are
  `way/50350282` (`12.59 m` north) and Kościół NMP in Summo (`way/238040916`, **`16.46 m`** polygon-to-polygon east).
  Neither outline overlaps any existing Ostrów Tumski landmark.

Area method: `GEO.landmarks[name].area` is the shoelace area of the projected OSM polygon (`tools/poz-base.mjs`
`toWorld`, rounded to m²). Model coverage and outside area below are measured in the pinned browser Three.js build by
rasterizing the emitted world-space triangle union against the generated, 0.1 m-rounded `LANDMARK_SITES[name].ring` at
**0.25 m** cell-center resolution (4 m pad):

| Landmark | OSM way | Site `(x, z)` | `w × d`, `ang` | `GEO` area | Runtime scale | Browser coverage / outside (0.25 m) |
|---|---|---|---:|---:|---:|---:|
| **Pałac Arcybiskupi** | `way/442010243` | `(1068.0, −299.5)` | `56.9 × 52.7 m`, `+15.05°` | 1,578 m² | `1.000` | 99.44 % (`1,560.63 / 1,569.38 m²`, origin `(1033.125, −336.875)`, 17 ring verts) / 81.06 m² (cornices, portico/gate steps) |
| **Psałteria** | `way/50350284` | `(859.4, −270.8)` | `11.1 × 26.5 m`, `+19.98°` | 293 m² | `1.000` | 100.00 % (`292.19 / 292.19 m²`, origin `(845.125, −289.875)`, 4 ring verts) / 13.13 m² (5 cm eave overhangs, plinth/window hoods) |

- **No rotated inner groups / exact `scale = 1.000`:** Every mesh in both `obj` groups is authored unrotated at the
  local origin (`rotation = (0, 0, 0)`, `position = (0, 0, 0)`), so `fitToSite` keeps `scale = (1.000, 1.000, 1.000)`
  and exact fitted origins `(1068.00, −299.50)` and `(859.40, −270.80)` (verified in headless Chrome and guarded in
  `tests/landmark-heights.test.cjs`).
- **Tight OBB colliders:** `fitToSite` turns every collider to `site.ang`.
  - *Pałac Arcybiskupi* (**43 OBB colliders**: 39 palace + 4 southern outbuilding/connector): walls to eave height
    (`12.8 m` west + projecting avant-corps to `u = −26.12`, `9.2 m` north & east-north, `4.0 m` east-south annex),
    banded roof slopes (`13.9/15.0/16.0 m`, `10.5/11.8 m`, 4-band `4.5/5.0/5.5/6.0 m` annex), 4 west chimneys (`17.9 m`
    summit) + 2 north chimneys (`12.6/12.5 m`), stepped granite entrance platform (`0..0.38 m` / `0..0.75 m`, walkable
    atop at `y ≥ 0.75 m` and beside at `y = 0`), 4 column plinths (`0..0.75 m`) + 4 tight octagonal shafts (`0.75..5.10 m`),
    overhead balcony slab (`minY: 5.10, maxY: 6.00`) + 3 separate thin railing colliders (`6.00..7.05 m`, leaving open
    air between railings FREE), open central courtyard, and 4 OBBs for the adjoining southern outbuilding (`way/238042132`)
    and `3.2 m` connector wall.
  - *Psałteria* (**39 OBB colliders**: 1 wall, 8 roof bands, 10 stepped gable tiers, 16 brick step pinnacles, 2 separate
    thin `21.10..21.40 m` weathervane finials, and 2 ridge chimneys): masonry gable apex ends at `21.10 m`, and the
    `8 × 1.0 m` roof bands match the `12.0..20.0 m` pitch.
  - Ray-hit derived both-sides probes against gameplay `buildingContact` (`0.48 m` circle, `1.9 m` walker height) verify
    all exposed outer and courtyard wall faces at `0.48 ± 0.04 m`, stepped entrance platform & walkable path under the
    portico, tight column shafts, open balcony interior, north chimneys, sloped annex & Psałteria roofs, brick pinnacles,
    and thin finial clearance.
- **Road & tram clearance:** Minimum `roadClearance` along the OSM outlines is **1.781 m** (Pałac Arcybiskupi north
  wing along ul. Ostrów Tumski) and **22.769 m** (Psałteria); nearest `GEO.rail` tram track centreline lies **72.007 m**
  and **91.834 m** away respectively. `tests/landmarks-historic.test.cjs` confirms zero roadway penetration for meshes
  and colliders, and `tests/tram-clearance.test.cjs` passes.

### What stood on these outlines before (zero reshaped neighbour lots)
- Both outlines lie inside **block 412** (`Ostrów Tumski-Śródka-Zawady-Komandoria`, `built 0.10`, `levels 2`,
  `buildings 50`, `program 0`, `park 0.37`). Instead of pre-subdivision `LANDMARK_RESERVE` lot cuts (which reshaped
  untouched neighbouring lots on block 412's long frontage frames), `js/buildings.js` uses the same RNG-preserving
  post-subdivision `commit()` rewind as `campusRings` (`commitLandmarkReserves`).
- In an A/B `buildCityBlocks` comparison against `7a64ac3`, city-wide generic colliders change **51,732 → 51,729**
  (**exactly 3 removed** inside Pałac Arcybiskupi at `(1079.25, −322.19)`, `(1046.33, −303.59)` and `(1066.80, −310.77)`,
  **0 added**, **0 reshaped**). Untouched neighbours at `(857.12, −230.19)` (south of Psałteria) and `(1005.64, −293.31)`
  (west of Pałac Arcybiskupi) remain byte-identical to `7a64ac3` and are guarded in `tests/landmarks-historic.test.cjs`.
- Added Polish map pins `palacarcybiskupi` (`Pałac Arcybiskupi`, district `Ostrów Tumski`) and `psalteria`
  (`Psałteria`, district `Ostrów Tumski`) to `CITY_LANDMARKS` in `js/city-config.js` and removed both from the
  `docs/backlog.md` queue.
- Added a general `entranceClearances` mechanism (`js/landmarks.js` → `js/main.js` → `js/street-details.js`) so
  procedural street trees shift clear of registered landmark portals; Pałac Arcybiskupi registers its north carriage-gate
  approach, clearing the obstructing street tree from the gate.

## 2. Height calibration, sampled vs modeled levels, and sources

Heights were calibrated against the dated **2024-09-17 GUGiK airborne LiDAR** elevation sheets for Ostrów Tumski
(PL-EVRF2007-NH / EPSG:2180, sheet **`N-33-130-D-d-2-1`**):
- GUGiK 2024 WMS sheet indexes:
  - [NMPT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMPT/WMS/SkorowidzeUkladEVRF2007)
  - [NMT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/WMS/SkorowidzeUkladEVRF2007)
- Direct dated ASCII grid sheets (`2024-09-17`):
  - [GUGiK NMPT 2024 (0.5 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMPT/80271/80271_1539191_N-33-130-D-d-2-1.asc)
  - [GUGiK NMT 2024 (1.0 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMT/80272/80272_1539297_N-33-130-D-d-2-1.asc)

Sampling method: each OSM polygon was projected to **EPSG:2180 (PL-1992)** via transverse Mercator and raster-masked by
point-in-polygon ray-casting at the 0.5 m NMPT lattice cell centers (nearest cell center on the 0.5 m NMPT grid,
**bilinear interpolation** on the 1.0 m NMT grid):

- **Pałac Arcybiskupi (`way/442010243`, 6,307 interior 0.5 m cells):**
  - Interior NMT median **`58.450 m`** (min `57.84 m`, max `59.21 m`); `NMPT − NMT` percentiles `p25 = 10.07 m`,
    `p50 = 12.69 m`, `p75 = 13.97 m`, `p90 = 15.04 m`, `p95 = 15.49 m`, `p99 = 15.92 m`.
  - Summit cell (main west wing chimney) EPSG:2180 `(360578.00, 506998.50)` (fitted local `(u, w) ≈ (−14.42, +13.10)`,
    inside the modelled chimney cap), NMPT **`76.31 m`**: **`17.96 m`** pointwise (bilinear NMT `58.35 m`),
    **`17.70 m`** vs `±20 m` site NMT window (`1,600` cells around `(360589.1, 507014.6)`, median `58.610 m`),
    **`18.01 m`** vs `±20 m` summit NMT window (`1,640` cells, median `58.300 m`). Model top: **`17.9 m`**.
  - Adjoining southern outbuilding (`way/238042132`, 707 interior 0.5 m cells): `p25 = 3.62 m`, `p50 = 4.52 m`,
    `p75 = 4.90 m`, `p90 = 5.20 m` (modeled `3.8 m` eaves, `5.4 m` dark-grey hipped ridge).
- **Psałteria (`way/50350284`, 1,174 interior 0.5 m cells):**
  - Interior NMT median **`57.010 m`** (min `56.80 m`, max `57.67 m`); `NMPT − NMT` percentiles `p25 = 13.14 m`,
    `p50 = 15.37 m`, `p75 = 17.76 m`, `p90 = 19.17 m`, `p95 = 19.70 m`, `p99 = 20.67 m`.
  - Summit cell (north ridge chimney) EPSG:2180 `(360378.00, 506997.00)` (fitted local `(u, w) ≈ (−0.04, −5.47)`,
    inside the modelled chimney cap), NMPT **`78.47 m`**: **`21.44 m`** pointwise (bilinear NMT `57.03 m`),
    **`21.19 m`** vs `±20 m` site NMT window (`1,600` cells around `(360379.8, 506991.8)`, median `57.280 m`),
    **`21.12 m`** vs `±20 m` summit NMT window (`1,681` cells, median `57.350 m`). Model top: **`21.4 m`**.

| Building & Feature | Sampled `NMPT − NMT` (2024-09-17) | Modeled level | Basis / note |
|---|---:|---:|---|
| Pałac: west main wing eaves / hipped copper ridge | `12.6–13.0 m` / `15.8–16.0 m` | **12.8 / 16.0 m** | Directly sampled along west main wing |
| Pałac: west entrance Ionic portico balcony deck | `6.0 m` (`u = −28, w = −2..+4`) | **6.0 m** | Flat entablature slab + wrought-iron railing (`7.05 m`) |
| Pałac: west wing chimneys (summit `u ≈ −14.42, w ≈ +13.10`) | **`17.96 m`** pointwise (`17.70 m` site med) | **17.9 m** | 4 roof chimneys (`17.9 / 17.2 / 16.5 / 16.6 m`) |
| Pałac: north gate wing & east-north wing eaves / ridge | `9.0–9.5 m` / `11.4–12.0 m` | **9.2 / 11.8 m** | Shared-vertex L-mitred green copper roof |
| Pałac: east-south low annex eaves / dark-grey ridge | `4.0 m` / `6.0 m` | **4.0 / 6.0 m** | 1-storey outbuilding / annex (`M.slate` roof) |
| Pałac: southern outbuilding (`way/238042132`) & connector | `p50 4.52 / p90 5.20 m` (seam `2.6–3.7 m`) | **3.8 / 5.4 m** (`3.2 m` link) | Dark-grey `M.slate` hipped roof flush to annex |
| Psałteria: 3-storey buff/tan brick eaves / steep red-tile ridge | `11.8–12.2 m` / `19.7–20.0 m` | **12.0 / 20.0 m** | Directly sampled along both flanks & ridge |
| Psałteria: NNW & SSE 4-tier stepped Gothic gables | `21.00–21.12 m` | **21.1 m** | Masonry apex + `0.3 m` weathervane finial (`21.4 m`) |
| Psałteria: twin brick ridge chimneys | **`21.44 m`** (N) / `21.23 m` (S) | **21.4 / 21.2 m** | Matching peaks at `w ≈ −5.47` and `w ≈ +7.65` |

- **Primary visual & archival sources:**
  - [National Heritage Institute (NID): Pałac arcybiskupi w Poznaniu](https://zabytek.pl/pl/obiekty/poznan-palac-arcybiskupi) (1852–1854 attribution to Juliusz Salkowski or Gustaw Schulz, authorship uncertain; connected southern outbuildings)
  - [GUGiK Geoportal standard-resolution orthophoto WMS](https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/StandardResolution?SERVICE=WMS&REQUEST=GetCapabilities) (green copper on main wings vs dark-grey roof on east-south annex and southern outbuilding `way/238042132`)
  - [Wikimedia Commons: 2025 north & main west wing view (ochre plaster, green copper roofs, monumental gate portal)](https://commons.wikimedia.org/wiki/File:2025_Pozna%C5%84,_Pa%C5%82ac_arcybiskupi,_Ostr%C3%B3w_Tumski_1_w_Poznaniu.jpg)
  - [Wikimedia Commons: West facade Ionic portico, balcony, arched windows & Sts. Peter and Paul statues](https://commons.wikimedia.org/wiki/File:Pa%C5%82ac_arcybiskupi_w_Poznaniu_na_Ostrowie_Tumskim_-strona_zachodnia_-_4671.jpg)
  - [Wikimedia Commons: North facade monumental two-storey columned gate portal & coat of arms](https://commons.wikimedia.org/wiki/File:Pa%C5%82ac_arcybiskupi_w_Poznaniu_,_strona_p%C3%B3%C5%82nocna_-_4601.jpg)
  - [Wikipedia: Psałteria w Poznaniu](https://pl.wikipedia.org/wiki/Psa%C5%82teria_w_Poznaniu)
  - [Wikimedia Commons: 2018 Psałteria photograph showing buff/tan brickwork, red-brick arches, stepped gable & east pointed portal](https://commons.wikimedia.org/wiki/File:Psa%C5%82teria_w_Poznaniu_01.jpg)
  - [Wikimedia Commons: 2019 Psałteria photograph showing buff/tan masonry, steep red clay-tile roof & twin ridge chimneys](https://commons.wikimedia.org/wiki/File:Pozna%C5%84,_Psa%C5%82teria_z_pocz%C4%85tku_XVI_wieku.jpg)
- **Sampled vs modeled approximations:** All wing footprints, eave/ridge/gable/chimney elevations, portico balcony height
  (`6.0 m`), low east-south annex (`4.0 / 6.0 m`), and southern outbuilding (`3.8 / 5.4 m`) are measured from 2024 GUGiK
  NMPT/NMT and OSM. Window-frame mouldings, quoin relief, statue silhouettes, gate cartouche, flat blende panels and
  rectangular chimney caps are stylised approximations.

## 3. Geometry, materials, and runtime cost

- Built in `js/landmarks-historic.js` (`buildPalacArcybiskupi` and `buildPsalteria`) at runtime `scale = 1.000` using
  merged per-material `BufferGeometry` (`parts` / `emit`) with zero inner rotations, outward `M.glassLit` window quads
  (`+160` panes total: `1,272 → 1,432` across `landmarks-historic.js`), omitted buried wall faces at wing joins, closed
  cornice tops (`SIDES | PY | NY`) strictly outside roof footprints, single-face stepped granite entrance solid, closed
  west return wall and gable where the North Gate Wing projects `3.3 m` north of the West Main Wing, and shared-vertex
  L-mitred copper roofs. All materials reuse existing `createLandmarkMaterials` (`M.plasterOchre`, `M.plasterCream`,
  `M.plasterWhite`, `M.sandstone`, `M.copper`, `M.slate`, `M.brick`, `M.clinker`, `M.tileRed`, `M.granite`, `M.wood`,
  `M.darkMetal`, `M.glassLit`).
- **Exact pinned Three.js landmark-batch geometry delta** (measured from the live `Landmarks` group in headless Chrome
  after `batchStaticGroupMeshes`, comparing against baseline `7a64ac3`'s 62 batch meshes / 141,403 triangles):
  - **Landmark batch meshes (material batches):** **62 → 62** (**+0** new landmark material batches; total frame-level
    render submissions also depend on culling, shadows and scene geometry).
  - **Landmark batch triangles:** **141,403 → 147,221** (**+5,818 triangles**: `4,136` Pałac main + `24` southern
    outbuilding `way/238042132` = `4,160` Pałac total + `1,658` Psałteria).
  - **Live `?stats=1` WebGPU high snapshot (`1280×577`, cache disabled):** boot **`7.5 s`**, steady frame `46–55 fps`
    (`999` draws / `6.81 M` tris at palace north; `1,163` draws / `8.80 M` tris at Ostrów Tumski drone; consistent with
    the reviewer's paired warmed baseline `7.6 s → 7.6 s`, `1,032 → 1,027` draws).
- **Tests:** `node --test tests/` passes (**713 tests, 713 passed, 0 failed**), including `tests/landmark-heights.test.cjs`
  (heights, zero-inner-rotation / site-origin / `scale = 1.000` guards, OBB colliders verified with ray-hit
  `0.48 ± 0.04 m` probes, stepped entrance platform, tight column shafts, open balcony interior, north chimneys, sloped
  annex & Psałteria roofs, brick pinnacles, thin finial clearance, closed cornice top & single-face step uniqueness
  probes, and grazing eave/wing-joint probes), `tests/landmarks-historic.test.cjs` (17 historic landmarks, 1,432 unique
  lit window panes, 0 generic overlaps, byte-identical untouched neighbour-lot assertions vs `7a64ac3`, 0 roadway
  penetrations), `tests/tram-clearance.test.cjs`, and `tests/geodata.test.mjs` (50 landmarks, byte-for-byte offline
  rebuild).

## 4. Headless Chrome browser checks

Verified on `http://127.0.0.1:8540` via headless Chrome (`--headless=new --enable-unsafe-webgpu --use-angle=metal`,
`1280×720`, own `--user-data-dir` under `.agent-task/`, cache disabled via CDP, `CameraSystem.update` pinned via
`Runtime.queryObjects`, HUD hidden via `#btn-toggle-hud`):

- **WebGPU high** (`/?quality=high`, `#hud-backend = WebGPU`, canvas `1280×577`): **0 console errors, 0 warnings, 0 exceptions**.
- **WebGL2 low** (`/?backend=webgl&quality=low`, `#hud-backend = WebGL2`, canvas `960×432`): **0 console errors, 0 warnings, 0 exceptions**.

### Views checked in the browser (screenshots not kept in the repo)

- Daytime WebGPU high:
  - Pałac Arcybiskupi west facade showing ochre plaster, white corner quoins, 4-column Ionic portico with entrance steps and balcony railing, three arched upper windows and roof chimneys; a foreground generic building partially masks the north end (midday)
  - Pałac Arcybiskupi north facade along ul. Ostrów Tumski showing the unobstructed two-storey columned gate portal and arched dark-wood carriage gate with the street tree shifted clear, green copper roof and taller main west wing on the right (midday)
  - Psałteria east-southeast view showing the buff/tan 3-storey masonry facade with no ground-floor arcade, central pointed-arch portal and two upper pointed windows, brick lintels, steep red clay-tile roof and one visible ridge chimney (midday)
  - Close grazing view of Psałteria's buff/tan 4-tier stepped gable with flat red-brick pointed blende panels, step pinnacles, weathervane finials, red-tile roof-to-gable joint and two ridge chimneys with rectangular brick caps (midday)
  - High drone overview of Ostrów Tumski showing Pałac Arcybiskupi (green copper main wings, dark-grey east-south annex, adjoining dark-grey-roofed southern outbuilding way/238042132 and open courtyard), Katedra, Kościół NMP in Summo and buff/tan Psałteria (midday)
- Midnight WebGPU high:
  - Pałac Arcybiskupi west facade and portico silhouette at midnight with warm-lit arched and rectangular panes
  - Psałteria east facade and far gable silhouette at midnight with warm-lit pointed and rectangular panes
- WebGL2 low verification:
  - Close NW oblique view of Pałac Arcybiskupi clearly showing the sealed ochre west return wall of the north gate wing meeting the taller main west wing, unobstructed carriage gate and green copper roofs (WebGL2 low, midday)
  - Close grazing view of Psałteria's buff/tan 4-tier stepped gable, flat red-brick blende panels, red-tile roof-to-gable joint and twin ridge chimneys (WebGL2 low, midday)
  - High drone overview of Ostrów Tumski showing Pałac Arcybiskupi with its dark-grey annex and adjoining southern outbuilding, Katedra, Kościół NMP in Summo and buff/tan Psałteria (WebGL2 low, midday)
