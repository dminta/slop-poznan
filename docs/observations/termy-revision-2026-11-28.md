# Termy Maltańskie revision — 2026-11-28

Branch `oc-termy-revision` (worktree `slop-poznan/oc-termy-revision`, based on `poznan` `5d1c654`). Three user-visible
follow-ups from [the Termy record](termy-maltanskie-2026-11-28.md): the outdoor slide ends did not read as pools, the
entrance forecourt had no path or road connection, and block 612's generic layout put suburban villas on the Termy
surroundings. The model stays stylised; heights, footprint and the 21.6 m summit are unchanged.

## 1. Where each slide really lands

Sources agree that both slide groups end **outdoors**, so none of them was rerouted into the hall wall:

- **Official site, Aquapark → Zjeżdżalnie** (<https://termymaltanskie.com.pl/aquapark/>): the seasonal
  **“Basen ze zjeżdżalniami zewnętrznymi”** is the landing pool for “zjeżdżalnie kamikadze, rurowa, rodzinna
  turkusowa oraz wielotorowa”, with **max depth 1.15 m**; the 166 m **“Dzika Rzeka Zewnętrzna”** has a **1.40 m
  braking pool** (“Głębokość basenu wyhamowującego – 140 cm”). Neither is an indoor landing pool.
- **2024-09-17 GUGiK orthophoto** (WMS `Raster`, EPSG:4326, the dated 2024 imagery used by the original record): the
  east racing chutes (green, yellow, turquoise, blue) and the orange spiral tube all terminate over a rectangular
  turquoise pool at local `u = 39.6..61.5, w = 71..89.5`, with a pale coping; the west Wild River's last dark-blue
  turn terminates in a rounded blue basin at local `u ≈ -37.5..-28.2, w ≈ 50..61`. Both are water, not paving.
- **Wikimedia Commons** `Termy_Maltańskie_04.JPG` and the official slide photographs show the same open chutes and
  the outdoor pool beneath them.

So the east slides keep an outdoor pool; the fix is to make it read as water. The west Wild River also gets its
official braking pool, which the first model omitted.

### What changed in `js/landmarks-stadium.js`

- **Shared pool-water material:** the copper/patina slab is replaced by one pale turquoise, slightly translucent
  material (`createPoolWaterMaterial()` in `tsl-materials.js`, cached so both pools share one pipeline) over a pale
  floor. The city lake material is deliberately not reused: its sediment-green body reads black at pool scale and its
  Fresnel metalness (up to 0.9) hands the 4–18 m basins to SSR, so they turn into mirrors. The pool material keeps
  metalness 0 (the SSR mask ignores it), mixes `0x2f9fb8`/`0x1d7d99` through a drifting noise field, and has a small
  ripple normal for the sun glint.
- **Visible bottom:** each basin gets an opaque `M.plasterCream` floor at `max(0.43, yWater − 0.05)`, 5 cm under the
  water and 2 cm above the 0.41 m park lawn, so the translucent turquoise reads as shallow water over a pale bottom
  and never z-fights the lawn. The floor joins the existing `M.plasterCream` batch: no draw call.
- **East slide pool:** reaches `u = 39.6` so the terracotta tube's mouth (local `u ≈ 40.8`) is over water instead of
  paving; `0.48 m` water, `0.56 m` coping.
- **West braking pool:** added at `u = -37.5..-28.2, w = 50..61`, `0.48 m` water with a `0.54 m` coping, where the
  Wild River's last turn ends. The nearby park tree at `(-54.13, 68.01)` is untouched.
- **Coping:** a closed ring of outer walls, inner walls, a 1 m top ring, one water quad and one floor quad; the old four
  overlapping boxes (12 coplanar pairs) are gone.
- **East coil:** the spiral's z advance is 30 m instead of 23.5 m. The old advance pinched the far turn below its
  0.65 m tube radius and overlapped its own shell; the new one ends in the pool water.
- Both pool footprints emit site-aligned OBB colliders (135 → 136 site colliders) and are probed both ways with the
  real `buildingContact` (0.48 m radius, 1.9 m walker).

**Draw/pipeline delta vs `5d1c654`:** one new material/pipeline (`PoolWater`, a vertex+fragment program pair), one new
static `Landmarks` batch mesh and one draw call for the water surface (`63 → 64` batch meshes); the floor reuses
`M.plasterCream` and the path reuses `M.stoneGrey`, so neither adds a draw or a pipeline. The model loses 7 triangles
(`2,684 → 2,677`). In the browser (`?stats=1`, the same drone view), the measurements on the pre-fix copy and the
fixed worktree differ by `246 → 248` programs, exactly the one material pair; whole-frame draws move `832 → 827` and
triangles `7.21 → 7.18 M` with culling jitter, not with the material.

## 2. Forecourt path

The forecourt (`u = 115.2..123.5, w = -50..-26`, top `0.46 m`) was a detached slab. A 4 m wide paved approach now
leaves its east edge at `w = -42..-38` and ends **exactly on the park-walk edge**. Block 612 is a park block, so
`city-grid.js` inscribes its lawn bed 5 m inside the block outline; that bed outline is the inner edge of the paved
walk, and it runs diagonally across the path at local `(131.762, −42) → (134.138, −40.347) → (145.897, −38)`. The path
top is cut along those three points at `0.42 m` (1 cm above the 0.41 m lawn), so there is **no grass strip** between the
path and the pavement and **no overlap** on it; the park kerb keeps its 0.16 m step down to the 0.26 m walk. The east
end face is omitted because the bed coping's outer face closes the joint flush; the west face is omitted against the
forecourt's east face. Built as explicit triangles/quads like the Teatr Polski site paths. No new collider: it is
ground, not a solid.

The earlier version stopped at `u = 130` with a 0.8 m ramp to 0.26 m. That ramp sank under the 0.41 m lawn before it
reached the pavement, so the visible path ended on grass short of the walk (1.8 m at its north edge, 15.9 m at
its south edge, following the diagonal bed edge). The new join is proven by a
separate test that re-derives the bed outline from block 612's polygon and samples the path top 3 cm inside it (hits
`M.stoneGrey` at `0.41..0.47 m`) and 3 cm outside it (no Termy geometry) at five points along the diagonal.

## 3. Generic villas off the Termy grounds

`buildings.js` already had a `'commit'` reserve for the OSM ring and the tight slide/entrance pockets. Two surveyed
ground rectangles are added to that list:

- `[66, 127, -52, 66]` — the entrance parking and service apron east of the foyer, visible as paving/parking on the
  orthophoto;
- `[-30, 96, 66, 152]` — the lake-facing outdoor terraces, west slide mouth, pools and beach.

They clear exactly **four** 12–14 m suburban villas (three on the entrance/parking side, one on the beach) and
**five** generic colliders (one villa carries two colliders). Every other block is byte-identical:

- block 612: `222 → 218` generic footprints, digest `ae6607cda31395be → 73f372c9d1cb84d8`;
- the other 21,497 `allBlocks` records unchanged, digest `7144a7d03ab89426…`;
- stub-rail city-wide colliders `51,642 → 51,637`; real-rail harness `51,625 → 51,620`, whole-city digest
  `c9d1745b… → 6f29c2a4…` (the `buildings-density` test);
- 0 reshaped lots, 0 added colliders.

## 4. Doubled faces and joints

The same extractor + projected-area check used for Kościół Wszystkich Świętych found **77** same-facing/back-to-back
coplanar pairs in the old Termy model. After the fixes it finds **0**. The causes were hidden contacts, fixed without
changing the silhouette:

- stair outer riser versus the forecourt's west face (the last riser face is now omitted);
- six east and four west launch-deck post tops under the deck undersides (caps omitted there only);
- the Aquapark north wall against the East Foyer south parapet (parapet starts at `u = 34.35`);
- gable corner clerestory piers (they now stand 4 cm proud of the gable glazing);
- panoramic E/W glass end bays (inset to the corner mullions' inner faces);
- entrance bridge column tops under the deck;
- portal-gate pier tops under the lintel;
- the old four-box splash rim, replaced by the single coping ring above;
- the self-intersecting east terracotta coil (z advance 23.5 → 30.0 m).

## 5. The transient `OutputType` WGSL error

The transient was **not** the new water material. A probe wrapping `NodeMaterial.setup`/`MRTNode.setup` caught it on
pristine `HEAD` as well: changing the time of day while `precompileShaders()` is running calls
`LightingSystem.bakeEnvironmentMap()`, which bakes the sky through `PMREMGenerator.fromScene()` while the renderer
still has the scene pass's MRT bound. The bake renders `SkyMesh` through a `CubeCamera` into a `CubeRenderTarget`, whose
textures carry no `normal`/`metalRough` attachments. `MRTNode.setup()` then finds no matching output textures, emits
`struct OutputType {}` with zero members, and the sky's fragment shader fails. Three logs only the WebGPU validation
error, so the cause is not obvious from the console.

- Reproduction on `5d1c654` (fresh profile, WebGPU high, click the midday button while the loading status reads
  “Kompilacja shaderów i potoków renderowania… 6%”): **28 ERROR/WARNING lines**, `renderPipeline_NodeMaterial_19`, and
  the probe's `EMPTY MRT rt=CubeRenderTarget textures=:1016 outputs=output,normal,metalRough`.
- Fix in `js/lighting.js`: `bakeEnvironmentMap()` saves `renderer.getMRT()`, calls `setMRT(null)` for the bake and
  restores it in a `finally`. The cube render then writes colour only, exactly as it did before the scene pass existed.
- After the fix the same fresh-profile mid-precompile click logged **0 errors and 0 warnings** on WebGPU (two fresh
  profiles) and WebGL2 low (one fresh profile); two further fresh-profile loads on each backend without the click were
  also clean. `tests/lighting.test.cjs` now calls the extracted method with a fake renderer and asserts the
  `clear → bake → restore` order.

## 6. Tests and cost

- `node --test tests/` passes (729 tests, 0 failed; run on 2026-11-28).
- New separate `test(...)` blocks:
  - `tests/landmark-heights.test.cjs`: zero doubled coplanar faces for the whole Termy model; the forecourt path
    against the re-derived block 612 park-walk edge; generic villas cleared, block 612 digest pinned, every other
    block digest pinned;
  - `tests/lighting.test.cjs`: `bakeEnvironmentMap()` clears the scene-pass MRT and restores it.
- Termy model: **2,684 → 2,677 triangles** (−7), 11 → 12 material meshes (one pool-water batch), site colliders
  **135 → 136**. Pinned `Landmarks` batch: **63 → 64** static meshes, **177,073 → 179,750** triangles.
- Stub-rail harness counts are pinned in `tests/landmark-heights.test.cjs` and the real-rail digest in
  `tests/buildings-density.test.cjs`; `tests/park-paving.test.cjs`, `tests/tree-clearance.test.mjs` and the
  `stadium.test.cjs` stubs pass unchanged (the latter two got a `createPoolWaterMaterial` stub).

## 7. Browser checks

Served the worktree at `http://127.0.0.1:8702/` and the pristine `HEAD` (`git archive`) at
`http://127.0.0.1:8703/`, headless Chrome 158 (`--headless=new --enable-unsafe-webgpu --use-angle=metal`, `1280×720`,
own fresh `--user-data-dir` under `.agent-task/`, cache disabled, HUD hidden, midday, camera pinned by importing
`/js/cameras.js` and overriding `CameraSystem.update`). Eleven screenshots are in `.agent-task/shots/` (not committed);
`01`, `02`, `04`, `05`, `06` were retaken after the fix and `11` adds the WebGL2 joint view, while `07`–`10` remain the
`5d1c654` before frames.

Views in words:

- **Slide ends close up** (`01` after / `07` before, WebGPU high, from the south-west of the pool): the three racing
  chutes and the orange tube end over a light turquoise, rippled surface with a pale bottom visible through it, inside
  the white coping; before (shot `07`, `5d1c654`), the same basin is a flat pale-turquoise/patina slab and the orange
tube stops on the paving west of it. The pool now reads as water and is clearly distinct from the lake; the interim
city-lake-material revision was the dark green-black version this round replaces.
- **Forecourt path joint** (`02` after / `08` before, WebGPU high, 16 m above the north-east; `11` repeats it on
  WebGL2 low): the 4 m approach meets the beige park walk along the diagonal bed edge with no grass strip and no
  overlap; a crisp 0.16 m kerb step drops to the walk, no z-fighting. Before, the forecourt is an isolated slab with a
  visible grass gap. A villa at the left of the before frame is gone.
- **Block 612 around the stairs** (`03` after / `09` before, WebGPU high, 18 m above the north-east): unchanged 16-riser
  stairs, portal gate and forecourt; the before frame has a white three-storey villa immediately left of the stairs,
  the after frame has lawn and trees there and the path link to the right.
- **Drone overview** (`04` after / `10` before, WebGPU high, from the south-west over the lake; `06` WebGL2 low): both
  outdoor pools read as pale turquoise pools with visible copings and bottoms (east rectangular, west rounded by the
  Wild River mouth), and the path joins the walk; the four villas on the entrance parking/beach are present before and
  absent after.
- **WebGL2 low** (`?backend=webgl&quality=low`): `05` repeats the slide close-up, `11` the path joint and `06` the drone
  overview; the water, copings, path and cleared villa sites are identical in massing and material response.

Console: all six shot loads and all fresh-profile checks logged **0 app errors and 0 warnings**. The
`OutputType` error is reproducible on `5d1c654` and gone after the `lighting.js` MRT guard (§5); the new pool material
is not involved.
