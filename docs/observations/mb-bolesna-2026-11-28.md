# Kościół Matki Boskiej Bolesnej — 2026-11-28

Hand-modelled **Kościół Matki Boskiej Bolesnej** (ul. Głogowska 97, Łazarz) in `js/landmarks-historic.js` as one
landmark site, leaving Głogowska, its tram tracks and the surrounding lots untouched. The church is the Łazarz parish
church: an 1899–1901 neo-Romanesque red-brick basilica with a west tower and an 11 m openwork HCP steel spire, today in
intact parish use. The 2016 night photograph shows it floodlit at that time; the simulation does not model that
floodlighting.

## 1. What stands there now, footprint and geodata

The church is intact and in Catholic parish use. The 2013–2016 photographs and the current national orthophoto show the
same red-brick exterior, patinated green copper nave/aisle/apse roofs, the west tower with its clock stage and octagonal
belfry, and the 11 m, 7 t steel lattice spire made in the HCP works; the record does not establish an unbroken
1901–2013 exterior history. Sources:

- [pl.wikipedia: Kościół Matki Boskiej Bolesnej w Poznaniu](https://pl.wikipedia.org/wiki/Ko%C5%9Bci%C3%B3%C5%82_Matki_Boskiej_Bolesnej_w_Poznaniu)
  — 1899–1901, Maksymilian Wilczewski after Stanisław Borecki, neo-Romanesque red-brick basilica, west tower,
  openwork steel spire (11 m, 7 t, HCP), green copper roofs, NID A-197 (29 June 1977).
- [zabytek.pl record](https://zabytek.pl/pl/obiekty/zabytek?inspire_id=PL.1.9.ZIPOZ.NID_N_30_BK.171005&rejestr=rejestr-zabytkow)
  and the [parish site](https://mbbolesna.archpoznan.pl/).
- [Krzyślak & Kurzawa, *Fasada kościoła „na Łazarzu” w Poznaniu* (2015, PDF)](https://bibliotekanauki.pl/articles/1039596.pdf)
  — the surviving Wilczewski facade drawing, the simplified basilica without a transept (side chapels/porches), the
  39 m brick tower and the 11 m steel spire.
- Commons photographs: [west front](https://commons.wikimedia.org/wiki/File:Ko%C5%9Bci%C3%B3%C5%82_MBB_w_Poznaniu.jpg),
  [west tower](https://commons.wikimedia.org/wiki/File:Pozna%C5%84,_ko%C5%9Bci%C3%B3%C5%82_par._p.w._Matki_Boskiej_Bolesnej,_1899-1901_01.JPG),
  [west front and portals](https://commons.wikimedia.org/wiki/File:Pozna%C5%84,_ko%C5%9Bci%C3%B3%C5%82_par._p.w._Matki_Boskiej_Bolesnej,_1899-1901_02.JPG),
  [south porch and apse](https://commons.wikimedia.org/wiki/File:Pozna%C5%84,_ko%C5%9Bci%C3%B3%C5%82_par._p.w._Matki_Boskiej_Bolesnej,_1899-1901_09.JPG),
  [2016 floodlit east end](https://commons.wikimedia.org/wiki/File:Ko%C5%9Bci%C3%B3%C5%82_Matki_Boskiej_Bolesnej_na_%C5%81azarzu_-_panoramio.jpg).
- Current GUGiK national orthophoto mosaic ([WMS `StandardResolution`, layer `Raster`](https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/StandardResolution?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=Raster&STYLES=&CRS=EPSG:4326&BBOX=52.3908,16.8945,52.3942,16.9012&WIDTH=1000&HEIGHT=680&FORMAT=image/jpeg),
  retrieved 2026-11-28, `BBOX=52.3908,16.8945,52.3942,16.9012`, 1000 × 680) shows the same brick church, green roofs,
  west tower and rounded east apse as the aerial crop and photographs.

- The outline was verified in `tools/data/poz_buildings.json` as `way/164921869` (`name="Kościół pw. Matki Boskiej
  Bolesnej"`, `building=church`, `addr:street=Głogowska`, `addr:housenumber=97`, `ref:nid=A/M197`, 103 raw vertices,
  area 1,014 m²). It was copied unchanged into `tools/data/poz_landmarks.json` from the committed `poz_buildings.json`
  snapshot (identical geometry and tags; the core OSM snapshot stays frozen and is rebuilt offline, as documented in
  `docs/geodata.md`). The snapshot now has **70 elements** (61 ways, 8 relations, 1 node);
  `tools/data/q_poz_landmarks.overpassql` gained the exact name and `way(164921869)`, and `tools/poz-extra.mjs` gained
  `LANDMARK_ELEMENTS` and `LANDMARK_H` entries.
- `GEO.landmarks` now has **58** sites. The fitted site is `(x, z) = (-2461.7, 1784.0)`, `w × d = 49.4 × 27.3 m`,
  `ang = -0.4672 rad (-26.8°)`, `h = 48.8 m`, `area = 1,014 m²`; the generated `LANDMARK_SITES` ring is a 59-vertex
  simplification. The model is authored in that frame (local `x` west→east, local `z` north→south): a 35.9 m long,
  22 m wide three-aisled nave, an 11.2 m wide west-tower projection at `x -24.7..-19.3`, shallow 7.2 × 2.6 m north and
  south porches at `x 2.2..9.4`, a lower chancel, a 5.5 m radius rounded east apse and a 28.2 m ridge turret.
- **No OSM neighbour shares a wall.** The nearest buildings are `way/585945219` (apartments, 14.7 m), the Plebania
  (`way/164922036`, Głogowska 97a, 15.4 m), the kindergarten (`way/164922062`, Głogowska 97, 22.7 m), then
  `way/692830893` (31.7 m) and `way/164911453` (31.8 m). All remain generic; no extra mass was needed at a shared wall.
- **No rotated inner groups:** every mesh is authored unrotated at the local origin, so `fitToSite` keeps
  `scale = (1.000, 1.000, 1.000)` and the exact fitted origin. The local model AABB is `50.56 × 48.80 × 27.76 m`
  (including the entrance steps and the two statue pedestals); the world-axis AABB is `48.40 × 48.80 × 38.11 m` after
  the `-0.4672 rad` turn, while the OSM outline itself is `49.4 × 27.3 m`.
- The church is reserved through `LANDMARK_RESERVE_MODES` in **`'commit'` mode**. Post-subdivision
  `commitLandmarkReserves` suppresses all 11 generic masses inside `way/164921869` on block 1137. The city-wide generic
  collider count changes **51,642 → 51,631** (11 removed, 0 added, 0 reshaped) in the landmark harness, and
  **51,625 → 51,614** in the production rail-clearance harness (`tests/buildings-density.test.cjs`). Block 1137's
  record `Łazarz_-2463_1782` goes from 11 to 0 footprints; the adjacent block 1103's eight records are byte-identical
  (digest `3ded2cce8c57f9a3…`), and the whole-city generic footprint/collider digest is pinned at
  `f11aedacdba79456a44c4c46984e21e36207198361edd91bb3c8e18da0470948`.
- **Road, rail, trees:** direct segment distances from the generated 59-vertex ring (ring vertex `(-2482.3, 1769.9)`
  to the raw OSM segment; the world frame is x east, z south, `ang -0.4672 rad`) give **20.56 m** to the nearest
  ul. Głogowska centreline segment at `(-2499.32, 1758.36)` and **15.66 m** from the edge of its 9.8 m mapped
  carriageway. The runtime `roadClearance` index is exact only within 6 m, so it cannot substantiate the old 18.43 m
  claim. The nearest `GEO.rail` tram centreline is **24.59 m** at `(-2502.62, 1756.06)` on the Głogowska alignment
  (line routes 7/18/25/31/37), so the tracks and catenary stay untouched. All **35** surveyed OSM trees within 60 m of
  the ring (18 within 50 m of the site centre) clear the production tree-wall checker; the nearest is **10.24 m** from
  the ring on the positive-z (south) side at `(-2467.5, 1807.8)` (17.6 m tall). No `noTreeWall` exemption is used.

## 2. Height calibration

Calibrated against the dated **2024-09-17 GUGiK airborne LiDAR** sheet **`N-33-130-D-d-1-3`** (PL-EVRF2007-NH /
EPSG:2180):

- [GUGiK NMPT 2024 (0.5 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMPT/80271/80271_1539189_N-33-130-D-d-1-3.asc)
- [GUGiK NMT 2024 (1.0 m)](https://opendata.geoportal.gov.pl/NumDaneWys/NMT/80272/80272_1539295_N-33-130-D-d-1-3.asc)

Method: the **native 0.5 m NMPT cell centres** inside the projected OSM ring were sampled (4,054 cells; the header's
half-metre lattice is `x = 356955.0 + 0.5 i`, `y = 505080.0 − 0.5 j`) and the 1.0 m NMT grid bilinearly. The
`41 × 41` (`±20 m`, `n = 1,681`) NMT site window is centred on EPSG:2180 `(357002, 505034)`, the nearest 1 m NMT cell to
the outline centre. Site-window NMT median **83.98 m**; native interior `NMPT − NMT` percentiles p1/p5/p10/p25/p50/p75/
p90/p95/p99 **6.10 / 8.44 / 9.01 / 10.14 / 12.06 / 18.05 / 20.13 / 21.06 / 38.66 m**. The highest native DSM cell is
EPSG:2180 `(356983.5, 505044.0)` (the steel spire/orb/cross tip), NMPT **133.38 m**, bilinear NMT **84.61 m** →
**48.77 m** pointwise, **49.40 m** against the 83.98 m site-window median; the model top is **48.8 m**. The earlier
47.52 m came from resampling a non-native point `(356983.6, 505044.4)`, so it was not a native cell and is superseded.
The documented 39 m brick tower plus the 11 m HCP steel spire is about 50 m; the 0.5 m DSM catches the openwork tip at
48.77 m, and the model follows it (the spire base sits at 37.2 m, giving an 11.6 m cage).

| Feature | Sampled `NMPT − NMT` | Model | Note |
|---|---|---:|---|
| Nave ridge (copper gable) | `20.9–21.3 m` | **21.0 m** | Ridge along the west–east axis |
| Aisle lean-to roofs | `8.8 (outer) – 11.2 m (inner)` | **8.8 / 11.2 m** | Outer wall top to the clerestory base |
| Chancel and half-cone apse | `18.84 m` apex | **18.7 m** | Semicircular drum radius 5.5 m; cone to 18.7 m |
| Ridge turret (sygnaturka) | `28.22 m` | **28.2 m** | Copper spire and cross |
| Tower lower-stage roof | `17.0 m` shoulder | **17.0 m** | 11.2 m wide square stage; flat stone deck |
| Tower corner pinnacles | `22.8 m` | **22.8 m** | Four pinnacles on the 17.0 m lower-stage deck |
| Squared shaft / clock / octagonal belfry | `30.5 / 33.5 / 37.2 m` | **30.5 / 33.5 / 37.2 m** | 6.4 m shaft, white clock faces, 8 open arches |
| Openwork steel spire summit | **`48.77 m` pointwise** (`49.40 m` vs site median) | **48.8 m** | 24 ribs, five bracing rings, orb and cross |
| Porch low roof / frontispiece | `11.85 / 15.5 m` | **11.18 / 15.5 m** | Thin gable screen above a low porch roof |
| Main portal / tower window / aisle sills | `0–4.9 / 8.6–14.1 / 3.5 m` | same | Round-arched surrounds, mullions, steps |

## 3. Geometry, materials and runtime cost

- `buildKosciolMbBolesnej` (`js/landmarks-historic.js`) authors merged per-material `parts` / `emit` geometry:
  the three-aisled nave (a 21.0 m copper gable over the 11 m central nave, `8.8 → 11.2 m` lean-to aisle roofs, red-brick
  clerestory walls with two window tiers), the lower chancel (`18.7 m` ridge), the rounded east apse (a 5.5 m
  half-cylinder and a copper half-cone), the shallow north/south porches with rose windows, portals, crosses and tall
  frontispieces, the west tower (a broad 17.0 m lower stage, four corner pinnacles, a 6.4 m shaft, the clock stage, an
  octagonal belfry with eight arched openings and a 24-rib openwork steel spire), the ridge turret, the main west portal
  with its gabled hood and cross, two statues on brick pedestals, granite steps, plinths, string courses, pilasters and
  arcaded frieze bands. Walls are `M.brick`; trim and sills `M.sandstone`; the plinth and dark accents
  `M.clinker`/`M.stoneGrey`; roofs `M.copper`; the spire and crosses `M.darkMetal`; the orb `M.bronze`; doors `M.wood`;
  window panes `M.glassLit` with the church `0.20` lit share. The east end closes with a 15 m chancel wall and a
  15–18.7 m gable behind the apse; the square clock stage and the octagonal belfry meet through stone decks 5 cm apart,
  so the 33.5 m stage top and the 37.2 m belfry cap are both closed surfaces. The three white clock discs (2.0 m
  diameter, dark hands) span **30.85–32.85 m**: 0.26 m below the 33.11 m cornice, 0.35 m above the 30.50 m lower band
  and 0.65 m below the octagon soffit, so each reads as a whole circle on the west, north and south faces.
- **38 unique lit window panes**, **10 pre-batch meshes**, **2,024 triangles**, zero `M.steel` mirror meshes and zero
  `M.gold`. All materials are existing shared landmark materials (`63` static batches before and after). The builder
  runs after Komandoria, so the older church keeps its original pane seeds `1812–1832` (this church owns `1833–1870`).
- Pinned Three.js `Landmarks` batch (measured in the browser after `batchStaticGroupMeshes`): **181,547 → 183,571
  triangles** (`+2,024`) and **63 → 63** batch drawables (`+0` draw calls). The church's 2,024 triangles are exactly the
  triangles isolated by its world AABB in the live batch.
- **94 site colliders** (86 turned OBBs + 8 circles): aisle walls and stepped lean-to roof bands, nave walls and
  15–21 m roof bands, chancel walls and 15–18.7 m bands, twelve apse-drum facet OBBs and three interior masses, eight
  round apse-cone bands, the tower lower stage, four pinnacles, shaft/clock/octagon/spire/cross, the ridge turret and
  its cross, both porches with their ground-level screens and tapered rake bands, the three entrance steps and the two
  statue pedestals. Every wall/roof collider is turned after `fitToSite`; only the round cone uses circles.
- Coverage was measured in the browser on the live batched `Landmarks` geometry, isolating the church (all 2,024
  triangles; no other landmark is within 1 km) on a **0.25 m lattice with world origin `(-2488.44, 1763.23)`, sampling
  through `(-2436.03, 1805.34)`**, projected onto the **59-vertex** OSM ring: **98.84 %** (15,984 of 16,171 cells) with
  **43.94 m²** outside (the entrance steps, statue pedestals, tower pinnacles, porch frontispieces and the small roof/eave
  projections beyond the simplified straight walls). The outside is visual only; no collider reaches into a roadway or
  the tram track.
- No doubled coplanar faces (same-facing or back-to-back) in the church geometry: the source-slice scan reports
  **0** intersections above 1e-3 m². Downward probes on the nave, aisle, chancel, apse cone, porch, tower deck, spire
  bands and both crosses return a unique nearest surface; two-sided probes close the east end at `y 5` and `y 12`
  and the octagon deck at radius 2.97 m; the grazing joint probes close the aisle eave, clerestory, chancel/nave step,
  ridge, tower shaft, apse eave, porch rake and ridge-turret spire.

## 4. Browser checks

Served at `http://127.0.0.1:8680`, headless Chrome 158 (`--headless=new --enable-unsafe-webgpu --use-angle=metal`,
`--window-size=1280,720`, own `--user-data-dir` under `.agent-task/`, cache disabled via CDP, HUD hidden). The captured
viewport is 1280 × 577. `CameraSystem.update` was pinned through the page's module prototype. **0 console errors,
0 warnings, 0 exceptions** on WebGPU high (`#hud-backend = WebGPU`) and on WebGL2 low
(`?backend=webgl&quality=low`, `#hud-backend = WebGL2`).

Ten screenshots in `.agent-task/shots/` (not committed; paths are working-tree only). This fix round replaced the
clock views on both backends (`01`, `03`, `05`, `06`, `07`, `09`, `10`) so each shows the whole round clock disc;
`02`, `04` and `08` do not frame the tower and were kept. The night look is unchanged by the geometry fixes and was
not retaken here:

1. `01-west-front-midday.png` — street-level west front from Głogowska: the portal, gabled hood, the two statues, the
   tower with its pinnacles, the clock stage with a whole round clock disc, the octagonal belfry and spire, between the
   street frontages (WebGPU high, midday).
2. `02-south-side-porch-midday.png` — south aisle with both window tiers, the porch frontispiece with its rose window
   and round-arched portal, the copper aisle roof and the tower/spire behind; a street tree at the left edge (WebGPU
   high, midday).
3. `03-tower-clocks-midday.png` — the west face of the tower from the street, close in: the complete 2.0 m white clock
   disc with its black hands, 0.26 m of bare brick under the cornice and 0.35 m above the lower band, then the
   octagonal belfry and spire base (WebGPU high, midday).
4. `04-apse-flanks-midday.png` — the painted-copper half-cone over the rounded east apse, its five windows, and both
   flanking aisle end walls and the chancel wall behind (WebGPU high, midday).
5. `05-belfry-octagon-midday.png` — the clock stage from above, looking down: the whole west and south clock discs under
   the cornice, the stone cap ring, the eight arched openings and the spire ribs, with no background visible under the
   octagon (WebGPU high, midday).
6. `06-drone-midday.png` — drone overview of the whole church with the full spire and cross, its round west clock,
   Głogowska and its trams, the street trees and the surrounding generic blocks (WebGPU high, midday).
7. `07-tower-clocks-webgl-low.png` — `03` repeated on WebGL2 low: the same whole clock disc, band gaps and belfry.
8. `08-apse-flanks-webgl-low.png` — `04` repeated on WebGL2 low: the same apse, cone and both flanks.
9. `09-belfry-octagon-webgl-low.png` — `05` repeated on WebGL2 low: the same two whole clock discs, clock-stage/octagon
   cap and spire cage.
10. `10-drone-webgl-low.png` — `06` repeated on WebGL2 low: the same block, church and full spire.

The close views show no open sky slivers or z-fighting at the joints the review named: the east end is a 15 m chancel
wall plus a 15–18.7 m gable behind the apse, the aisle end walls overlap the enlarged drum, the tower has no front-gable
screen (the real tower steps back from its 17 m cornice to the shaft), the square clock stage and octagonal belfry meet
through stone decks, the porch frontispiece is a closed 0.35 m screen to its 11 m base with tapered rake bands, and the
spire cage is open by design. The clock discs are whole circles on the west, south and north faces: a base-anchored
disc outline had put the old disc centre 1.0 m too high, so its upper half sat behind the cornice and the octagon
soffit. The drone shows the full 48.8 m spire and cross. The simulation keeps only the city street lighting and the
`M.glassLit` panes; the real church's floodlighting is not modelled.

The current orthophoto shows a green churchyard with trees north, east and south of the church and the paved Głogowska
forecourt on the west, with the Plebania 15.4 m and the kindergarten 22.7 m away. The simulation's block 1137 ground is
a generic paved plaza: the `commit` reserve suppresses the 11 generic masses inside the 59-vertex OSM ring, but the
block's ground material is the procedural plaza and extends well beyond the church site. The church site itself is
fully occupied; the bareness is outside it, in the generic block layout, and is recorded for the backlog rather than
fixed in this landmark (the generator was not changed).

## 5. Tests

`node --test tests/` passes: **728 tests, 728 passed, 0 failed, 0 cancelled, 0 skipped, 0 todo** (145.65 s on the
amended commit; Node 26.13.1). New/updated coverage:

- `tests/landmark-heights.test.cjs`: `Kościół Matki Boskiej Bolesnej` site height/centre/outline/pin, exact scale and
  fitted origin, zero inner rotations, summit 48.8 m, 94 site colliders (86 OBBs + 8 round cone bands), unique downward
  surfaces (nave, aisles, chancel, apse cone, porch, tower deck, spire bands, both crosses), two-sided east-end rays at
  y 5 and y 12, the octagon deck at r 2.97 m, the square/octagon soffit, the three clock faces (a 1.0 m radius, centre
  31.85 m, top below the 33.11 m cornice and bottom above the 30.5 m stage floor, rim rays hitting the disc first as it
  lies 3 cm proud, rays just outside the rim reaching bare brick, no other geometry inside the disc bounds and both
  hands wholly inside the disc), five rib-line brace radii, grazing joint probes (aisle eave, clerestory, chancel/nave
  step, nave ridge, tower shaft, apse eave, porch rake, ridge turret), both-sides `buildingContact` probes
  (aisle/tower/apse/porch walls, the tapered porch rake, the porch screen at ground level, the ridge-turret cross, roof
  air/bands, pinnacle, steps, statues, spire, ridge turret), the apse arc on both flanks at two heights, a same-facing
  and back-to-back coplanar-face scan (still **0**), 18 OSM trees, direct Głogowska/tram/tree clearances, and the
  updated city-wide generic collider count `51,631`.
- `tests/buildings-density.test.cjs`: the whole-city generic footprint/collider digest and the
  `Kościół Matki Boskiej Bolesnej` block 1137 (0 footprints) / block 1103 (byte-identical) record check.
- `tests/landmarks-historic.test.cjs`: 22 historic building groups and 1,568 unique `M.glassLit` panes (the church adds
  38); the new site is in the height/registration/pin list with target 48.8 m; Komandoria keeps its original
  `1812–1832` pane seeds because the church now builds after it (`1833–1870`).
- `tests/geodata.test.mjs`: exact 58-landmark list and a byte-identical offline rebuild with the new
  `way/164921869` snapshot.
