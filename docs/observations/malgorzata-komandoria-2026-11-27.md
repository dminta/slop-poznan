# Kościół św. Małgorzaty and Kościół św. Jana Jerozolimskiego za Murami — 2026-11-27

Hand-modelled two medieval brick churches east of the Cybina in `js/landmarks-historic.js` as two separate landmark
sites, leaving surrounding roads, tram tracks, the Śródka mural square and neighbouring generic lots untouched:

- **Kościół św. Małgorzaty** (`way/129450547`, Rynek Śródecki 5, Śródka): late-Gothic 14th/15th-century single-nave
  red-brick church (`M.brick`) with dark clinker plinth (`M.clinker`), white plastered eaves frieze (`M.plasterWhite`),
  stepped brick buttresses with red-tile weatherings, tall pointed-arch `M.glassLit` windows in white plastered
  surrounds, a 3-sided polygonal east apse with mitered hip corners under a steep red clay-tile roof (`M.tileRed`,
  eaves `11.2 m`, ridge `19.8 m`, **no ridge turret** — confirmed by current photographs and 2024 LiDAR), a dramatic
  7-tier stepped Gothic brick west gable with five tall white plastered blendes (`21.0 m` masonry apex + wrought-iron
  cross to `21.6 m`), a squat early-16th-century west brick belfry tower (`11.6 m` eaves, `12.8 m` low hipped tile cap,
  seated diagonal corner buttresses, pointed west portal and low cream-plaster side lean-to porches), the south Baroque
  Kaplica św. Filipa Nereusza (`M.plasterCream`, fieldstone plinth, `7.5 m` eaves, `11.6 m` ridge, scrolled south gable
  `12.2 m`), the north Kaplica św. Barbary (`7.5 m` eaves, `11.8 m` ridge, `12.2 m` north gable), and the north sacristy
  with its broken/mansard-gabled roof (`5.4 m` north eaves rising to `11.8 m`).
- **Kościół św. Jana Jerozolimskiego za Murami ("Komandoria")** (`way/104784424`, ul. Świętojańska 1a, Komandoria):
  late-12th/early-13th-century Knights Hospitaller late-Romanesque / Gothic brick church — one of the oldest brick
  churches in Poland — featuring the exposed red-brick west facade (`M.brick`, clean triangular gable to `16.9 m` +
  Maltese cross finial `18.0 m`, four white plastered circular oculi in a diamond, central brick oculus, flanking slit
  windows, central statue niche, Romanesque round-arched portal with sandstone colonnettes, seated stepped brick
  buttresses), a continuous sweeping red clay-tile roof (`M.tileRed`) spanning both the nave (south eaves `9.5 m`,
  ridge `16.6 m`) and the cream-plaster north aisle (`M.plasterCream`, north eaves `6.0 m`), the trimmed cream-plaster
  dividing gable crowned by its bell-cote (`dzwonnica parawanowa`, `18.2 m` summit), the lower east chancel (`9.5 m`
  south eaves, `15.0 m` ridge, stepped east gable `15.4 m`) and cream-plaster north sacristy (`4.5 m` eaves, dark-wood
  north door), the squat NW brick tower (`9.8 m` eaves, white eaves frieze, seated stepped buttresses, flared
  concave-pitched pyramidal red-tile spire `16.6 m` + merged `M.bronze` orb & weathervane finial `18.0 m`), and the
  1736 Baroque Kaplica Świętego Krzyża on the south flank in cream plaster (`9.0 m` eaves with closed `M.slate` corner
  deck, white pilasters, brick-red frieze, dark-slate ribbed dome `M.slate` to `13.5 m`, windowed octagonal lantern
  `15.2 m`, cupola and cross `16.2 m`).

## 1. Footprints, neighbours, what was replaced, and geodata

Both outlines were verified in `tools/data/poz_buildings.json` (OSM © OpenStreetMap contributors, ODbL; world origin at
Ratusz `52.40856 N, 16.93401 E`) as `way/129450547` (`name="Kościół pw. Świętej Małgorzaty Panny Męczennicy"`, 50
vertices) and `way/104784424` (`name="Kościół pw. Świętego Jana Jerozolimskiego za Murami"`, 66 vertices) and appended
(preserving exact 2-space pretty-printed formatting; diff adds only the two elements, `+560 / -0` lines) to
`tools/data/poz_landmarks.json` (**67 elements** total: 58 ways, 8 relations, 1 node) rather than refetching via
Overpass, keeping the core OSM snapshot frozen and reproducible offline (documented in `docs/geodata.md`).
`tools/data/q_poz_landmarks.overpassql` and `tools/poz-extra.mjs` (`LANDMARK_ELEMENTS` and `LANDMARK_H`) were updated
and `js/geodata.js` rebuilt offline (**55 landmarks**, 0 query-name warnings; all 53 previously existing landmark sites
retain byte-identical transforms vs `489f935`).

- **Neighbour distances (raw `poz_buildings.json` polygons projected with `GEO.frame.ll`, segment-to-segment):**
  Neither church shares an OSM party wall.
  - For **Kościół św. Małgorzaty** (`way/129450547`), the nearest neighbouring OSM buildings are `way/238468994`
    (`13.56 m`) and `way/238469000` (`14.73 m`).
  - For **Kościół św. Jana Jerozolimskiego** (`way/104784424`), the nearest neighbouring OSM building is `way/518783382`
    (`building=roof`, `14.26 m`); Maltańskie Centrum Pomocy "Komandoria" (`way/315838175`) sits **`103.35 m`**
    south-east (segment-to-segment) and remains generic.

Area method: `GEO.landmarks[name].area` is the shoelace area of the projected OSM polygon (`tools/poz-base.mjs`
`toWorld`, rounded to m²). Model coverage and outside area below are measured in the pinned browser Three.js build by
rasterizing the emitted world-space triangle union against the generated, 0.1 m-rounded `LANDMARK_SITES[name].ring` at
**0.25 m** cell-center resolution (4 m pad):

| Landmark | OSM way | Site `(x, z)` | `w × d`, `ang` | `GEO` area | Runtime scale | Browser coverage / outside (0.25 m) |
|---|---|---|---:|---:|---:|---:|
| **Kościół św. Małgorzaty** | `way/129450547` | `(1383.0, −297.8)` | `34.4 × 25.0 m`, `−8.35°` | 561 m² | `1.000` | 97.17 % (`542.94 / 558.75 m²`, origin `(1361.125, −314.875)`, 31 ring verts) / 21.06 m² (eaves, buttresses) |
| **Kościół św. Jana Jerozolimskiego** | `way/104784424` | `(1687.3, −96.0)` | `24.8 × 25.3 m`, `−35.70°` | 416 m² | `1.000` | 97.50 % (`407.31 / 417.75 m²`, origin `(1670.375, −117.375)`, 39 ring verts) / 13.31 m² (eaves, buttresses) |

- **No rotated inner groups / exact `scale = 1.000`:** Every mesh in both `obj` groups is authored unrotated at the
  local origin (`rotation = (0, 0, 0)`, `position = (0, 0, 0)`), so `fitToSite` keeps `scale = (1.000, 1.000, 1.000)`
  and exact fitted origins `(1383.00, −297.80)` and `(1687.30, −96.00)` (verified in headless Chrome and guarded in
  `tests/landmark-heights.test.cjs`).
- **Tight OBB colliders:** `fitToSite` turns every axis-aligned local collider to `site.ang`, and `pushLocalObb` places
  angled apse walls and 2-tier diagonal corner buttresses at their exact local yaw `site.ang + aLocal`:
  - *Kościół św. Małgorzaty* (**52 OBB colliders**): nave walls to `11.20 m` eaves + 5 stepped roof bands
    (`11.20..19.80 m`), 3 oriented polygonal east apse facet walls + core + hip band, 2 × 2-tier oriented east apse
    corner buttresses, 7 stepped west gable tiers + thin iron cross (`21.00..21.60 m`), west belfry tower (`11.60 m`) +
    hip cap (`12.80 m`) + 2 × 2-tier oriented west tower corner buttresses + north/south lean-to porches (`3.60 m` wall
    + `3.60..6.20 m` roof band, air above FREE at `y = 7.0 m`), 5 × 2-tier south nave buttresses (`4.65 / 9.20 m`),
    south chapel + roof + Baroque gable (`7.50 / 11.60 / 12.20 m`), north chapel + roof + upper gable band
    (`7.50 / 11.80 / 12.20 m`), and north sacristy (`5.40 / 11.80 m`).
  - *Kościół św. Jana Jerozolimskiego* (**35 OBB colliders**): nave (`9.50 m`) + north aisle (`6.00 m`) + 2 dedicated
    north-aisle buttresses (`4.65 m`) + banded sweeping roof (`6.00..16.60 m`), west gable Maltese cross (`18.00 m`),
    dividing gable bell-cote (`16.40..18.20 m`), east chancel (`9.50 m`) + north sacristy (`4.50 m`, air above FREE at
    `y = 7.5 m`) + sweeping chancel roof (`4.50..15.00 m`), NW tower (`9.80 m`) + 2 × 2-tier axial buttresses
    (`4.45 / 8.20 m`) + 2-tier oriented NW corner buttress + 2 spire bands + finial (`18.00 m`), 2-tier south nave
    buttress (`4.45 / 8.20 m`) + 2-tier oriented SW corner buttress, and south Baroque chapel (`9.00 m`) + 2-tier dome
    (`13.50 m`) + lantern (`15.70 m`) + cross (`16.20 m`).
  - Both-sides gameplay `buildingContact` probes (`0.48 m` circle, `1.9 m` walker height) verify walls, angled apse
    pavement clearance (`(15.25, 6.10)` FREE), angled apse buttress (`(17.00, 3.85)` BLOCKED), north chapel upper gable
    (`11.80..12.20 m` BLOCKED), Komandoria north-aisle buttresses (`(-0.45, -11.76)` and `(3.85, -11.76)` BLOCKED),
    south nave buttress step (`(-7.10, 6.15)` BLOCKED at `y = 0`, FREE at `y = 5.0 m`), and free air above lower roofs.
- **Road, tram, and tree clearance:**
  - Minimum `roadClearance` along the OSM outlines is **6.288 m** (Małgorzata) and **8.989 m** (Komandoria); nearest
    `GEO.rail` tram track centreline lies **75.090 m** and **24.051 m** away respectively.
  - All 8 surveyed OSM trees within `50 m` of Kościół św. Małgorzaty stay clear (`isClearOfWalls === true`, 0 blocked;
    0 OSM trees within 50 m of Komandoria).
  - **Procedural park trees (production furnished fixture, `118,130 → 118,126` sites, 4 removed, 0 added/moved):** all
    four removals are procedural park trees on Komandoria's previously blank block 612 — two trunks stood inside the
    tower/nave footprint, and the other two genuinely intersect the church at canopy height (`y = 3.5..9.5 m`):
    - `(1670.572, −97.309)`: nominal crown radius `7.24 m`, horizontal distance to the seated NW/SW diagonal buttress /
      west wall at canopy height **`3.98 m`** (**`3.26 m`** crown overlap).
    - `(1700.249, −92.104)`: nominal crown radius `5.62 m`, horizontal distance to the east chancel wall at canopy
      height **`0.39 m`** (**`5.23 m`** crown overlap).
    The full tree-clearance audit passes with zero trunk/crown overlaps among all 118,126 retained trees.

### What stood on these outlines before (zero reshaped neighbour lots)
- **Kościół św. Małgorzaty** sits on **block 528** (`Ostrów Tumski-Śródka-Zawady-Komandoria`, `built 0.25`,
  `buildings 1`, `program 0`, `park 0`). **Kościół św. Jana Jerozolimskiego** sits on **block 612**
  (`Warszawskie-Pomet-Maltańskie`, `built 0.04`, `levels 2`, `buildings 105`, `program 8`, `park 0.68`).
- Both use post-subdivision `commitLandmarkReserves` in `js/buildings.js`. In an A/B `buildCityBlocks` comparison
  against `489f935`, city-wide generic colliders change **51,670 → 51,668** (**exactly 2 removed** inside Kościół św.
  Małgorzaty on block 528 at `(1379.98, −298.24)` and `(1394.74, −303.19)`, **0 added**, **0 reshaped**). All 240
  generic footprints on block 612 remain byte-identical to `489f935` (`sha256` prefix `7e45008a0edd8602`, guarded in
  `tests/landmark-heights.test.cjs`).
- Added Polish map pins `kosciolswmalgorzaty` (`Kościół św. Małgorzaty`, short `Św. Małgorzata`, district `Śródka`)
  and `kosciolswjanajerozolimskiego` (`Kościół św. Jana Jerozolimskiego`, short `Komandoria`, district `Komandoria`)
  to `CITY_LANDMARKS` in `js/city-config.js`, and removed `św. Małgorzata + Komandoria` from `docs/backlog.md`.

## 2. Height calibration, sampled vs modeled levels, and sources

Heights were calibrated against the dated **2024-09-17 GUGiK airborne LiDAR** elevation sheets for Śródka / Komandoria
(PL-EVRF2007-NH / EPSG:2180, sheet **`N-33-130-D-d-2-1`**):
- GUGiK 2024 WMS sheet indexes:
  - [NMPT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMPT/WMS/SkorowidzeUkladEVRF2007)
  - [NMT EVRF2007 WMS sheet index](https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/WMS/SkorowidzeUkladEVRF2007)
- Direct dated ASCII grid sheets (`2024-09-17`):
  - [GUGiK NMPT 2024 (0.5 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMPT/80271/80271_1539191_N-33-130-D-d-2-1.asc)
  - [GUGiK NMT 2024 (1.0 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMT/80272/80272_1539297_N-33-130-D-d-2-1.asc)

Sampling method: each OSM polygon was projected to **EPSG:2180 (PL-1992)** via transverse Mercator and raster-masked by
point-in-polygon ray-casting at the 0.5 m NMPT lattice cell centers (nearest cell center on the 0.5 m NMPT grid,
**bilinear interpolation** on the 1.0 m NMT grid). Site-window NMT medians use a `41 × 41` cell (`±20 m`, `n = 1,681`)
square centred on the nearest 1 m NMT cell to the fitted site origin (`GEO.frame.ll` inverse → EPSG:2180):

- **Kościół św. Małgorzaty (`way/129450547`, 2,240 interior 0.5 m cells):**
  - Interior NMT median **`58.470 m`** (min `58.29 m`, max `59.06 m`); `NMPT − NMT` percentiles `p25 = 9.72 m`,
    `p50 = 11.98 m`, `p75 = 15.13 m`, `p90 = 17.97 m`, `p95 = 18.98 m`, `p99 = 19.86 m`.
  - Summit cell (stepped west gable apex) EPSG:2180 `(360893.00, 507004.00)` (fitted local `(u, w) ≈ (−10.48, +1.55)`),
    NMPT **`80.17 m`**: **`21.39 m`** pointwise (bilinear NMT `58.78 m`), **`21.69 m`** vs `41 × 41` site NMT window
    centred at EPSG:2180 **`(360904, 507004)`** (`1,681` cells, median **`58.480 m`**), **`21.65 m`** vs `41 × 41`
    summit NMT window centred at `(360893, 507004)` (`1,681` cells, median `58.520 m`). Model top: **`21.6 m`**
    (`21.0 m` masonry apex + `0.6 m` iron cross).
- **Kościół św. Jana Jerozolimskiego (`way/104784424`, 1,661 interior 0.5 m cells):**
  - Interior NMT median **`62.878 m`** (min `62.33 m`, max `63.28 m`); `NMPT − NMT` percentiles `p25 = 8.97 m`,
    `p50 = 10.82 m`, `p75 = 13.12 m`, `p90 = 14.97 m`, `p95 = 15.90 m`, `p99 = 16.76 m`.
  - Summit cell (dividing nave/chancel gable bell-cote) EPSG:2180 `(361206.00, 506792.00)` (fitted local
    `(u, w) ≈ (+4.26, −0.85)`), NMPT **`80.99 m`**: **`18.07 m`** pointwise (bilinear NMT `62.92 m`), **`18.25 m`**
    vs `41 × 41` site NMT window centred at EPSG:2180 **`(361202, 506794)`** (`1,681` cells, median **`62.740 m`**),
    **`18.12 m`** vs `41 × 41` summit NMT window centred at `(361206, 506792)` (`1,681` cells, median `62.870 m`).
    Model top: **`18.2 m`**.

| Building & Feature | Sampled `NMPT − NMT` (2024-09-17) | Modeled level | Basis / note |
|---|---:|---:|---|
| Małgorzata: nave & polygonal apse eaves / steep tile ridge | `11–12 m` / `19.8–20.03 m` | **11.2 / 19.8 m** | Directly sampled along nave & apse; no ridge turret |
| Małgorzata: 7-tier stepped brick west gable & iron cross | **`21.39 m`** pointwise (`21.69 m` site med) | **21.0 / 21.6 m** | Summit at `(u, w) ≈ (−10.48, +1.55)` |
| Małgorzata: squat west brick belfry tower eaves / hip cap | `11.5–12.0 m` / `12.71 m` | **11.6 / 12.8 m** | Flanking lean-to porches `3.6 / 6.2 m` |
| Małgorzata: south & north chapels (Filip Neri / Barbara) | `7.5 m` / `12.15–12.18 m` | **7.5 / 12.2 m** | Baroque scrolled south gable & north gable |
| Małgorzata: north sacristy broken roof | `5.4 m` / `11.8–12.75 m` | **5.4 / 11.8 m** | Broken/mansard-gabled red-tile roof |
| Komandoria: nave south eaves / N aisle eaves / tile ridge | `9.5 m` / `6.0 m` / `16.6–16.99 m` | **9.5 / 6.0 / 16.6 m** | Continuous sweeping roof over cream N aisle |
| Komandoria: west brick gable & Maltese cross finial | `16.94 m` | **16.9 / 18.0 m** | 4 white circular oculi, oculus, Romanesque portal |
| Komandoria: dividing gable & cream-plaster bell-cote | **`18.07 m`** pointwise (`18.25 m` site med) | **18.2 m** | Summit at `(u, w) ≈ (+4.26, −0.85)` |
| Komandoria: east chancel ridge / gable & N sacristy eaves | `15.10 m` / `15.38 m` / `4.5 m` | **15.0 / 15.4 / 4.5 m** | Sweeping red-tile roof over cream N sacristy |
| Komandoria: NW brick tower eaves / flared spire / finial | `9.8 m` / `16.54 m` | **9.8 / 16.6 / 18.0 m** | Flared pyramidal tile spire + bronze orb & vane |
| Komandoria: S Baroque Kaplica Świętego Krzyża dome/lantern | `9.0 m` / `13.5 m` / `16.14 m` | **9.0 / 13.5 / 16.2 m** | Cream plaster, brick frieze, dark-slate dome |

- **Primary visual & archival sources:**
  - [National Heritage Institute (NID): Kościół pw. św. Małgorzaty Panny i Męczenniczki](https://zabytek.pl/pl/obiekty/poznan-kosciol-pw-sw-malgorzaty-panny-i-meczenniczk)
  - [National Heritage Institute (NID): Kościół par. pw. św. Jana Jerozolimskiego za Murami](https://zabytek.pl/pl/obiekty/poznan-kosciol-par-pw-sw-jana-jerozolimskiego-za-murami)
  - [Wikipedia: Kościół św. Małgorzaty w Poznaniu](https://pl.wikipedia.org/wiki/Ko%C5%9Bci%C3%B3%C5%82_%C5%9Bw._Ma%C5%82gorzaty_w_Poznaniu)
  - [Wikimedia Commons: Kościół św. Małgorzaty — west tower, stepped gable & south chapel](https://commons.wikimedia.org/wiki/File:Ko%C5%9Bci%C3%B3%C5%82_%C5%9Bw_Ma%C5%82gorzaty_Pozna%C5%84_RB1.JPG)
  - [Wikimedia Commons: Kościół św. Małgorzaty — SW oblique showing roof ridge (no turret) & south lean-to](https://commons.wikimedia.org/wiki/File:Ko%C5%9Bci%C3%B3%C5%82_%C5%9Bw_Ma%C5%82gorzaty_Pozna%C5%84_RB2.JPG)
  - [Wikimedia Commons: Kościół św. Małgorzaty — polygonal east apse, white window frames & eaves frieze](https://commons.wikimedia.org/wiki/File:Ko%C5%9Bci%C3%B3%C5%82_%C5%9Bw._Ma%C5%82gorzaty_Pozna%C5%84.JPG)
  - [Wikipedia: Kościół św. Jana Jerozolimskiego za murami w Poznaniu](https://pl.wikipedia.org/wiki/Ko%C5%9Bci%C3%B3%C5%82_%C5%9Bw._Jana_Jerozolimskiego_za_murami_w_Poznaniu)
  - [Wikimedia Commons: Kościół św. Jana Jerozolimskiego — west brick facade, 4 white oculi, NW spire & Baroque dome](https://commons.wikimedia.org/wiki/File:Ko%C5%9Bci%C3%B3%C5%82_%C5%9Bw._Jana_Jerozolimskiego_za_murami_w_Poznaniu_2014.jpg)
  - [Wikimedia Commons: Kościół św. Jana Jerozolimskiego — Romanesque portal & sandstone colonnettes](https://commons.wikimedia.org/wiki/File:Ko%C5%9Bci%C3%B3%C5%82_%C5%9Bw_Jana_Jerozolimskiego_za_murami_w_Poznaniu_RB1.JPG)
  - [Wikimedia Commons: Kościół św. Jana Jerozolimskiego — north cream-plaster aisle, sacristy, sweeping roof & bell-cote](https://commons.wikimedia.org/wiki/File:Ko%C5%9Bci%C3%B3%C5%82_%C5%9Bw._Jana_Jerozolimskiego_za_murami_%282%29.jpg)
  - [Wikimedia Commons: Kościół św. Jana Jerozolimskiego — south Baroque Kaplica Świętego Krzyża with dark-slate dome](https://commons.wikimedia.org/wiki/File:Ko%C5%9Bci%C3%B3%C5%82_%C5%9Bw._Jana_Jerozolimskiego_za_murami_%283%29.jpg)

## 3. Geometry, materials, and runtime cost

- Built in `js/landmarks-historic.js` (`buildKosciolSwMalgorzaty` and `buildKosciolSwJanaJerozolimskiego`) at runtime
  `scale = 1.000` using merged per-material `BufferGeometry` (`parts` / `emit`) with zero inner rotations, outward
  `M.glassLit` window quads (`+35` panes total: `1,455 → 1,490` across `landmarks-historic.js`), mitered apse hip
  corners, seated diagonal corner buttresses, stepped non-overlapping east chancel/sacristy gable, trimmed dividing
  gable below the bell-cote piers, and closed Baroque chapel top deck, reusing only merged shared
  `createLandmarkMaterials` (`M.brick`, `M.clinker`, `M.tileRed`, `M.plasterCream`, `M.plasterWhite`, `M.sandstone`,
  `M.stoneGrey`, `M.slate`, `M.darkMetal`, `M.bronze`, `M.wood`, `M.glassLit`; zero `M.steel`, and `M.bronze` instead
  of unmerged `M.gold` on the NW spire orb).
- **Exact pinned Three.js landmark-batch geometry delta** (measured from the live `Landmarks` group in headless Chrome
  after `batchStaticGroupMeshes`, comparing against baseline `489f935`'s `63` batch meshes / `175,433` triangles):
  - **Landmark drawables (`Landmarks` meshes):** **63 → 63** (**+0** extra landmark drawables on both WebGPU high and
    WebGL2 low).
  - **Landmark triangles:** **175,433 → 177,073** (**+1,640 triangles**: `799` Kościół św. Małgorzaty + `841` Kościół
    św. Jana Jerozolimskiego).
  - **Paired runtime smoke reference** (Chrome 158, cache disabled, midday camera `(1663, 3.2, −96)` → `(1687, 8.5, −96)`):
    WebGPU high `1280×577` baseline `8.135–8.646 s` first frame / `124–129 ms` landmarks build (`767.5` whole-frame
    draws) vs working `8.681–9.083 s` / `129–130 ms` (`777.9–783.0` draws); WebGL2 low `960×474` baseline `8.190 s` /
    `121 ms` vs working `7.902 s` / `127 ms` (whole-frame draws include live traffic, people and scenery).
- **Tests:** `node --test tests/` passes (**718 tests, 718 passed, 0 failed**), including `tests/geodata.test.mjs`
  (55 landmarks, byte-for-byte offline rebuild), `tests/landmarks-historic.test.cjs` (20 historic landmarks, 1,490
  unique lit window panes, 0 generic overlaps, 0 roadway penetrations), `tests/landmark-heights.test.cjs` (LiDAR
  heights, zero-inner-rotation / `scale = 1.000` / exact site origin guards, unique downward surface probes including
  both mitered Małgorzata apse hip seams `(14.207, 2.599)` & `(14.471, 0.041)` and Komandoria's closed Baroque chapel
  corner `(-2.68, 12.33)`, closed east sacristy gable at `(25, 5, -7.5)`, unique single east-facing hit at
  `(-4.388, 7.019)` and `(-0.427, 16.481)`, closed grazing joint probes, both-sides gameplay `buildingContact` probes
  including angled apse pavement/buttress, north chapel upper gable, north-aisle buttresses and south buttress step,
  OSM tree clearance, and byte-identical block 612 neighbour hash `7e45008a0edd8602` vs `489f935`), and
  `tests/tram-clearance.test.cjs`.

## 4. Headless Chrome browser checks

Verified on `http://127.0.0.1:8620` via headless Chrome (`--headless=new --enable-unsafe-webgpu --use-angle=metal`,
`1280×720`, own `--user-data-dir` under `.agent-task/`, cache disabled via CDP, `CameraSystem.update` pinned via
`Runtime.queryObjects`, HUD hidden):

- **WebGPU high** (`/?quality=high`, `#hud-backend = WebGPU`, canvas `1280×577`): **0 console errors, 0 warnings, 0 exceptions**.
- **WebGL2 low** (`/?backend=webgl&quality=low`, `#hud-backend = WebGL2`, canvas `960×432`): **0 console errors, 0 warnings, 0 exceptions**.
- Review fix round 1 sealed Małgorzata's polygonal apse hip seams with shared mitered eave vertices, aligned
  Komandoria's west roof edge into the west gable, closed the stepped east sacristy/chancel gable and Baroque chapel
  corner deck, trimmed duplicate east-facing triangles at the chancel/gable and dividing-gable/bell-cote boundaries,
  seated all diagonal corner buttresses into their wall corners, switched the spire orb to merged `M.bronze`, and
  re-verified all updated shots on both backends.

### Views checked in the browser (screenshots not kept in the repo)

- Daytime WebGPU high:
  - `01` Kościół św. Małgorzaty close west-southwest street view showing the unobstructed pointed-arch west portal, squat brick belfry tower with seated corner buttresses, low south lean-to porch, stepped brick west gable blendes and south chapel flank (midday)
  - `02` Kościół św. Małgorzaty east-southeast grazing view showing the sealed mitered 3-sided polygonal brick apse hips, white eaves frieze, pointed windows, seated corner buttresses, south chapel scrolled gable, north sacristy and the Śródka mural in the background (midday)
  - `03` Kościół św. Jana Jerozolimskiego west-southwest street view showing the full west facade up to the Maltese cross finial, Romanesque portal with sandstone colonnettes, statue niche, round oculus, four white circular oculi, sealed west rake, seated NW tower diagonal buttress, flared red-tile spire and cream-plaster Baroque chapel with dark-slate dome (midday)
  - `04` Kościół św. Jana Jerozolimskiego north-northeast grazing view showing the cream-plaster north aisle and sacristy, continuous sweeping red clay-tile roofs, cream-plaster ridge bell-cote, sealed NW tower roof cheek and seated diagonal tower buttress (midday)
  - `05` High drone overview of Śródka, Rondo Śródka and Komandoria showing both churches in their neighbourhood context with roads, tram tracks and surrounding generic buildings intact (midday)
- Midnight WebGPU high:
  - `06` Kościół św. Małgorzaty close west-southwest silhouette at midnight with street lighting across the west portal and south lean-to porch
  - `07` Kościół św. Jana Jerozolimskiego west-southwest silhouette at midnight with warm-lit west oculus, south nave window and glowing Baroque dome lantern
- WebGL2 low verification:
  - `08` Kościół św. Małgorzaty elevated west-southwest view showing the stepped west gable, squat belfry tower, south lean-to porch and cream south chapel (WebGL2 low, midday)
  - `09` Kościół św. Jana Jerozolimskiego north-northeast grazing view matching shot `04`, confirming the sealed north roof-to-tower cheek, seated NW diagonal buttress, cream north aisle/sacristy and ridge bell-cote on WebGL2 low (midday)
  - `10` High drone overview of Śródka and Komandoria showing both churches (WebGL2 low, midday)
