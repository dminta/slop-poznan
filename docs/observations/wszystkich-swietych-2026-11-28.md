# Kościół Wszystkich Świętych — 2026-11-28

Modelled the former Evangelical church of the Holy Cross — today the Roman Catholic parish church of All Saints
(`way/107957751`, ul. Grobla 1 / Mostowa 1, Stare Miasto) — in `js/landmarks-historic.js` as one landmark site, leaving
Mostowa, Grobla, Garbary and the surrounding generic lots untouched. The same change also replaces the two hand-written
landmark reserve lists in `js/buildings.js` with one mode table (Part 0).

## 1. What stands there now, footprint and geodata

The 18th-century church is intact and in Catholic use; its exterior has been plastered since the early 19th century and
keeps the classical west tower, the hipped slate roof and the east sacristy/avant-corps shown in today's photographs.
The 1945 hand-over removed some Evangelical interior details, but no exterior mass was demolished or added, so the
model is today's state. Sources: [pl.wikipedia](https://pl.wikipedia.org/wiki/Ko%C5%9Bci%C3%B3%C5%82_Wszystkich_%C5%9Awi%C4%99tych_w_Poznaniu),
[NID zabytek.pl](https://zabytek.pl/en/obiekty/poznan-kosciol-ewangelicki-pw-sw-krzyza-ob-kosciol-pw-wszyst),
[parish site](https://ws.archpoznan.pl/), [Poznan.pl](https://www.poznan.pl/mim/turystyka/koscioly-zabytkowe,poi,2471/-,40389.html),
and the 2012/2018 Commons photographs ([west-south-west](https://commons.wikimedia.org/wiki/File:Kosciol_Wszystkich_Swietych_Poznan2.jpg),
[2018 set](https://commons.wikimedia.org/wiki/Category:All_Saints_church_in_Pozna%C5%84)). The current GUGiK national
orthophoto mosaic (WMS layer `Raster`, standard resolution, retrieved 2026-11-28, `BBOX=52.4055,16.9375,52.4091,16.9415`,
`900×900`) shows the same white hall, west tower, eastern projection and hipped roof as the supplied 768 × 768 aerial
crop. The brief's "18th-century church of the former Protestant community" is correct; the model shows today's
white-plastered Catholic church, not a reconstructed Evangelical interior.

- The outline was verified in `tools/data/poz_buildings.json` as `way/107957751` (`name="Kościół pw. Wszystkich
  Świętych"`, `building=church`, `addr:street=Mostowa`, `addr:housenumber=1`, 98 raw vertices, area 900 m²). It was
  copied unchanged into `tools/data/poz_landmarks.json` from the committed `poz_buildings.json` snapshot (identical
  geometry and tags; the snapshot is frozen and rebuilt offline, documented in `docs/geodata.md`). The file now has
  **69 elements** (60 ways, 8 relations, 1 node); `tools/data/q_poz_landmarks.overpassql` gained the exact name and
  `way(107957751)`, and `tools/poz-extra.mjs` gained `LANDMARK_ELEMENTS` and `LANDMARK_H` entries.
- `GEO.landmarks` now has **57** sites. The fitted site is `(x, z) = (386.0, 141.1)`, `w × d = 32.7 × 40.5 m`,
  `ang = -0.3791 rad (-21.7°)`, `h = 36.0 m`, `area = 900 m²`; the generated `LANDMARK_SITES` ring is a 27-vertex
  simplification. The model is authored in that frame (local `x` west→east, local `z` north→south): a `19.8 × 38.7 m`
  hall, a west tower at the centre of the long west side (`x -16.3..-10.3`, `z -4.5..5.6`), an east two-storey
  sacristy (`x 9.25..16.3`, `z -5.2..5.2`) and shallow `8.9 m` end avant-corps at `z ±19.34..20.27`.
- **No OSM neighbour shares a wall.** The nearest buildings are `way/440458496` (`7.50 m`), `way/440911597`
  (`13.25 m`), `way/440458468` (Łazienna 1a, `19.62 m`), `way/440458558` (`20.97 m`) and the Plebania
  (`way/187397403`, `23.20 m`); all remain generic and are not modelled as extra masses.
- **No rotated inner groups:** every mesh is authored unrotated at the local origin, so `fitToSite` keeps
  `scale = (1.000, 1.000, 1.000)` and the exact fitted origin `(386.00, 141.10)`. The local model AABB is
  `33.82 × 36.00 × 41.14 m` (world-axis `34.81 × 36.00 × 43.65 m` after the `-0.3791 rad` turn) including the
  entrance steps and the two statues (the OSM outline alone is `32.66 × 40.54 m`).
- The church is reserved through the new `LANDMARK_RESERVE_MODES` table in **`'commit'` mode**. Post-subdivision
  `commitLandmarkReserves` suppresses only the generic masses inside `way/107957751`; the city-wide generic collider
  count in the landmark harness changes **51,649 → 51,642** (7 removed, 0 added, 0 reshaped). Block 607's lot record
  `Stare Miasto_336_248` drops from 11 to 4 footprints; its four retained outside masses are byte-identical to
  `46efb84` (`sha256` prefix `ed40657b78688795` in the production-rail density harness, which changes
  51,632 → 51,625). No other block changes: the whole-city generic footprint/collider digest is pinned in
  `tests/buildings-density.test.cjs` (`c9d1745b…`), and the `Stare Miasto_336_248` neighbour digest is pinned
  separately.
- **Road, rail, trees:** the minimum `roadClearance` along the OSM ring is **9.706 m** (nearest roadway at
  `(397.1, 123.7)`); the nearest generated `GEO.rail` tram/mainline centreline is **319.50 m** from the ring (**340.08 m**
  from the site centre), on the southern **Józefa Dowbora-Muśnickiego** alignment around world `(307.44, 471.98)`, so the
  Garbary tracks are untouched. The six surveyed OSM trees within `50 m` (all north of `z = 119`) pass the production
  tree-wall checker; no `noTreeWall` exemption is used.

## 2. Height calibration

Calibrated against the dated **2024-09-17 GUGiK airborne LiDAR** sheet **`N-33-130-D-d-2-1`** (PL-EVRF2007-NH /
EPSG:2180):

- [GUGiK NMPT 2024 (0.5 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMPT/80271/80271_1539191_N-33-130-D-d-2-1.asc)
- [GUGiK NMT 2024 (1.0 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMT/80272/80272_1539297_N-33-130-D-d-2-1.asc)

Method: the 0.5 m NMPT lattice was sampled at cell centres inside the projected OSM polygon (3,595 cells) and the 1.0 m
NMT grid bilinearly; the `41 × 41` (`±20 m`, `n = 1,681`) NMT site window is centred on EPSG:2180 `(359894, 506594)`, the nearest 1 m
NMT cell to the outline centre. Site-window NMT median **58.18 m**; `NMPT − NMT` median **18.69 m**, p25/p75/p90/p95/p99
**16.75 / 21.13 / 23.34 / 27.87 / 32.27 m**. The summit cell is EPSG:2180 `(359884.0, 506598.5)` (the cross finial),
NMPT **94.30 m**, bilinear NMT **58.28 m** → **36.02 m** pointwise, **36.12 m** vs the site-window median (58.18 m);
the model top is **36.0 m**.

| Feature | Sampled `NMPT − NMT` | Model | Note |
|---|---:|---:|---|
| Nave eaves / hipped slate ridge | `15.0–15.6 / 23.7 m` | **15.0 / 23.8 m** | Ridge along the long north–south axis, hips at both ends |
| West tower belfry cornice / copper helm / cross | `26.0 / ~33.2 / 36.02 m` | **26.0 / 33.2 / 36.0 m** | Ogee helm, orb and wrought-iron cross; lidar summit at the cross |
| East sacristy eave / hipped roof / pediment | `15.2 / 18.5–20.0 / 15.2 m` | **15.2 / 19.8 / 15.2 m** | Two-storey avant-corps; pediment at the eave apex |
| North/south end pediments | `16.5–17.0 m` hip surface | **14.55 base / 17.55 apex** | Closed prism in front of the hip roof |
| Main portal / flanking portals / window sills | `0–4.5 m` | **0–4.45 / 3.55 m** | Three west portals; Sts Peter and Paul statues |

## 3. Geometry, materials and runtime cost

- `buildKosciolWszystkichSwietych` (`js/landmarks-historic.js`) authors merged per-material `parts` / `emit` geometry:
  a hipped `M.slate` roof with exact shared eave/ridge/hip vertices and closed, edge-to-edge eave soffits, the
  west tower (wider entrance storey, 8.0 m shaft, corner pilasters, belfry louvres, oculus, shaft window, portal and
  statues, granite steps), a four-sided **dark patinated-copper ogee helm in `M.slate`** (the shared palette's matte
  dark metal), a `M.bronze` orb and `M.darkMetal` cross (the shaft is split at the bar, so no two cross boxes share a
  face), the east sacristy/avant-corps with its hipped roof and east pediment, and the two end pediments. Walls are
  `M.plasterCream`; pilasters, surrounds, cornices and pediments `M.plasterWhite`; the plinth and steps `M.stoneGrey`;
  doors `M.wood`; window panes `M.glassLit` with the church `0.20` lit share.
- **40 unique lit window panes**, **8 pre-batch meshes**, **1,790 triangles**, zero `M.steel` mirror meshes and zero
  `M.copper` (the white cornice and slate soffit form the eave).
- Pinned Three.js `Landmarks` batch (measured in the browser after `batchStaticGroupMeshes`): **179,757 → 181,547
  triangles** (`+1,790`) and **63 → 63** batch drawables (`+0` draw calls).
- **70 site-collider OBBs** (walls to the eaves, 20 stepped main-roof bands, 8 tapering bands per end pediment, the tower
  base/shaft and 8 helm bands, separate orb/shaft/bar cross volumes, the sacristy walls and 12 hip bands, three step
  bands and two statue pedestals). All are turned OBBs after `fitToSite`; no circles or unrotated boxes.
- Coverage was measured in the browser on the live batched `Landmarks` geometry, isolating the church (1,790 triangles;
  the scene-bbox candidate scan sees 1,792, including two adjacent landmark triangles) on a **0.25 m lattice with world
  origin `(355, 105)` sampling through `(420, 180)`**, projected onto the **27-vertex** OSM ring: **99.16 %**
  (14,220 of 14,341 cells) with **937 outside cells = 58.6 m²** (the 0.15 m eave overhang, steps/statues, and the
  pilaster recesses the simplified straight walls fill). The outside is visual only; no collider reaches into a roadway.

## 4. Browser checks

Served at `http://127.0.0.1:8660`, headless Chrome 158 (`--headless=new --enable-unsafe-webgpu --use-angle=metal`,
`1280×720`, own `--user-data-dir` under `.agent-task/`, cache disabled via CDP, HUD hidden). `CameraSystem.update` was
pinned through the page's module prototype. **0 console errors, 0 warnings, 0 exceptions** on WebGPU high
(`#hud-backend = WebGPU`) and on WebGL2 low (`?backend=webgl&quality=low`, `#hud-backend = WebGL2`).

Ten screenshots in `.agent-task/shots/` (not committed; paths are working-tree only):

1. `01-west-front-midday.png` — street-level west front with the tower portal, flanking portal, statues, belfry and the
   nave's two-tier arched windows from the churchyard (WebGPU high, midday).
2. `02-north-pediment-joint-midday.png` — close daylight view of the north end pediment: its front, the closed east rake
   return and the hipped slate roof behind, with no sky slit at the joint (WebGPU high, midday).
3. `03-east-sacristy-midday.png` — east two-storey sacristy/avant-corps with its pediment and windows, with the nave
   wall and roof edge behind (WebGPU high, midday).
4. `04-tower-shoulder-joint-midday.png` — close daylight view of the tower base shoulder: the capped top, the restored
   west-wall strips beside the narrower shaft and the nave wall, with no green gap through the shoulder (WebGPU high,
   midday).
5. `05-drone-midday.png` — drone overview of the whole church in its block, with Mostowa, Grobla, the Plebania and the
   surrounding generic city intact (WebGPU high, midday).
6. `06-west-front-midnight.png` — midnight silhouette of the west front, tower and nave from the same churchyard
   viewpoint, with the street lighting and one warm-lit upper-tier window (WebGPU high).
7. `07-tower-midnight.png` — midnight close view of the tower shaft and belfry against the night sky, one warm-lit
   window at the left (WebGPU high).
8. `08-tower-shoulder-joint-webgl-low.png` — `04` repeated on WebGL2 low: same capped shoulder and restored strips.
9. `09-north-pediment-joint-webgl-low.png` — `02` repeated on WebGL2 low: same pediment front, rake return and hip.
10. `10-drone-webgl-low.png` — `05` repeated on WebGL2 low: same block, roofs and surroundings.

No coplanar surfaces or open sky slivers were found in the close grazing views: the roof faces share exact eave/ridge/
hip vertices, the eave soffits meet edge-to-edge at the four corners, the tower base shoulder is capped and the west
nave wall closes against the narrower shaft, the end pediments are closed triangular prisms with rake returns, and the
sacristy roof/east pediment meet at the eave. A same-facing and back-to-back coplanar-face scan of the church geometry
reports zero doubled surfaces. The night shots are deliberately silhouettes; the church has no floodlighting and only
the standard warm `M.glassLit` panes.

## 5. Tests

`node --test tests/` passes. New/updated coverage:

- `tests/landmark-heights.test.cjs`: `Kościół Wszystkich Świętych` site height/pin, exact scale and fitted origin,
  zero inner rotations, summit 36.0 m, 70 OBB colliders, unique downward surfaces (helm, slate slopes, sacristy roof,
  hip), grazing joint probes (west eave, tower-to-helm, sacristy pediment/eave, north pediment apex, the REVIEW joint
  rays, the plinth/cornice trim joins and the eave-soffit corner), both-sides `buildingContact` probes (nave/tower/
  sacristy walls, tapered pediment bands, roof air, steps, split cross), a same-facing and back-to-back coplanar-face
  scan, six OSM trees, and the updated city-wide generic collider count `51,642`.
- `tests/buildings-density.test.cjs`: whole-city generic footprint/collider digest (Part 0 guard + the 7 expected
  church suppressions) and the block 607 neighbour record `Stare Miasto_336_248` with four byte-identical outside
  footprints (`ed40657b78688795`).
- `tests/landmarks-historic.test.cjs`: 21 historic building groups and 1,530 unique `M.glassLit` panes (the church
  adds 40); the new site is in the height/registration/pin list with target 36.0 m.
- `tests/geodata.test.mjs`: exact 57-landmark list and byte-identical offline rebuild with the new
  `way/107957751` snapshot.
