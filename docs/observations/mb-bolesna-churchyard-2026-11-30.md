# Kościół Matki Boskiej Bolesnej churchyard — 2026-11-30

Branch `cc-bolesna-green` (based on `poznan` `b8e64c5`). The [MB Bolesna record](mb-bolesna-2026-11-28.md) left the
church standing in a bare grey square. This round gives the churchyard its lawn and trees on the north, east and south
sides and leaves the Głogowska forecourt and a path round the walls paved. The church site, model, colliders and reserve,
Głogowska, its tram tracks and every generic building are unchanged.

## 1. What was bare, and where the ground really comes from

The backlog named block 1137 as the bare ground. It is not the whole story. Block 1137 (`Łazarz_-2463_1782`, 1,696 m²) is
only the church lot: a 3–10 m wide ring round the 1,014 m² church outline. The large grey area in the browser is the
unnamed OSM square **`PLAZAS[87]`** (47 vertices, x −2506…−2409, z 1751…1822), which maps the whole yard with the church
outline as its single hole. `city-grid.js` paves every plaza, so the yard was paved to its edge, with the occasional
generic planter tree and a few benches and lamps. The block's own generic masses were already gone (the `commit` reserve
of the previous round), and its records are untouched here. Block 1137's sidewalk slab under the ring stays as it was.

## 2. Sources

- Current GUGiK national orthophoto, [WMS `HighResolution`, layer `Raster`](https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/HighResolution?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=Raster&STYLES=&CRS=EPSG:4326&BBOX=52.39224907365323,16.897125918731437,52.39283321151138,16.898521929775466&WIDTH=1900&HEIGHT=1300&FORMAT=image/jpeg),
  retrieved 2026-11-30, `BBOX=52.39225,16.89713,52.39283,16.89852` (about 95 × 65 m round the church, 1900 × 1300 px, 20 px
  per metre, world `x = −2510 + px/20.02`, `z = 1750 + py/20`). It shows: a red-brick paved forecourt west of the tower from
  the Głogowska wall and gate to the portal; a 5–6 m red-brick band along the south wall, widening round the apse; a
  narrow earth/brick path east of the apse; and dense tree crowns with grass beneath them to the north (a mass of 8–12 m
  crowns), east and south-east. Past the south edge of the square a hedge and street trees follow Floriana Stablewskiego.
  The source image is kept in `.agent-task/data/` and is not committed.
- OSM, from the committed snapshot: the square `PLAZAS[87]` (outline with the church as hole) and the Grota Maryjna plaza
  `PLAZAS[36]` (a Lourdes grotto, x −2427…−2422, z 1776…1784) that sits inside the yard. The snapshot has no
  `landuse=grass`, `leisure`, `natural=tree` or `barrier` objects inside the yard, so the surveyed OSM trees (18 within
  50 m of the church) stand only on the Głogowska frontage and along the street south of the square, and all stay as they
  were. The yard trees below are generic, placed where the orthophoto shows crowns.

## 3. What changed

- `js/city-config.js` (`MB_BOLESNA_CHURCHYARD`, after `TEATR_POLSKI_LAWNS`): one lawn outline (the square, minus
  the forecourt, the path round the church, a 0.6 m kerb, the Grota plaza and the square's south-east lobe) plus one hole,
  and 14 yard trees. Derived once offline with `polygon-clipping` from the square (inset 0.6 m), the church outline
  buffered by 2.2 m (5.2 m along the south wall and the apse, `side ≥ −2` from the church axis), everything west of
  `x = −2472` (the forecourt), `PLAZAS[36]` buffered by 1.2 m, the NW wedge touching the Plebania (`x < −2462, z < 1762`),
  the narrow south-west sliver and the south-east lobe beyond `z = 1811.5`, then simplified (RDP 0.2 m, 66 + 31 vertices).
  The numbers are committed, not recomputed at boot. Net lawn area **839.1 m² − 42.3 m² = 796.8 m²**.
- `js/city-grid.js`: a section 6b draws the lawn as a flat slab (`createExtrudedPolygonMesh(outer, 0.2, 0.06, lawnMat,
  …, holes)`, joined to the merged park-lawn mesh and its material, so no draw call or pipeline is added) and pushes the 14
  trees into `treeSites`; plaza benches and planters skip the lawn (`clearOfYard`); lamps stay.
- Why a flat slab and not a granite-coped park bed or the buildings' courtyard slab: the park bed pass is tied to park
  *blocks* and insets its lawn 5 m inside the block outline (block 1137 is only 3–10 m wider than the church, and the real
  yard is the square outside it); the courtyard slab (`blk.yards`, `buildings.js`) belongs to the generic block layout,
  which this task must leave byte-identical. The flat slab is what the part-park lawns and the Teatr Polski lawns already
  use (0.2 m + 0.06 m on the paving), so the look matches the existing lawns and the slab sits 2 cm above the 0.24 m plaza
  paving and 4 cm above the 0.22 m sidewalk.
- No generic mass sits on the real green (the churchyard has none; the previous reserve already cleared the church), so
  nothing was removed and nothing needed reporting first.

Species: 9 lime, 3 maple, 2 robinia crowns at scale 0.87–1.05 (the 15-tree first pass lost the one tree 0.59 m from a plaza
lamp post). Every tree is on the lawn, at least 1 m inside its edge, at least 3 m from the grotto hole, outside the
church outline, at least 6 m from every other yard tree, at least 1.5 m from every lamp post, and passes the production
wall predicate (`createTreeWallChecker` with the church and generic building colliders, `treeY 0.26`, tier 1, squeeze 1,
no `noTreeWall` exemption). That is the same predicate `street-details.js` applies to every park & plaza tree, so none is
dropped at boot.

## 4. Numbers

- Lawn by side of the church, within 14 m of its outline: north **213 m²**, east of the apse **398 m²**, south of the
  church **20 m²** (a narrow strip: the real south side is mostly the paved band), west **0 m²**. 127 m² of the lawn is
  inside block 1137's outline.
- Forecourt: the facade normal from the portal at (−2483.98, 1772.76) runs paved and lawn-free to the square's edge 11 m
  out at (−2493.8, 1767.8), **4.97 m** from the Głogowska carriageway edge (one 4.6 m sidewalk band). No prop, trunk,
  church or generic collider lies within 0.4 m of that line.
- The yard's nearest carriageway is Floriana Stablewskiego, **13.5 m** from the lawn edge after the south-east lobe was
  cut (it was 7.1 m, 2.5 m past the 4.6 m sidewalk, with the lobe).
- Planters: 141 → **140** (one plaza planter on the lawn is replaced by yard trees). Block 1137 digest before **and** after
  `6078345e77156abd59183810d0146498591643e400b1e7755a6c2668d48d6ae7`; every other block (`allBlocks` minus 1137, 21,689 of
  the 21,690 records) before **and** after `f553e5381576fb221f1e84632507db1349372f2e5b72c558b9d7291ab23cc108` (real rail
  clearance; stub clearance `d5991db4523ca0eb…`), measured on the pristine `git archive b8e64c5` and on this tree. Generic
  colliders 51,626 before and after.
- Reduced tree-distribution fixture (no landmark walls): sites `[45627, 48749, 21939, 1979] → [45635, 48752, 21939, 1981]`
  by species, OSM sites unchanged at 32,806.

## 5. Pedestrians and traffic

Pedestrian routes follow the roadside sidewalk lines and the mapped `pedestrianWays`, never plazas or lawns (`walkable`
only widens park-block surfaces; plazas are not read by `pedestrian-routes.js`). The lawn is a render-only slab: it adds
no footprint, no collider and no route, and the nearest carriageway is 13.5 m away, so no pedestrian spawn, route or
crossing changes and `tools/accept-traffic.mjs` was not run. A test pins the 12 m clearance of the lawn from every
carriageway edge and mapped pedestrian street. The trees add trunk colliders (0.56 × scale m boxes) like every other
park & plaza tree; none is within 6 m of the forecourt walk.

## 6. Tests

- `tests/park-paving.test.cjs` (new): the lawn is drawn once as a 0.2 m + 0.06 m slab with the grotto hole; no lawn
  inside the church outline or within 2.0 m of it; lawn north (≥ 120 m²), east (≥ 300 m²) and south (≥ 20 m²) and none west;
  127 m² inside block 1137; the forecourt walk from the portal to the Głogowska edge is on `PLAZAS[87]`, off the lawn,
  outside the church and free of colliders, 3–6.5 m from the carriageway; every one of the 14 trees is on the lawn, clear
  of walls by the production predicate, planted with its trunk collider, 6 m from the others and 1.5 m from lamps; no
  bench or planter on the lawn; the 18 surveyed OSM trees within 50 m unchanged; the lawn 12 m from every carriageway and
  pedestrian street. The planter count there is now 140.
- `tests/buildings-density.test.cjs`: block 1137 and all other blocks byte-identical (digests above).
- `tests/tree-distribution.test.cjs`: the reduced-fixture pins moved as in section 4 (sites, species counts, collider and
  site digests, species mesh count 25,316 → 25,321).
- `node --test tests/` passes (see `.agent-task/REPORT.md` for the run).

## 7. Browser checks

Served the worktree and, for the before frames, the pristine `git archive b8e64c5`; headless Chrome 158
(`--headless=new --enable-unsafe-webgpu --use-angle=metal`, 1280 × 720, own `--user-data-dir` under `.agent-task/`,
cache disabled, HUD hidden, midday, camera pinned by patching `CameraSystem.prototype.update`). **0 console errors,
warnings or exceptions** on WebGPU high (`#hud-backend = WebGPU`) and on WebGL2 low (`?backend=webgl&quality=low`,
`#hud-backend = WebGL2`). Ten screenshots are in `.agent-task/shots/` (not committed):

- **Drone, 42 m above the south side, looking at the whole church** (`after-gpu-drone`, `after-low-drone` after;
  `before-gpu-drone` before): before, the church stands in one uniform grey slab with a few lone planter trees and the
  green park beyond the plaza edge; after, a bright lawn wraps the apse and the east side, with a ring of lime/maple
  trees casting shadows, a grey path round the walls and the grey forecourt and south band unchanged. WebGL2 low shows the
  same layout with thinner trees.
- **Street view from Głogowska to the portal** (`after-gpu-street`, `after-low-street`; `before-gpu-street`): the brick
  paved forecourt runs unobstructed from the street to the three granite steps and doors, with the existing bench and
  lamp post; no tree or lawn between them. Before and after are identical, which is the point.
- **East and south churchyard** (`after-gpu-eastsouth`, `after-low-eastsouth`; `before-gpu-eastsouth`): before, the
  apse stands over a bare grey plain with one planter tree; after, lawn and tall trees on the east side with a paved
  strip along the apse wall and shadows on the grass. A trunk fills the left of the frame because the pinned camera is
  placed among the trees.
- **North side** (`after-gpu-north`): the lawn ribbon between the north wall's dark path and the plaza edge, lime trees
  along it, the existing park lawn beyond.
