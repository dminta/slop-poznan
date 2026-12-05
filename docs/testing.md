# Testing and local development

No package.json or npm install is needed. The tests use only Node built-ins (`node:test`, `node:assert/strict`, `node:vm`);
the browser loads three.js from the CDN. Node 22.12+ is needed for automatic module-syntax detection and synchronous
`require()` of ES modules without a package.json.

## Commands (verified)

- During iteration, run the affected test files, for example `node --test tests/cameras.test.cjs`. Use the source and
  fixture descriptions below to select related tests; the full suite remains necessary for broad validation.
- Full suite: `node --test --test-concurrency=2 "tests/**/*.test.{cjs,mjs}"`. The limit runs at most two test files at
  once, reducing contention. The suite includes `tests/geodata.test.mjs`, which runs the
  full `tools/build-poznan.mjs` in a temp copy with `--max-old-space-size=8192`. It also includes the traffic-flow
  regression covering five simulated minutes and the signal-head and pedestrian-route audits. The quoted glob works on
  Node 22, whose test runner does not accept a directory argument.
- Faster full suite on machines with spare CPU and memory: `node --test --test-concurrency=6 "tests/**/*.test.{cjs,mjs}"`.
  On a Mac with 18 available CPUs, 48 GB RAM and Node 26.14.0, all 789 tests passed in 73 s at concurrency 6 and 176 s
  at concurrency 2 in single runs while other benchmarks were active. The limit counts test files. Individual files can
  also spawn child processes, so keep the two-file limit when CPU or memory is tight.
- To skip the geodata rebuild when it is unrelated, `node --test --test-concurrency=2 "tests/**/*.test.cjs"` runs the CommonJS
  tests. This also skips all other `.mjs` tests, including traffic and pedestrian audits, so it is not a full-suite substitute.
- `tests/tree-sweep.test.cjs` runs `createLevelSweep` (`js/trees.js`) against a verbatim copy of the old full level loop (`tests/helpers/tree-sweep.cjs`) over recorded-style camera paths and both tree profiles, asserting identical `lod[]` and change lists (ids, order, transitions) after every update; `node tools/bench-tree-sweep.mjs [trees.json]` times both.
- One file: `node --test tests/cameras.test.cjs`. Running `node tests/cameras.test.cjs` directly also works.
- By test name: `node --test --test-name-pattern="police" tests/traffic.test.cjs`
  The Stare Miasto and Jeżyce crosswalk regressions share a reduced benchmark world in `tests/traffic.test.cjs`.
- Tram surface clipping and height agreement share a current-world audit in `tests/tram-bed-surfaces.test.cjs`.
  Use `--test-name-pattern="all tram corridors agree"` on that file to run the height check alone.
- The park clearance cases share a city-grid build in `tests/park-island-clearance.test.cjs`. To focus on one area,
  use `node --test --test-name-pattern="Witosa" tests/park-island-clearance.test.cjs`.
- Serve the app: `python3 -m http.server 8000` from the repo root, then open `http://localhost:8000/`. Any static server works. There is no build step, and `.js` is served as `text/javascript`. Three.js loads from jsDelivr (`three@dev`) through the import map in `index.html`, so the page needs network access. `localhost` counts as a secure context, which WebGPU requires.
- `.gitignore` contains only `.DS_Store`. Nothing is generated except `js/geodata.js`, which is committed.

## Piotrowo landmark regression

`node --test tests/landmarks-piotrowo.test.cjs` builds the real landmark module with the shared Three.js stub.
It checks corrected heights and courtyard holes, shared materials, player/vehicle colliders over sampled solid
footprints, geometry vertices clear of carriageways/tram envelopes/water, and closed roofs with mapped holes.
Round 2 also checks all 42 additional campus buildings and three university boundary rings. A before-control
turns off only campus suppression in the real `buildings.js`; it must detect the removed houses, preserve all
non-campus generic footprints (including nearby neighbours), and keep outside-600 m geometry and tones identical.
`roofs.test.cjs` checks that rewinding a discarded campus building leaves no roof instances or consumed capacity.
The furnished audit in `tools/audit-tree-clearance.mjs` and park-paving fixture include the campus builder.

The 2026-11-13 detail regressions also pin barrel-vault ridge/eave heights, ground-level solid hall collision and
clear air beside the curved roof, all five source sport/surface tags, each standard marking layout (including both
sports on the carpet) fitting inside its actual rotated outline, and the mapped 20.35 m forecourt walkway radius,
13.5 m lawn opening and estimated 28.3 m paving radius. All non-colliding ground meshes have casting disabled;
production batches these separately from building shadow casters. No source-slice markers changed.

Round 1 pins: preloads 50 → 51; named landmarks 36 → 39; model-only map-label exemption. Round 2 adds no module
preload, named landmark, teleport or UI destination. The reduced tree fixtures omit replacement landmark walls:
removing campus housing restores 177 accepted OSM park trees (25,454 → 25,631), changing species/site/street-collider
pins and tree-field mesh counts (25,477/30,366 → 25,480/30,368). Grid prop colliders stay unchanged. Each moved pin
has its reason next to its assertion. The partial-park source-slice endpoint now precedes the separate campus-ground
pass, retaining that test's original scope. Browser checks, paired timings and outside collider/tree/prop hashes
are recorded in `.agent-task/REPORT.md`; headless tests do not verify appearance.

## No rendering tests

No test runs a browser, WebGPU, TSL shader compilation or a screenshot comparison. Tests that touch shader or scene code (`facade-projection`, `vehicle-lights`) re-implement or stub the TSL nodes and check only the math. Any change to geometry, materials, TSL nodes, lighting, post-processing or culling has to be checked by hand: serve the app and look in a WebGPU browser. `WebGPURenderer` falls back to WebGL2 when WebGPU is unavailable, and `js/main.js` branches on `renderer.backend.isWebGPUBackend` (for example for instanced attributes). If you touch that kind of code, check the fallback too. Watch the browser console, because shader and node errors show up only there.

Do not commit browser-check screenshots. Keep them in the untracked `.agent-task/` scratch for review and approval; the
observation record in `docs/observations/` describes in words what each view (backend, quality, camera, time of day)
showed. Since 2026-11-27 the landmark records keep only these descriptions; their screenshots were removed from history.

The [worker boundary study](observations/perf-workers-2026-11-12.md) stopped at Stage 1: no production worker,
fallback switch or new module exists, so no test markers or module-preload counts change. Its scratch harnesses
rebuild the browser boot profiler, measure builder call trees and payload sizes, and compare a canonical tram layout;
that is not a replacement for the 60 whole-build categories, query-reader equivalence, fallback/error protocol tests
or backend/screenshot checks that a production worker change must pass. For future profiling, capture ready time at
the `[init]` event, filter long tasks to that boot interval, and measure worker CPU and heap separately. In Chrome
157, page CPU throttling does **not** throttle a dedicated worker (measured: config 385–405 ms at both 1× and 6×),
and `Emulation.setCPUThrottlingRate` on the worker target is rejected. Scale or measure worker work separately;
page-throttled page time against an unthrottled worker overstates any gain. The scratch harness lives under
`.agent-task/perf/` and is not committed.

## Measuring performance on a real device

Add `?stats=1` to the page URL (`https://slop-poznan.dominikminta.com/?stats=1`, or
`http://localhost:8000/?stats=1`). The panel appears under the brand line; on a 390 × 844 phone it stays clear of the
touch stick and action buttons. It refreshes twice a second and shows:

- frame rate and frame time p50/p95/max over the last 5 s;
- CPU time inside `renderPipeline.render()`, the tram + traffic/pedestrian update, and the whole frame (all in ms,
  averaged over the panel's half-second display window);
- draw calls and triangles for every pass (scene, shadow cascades and post-processing) from `renderer.info`;
- shader program and render-target counts, GPU memory, JS heap, quality tier with its reason (when
  `body[data-quality-reason]` is set), backend, GPU adapter, devicePixelRatio, drawing-buffer size and window size;
- boot time from navigation start to the first frame, with the `[init]` phase list in the copied report.

**Kopiuj raport** copies a plain-text report that also includes the URL and its parameters, user agent, platform,
`hardwareConcurrency`, `deviceMemory`, the current travel mode, camera preset, time preset and both positions. If the
clipboard is unavailable (for example an insecure origin or a denied permission), the same text appears in a selected
textarea inside the panel. Paste the report into the issue or observation record, together with the viewport, quality
tier and backend you used.

The switch is opt-in so a normal visit pays nothing: without `?stats=1` the module is loaded (static import) but builds
no DOM, does not reset `renderer.info`, and the loop hooks are null checks. With it on, expect the panel itself to cost
a few tenths of a millisecond per frame: one `renderer.info.reset()`, three `performance.now()` pairs and two `textContent`
batches a second, with no per-frame allocation. Verify a change with a screenshot on the target device and by comparing
draw calls/triangles and CPU render with the audit numbers in
[observations/perf-older-devices-2026-11-11.md](observations/perf-older-devices-2026-11-11.md) at the same view.

## Three ways tests reach production code

Know which one covers the code you are editing. Two of them are coupled to the exact source text.

1. **`loadModule(source, { imports, globals, filename })`** from `tests/helpers/module.cjs`. It reads a whole `js/*.js` file, rewrites its static `import`/`export` declarations, and runs it in a `vm` context. Used by cameras, controllers, city-map, road-network, pedestrian-routes, touch-controls and vehicle-lights tests, and by the benchmark. `buildings-density` loads `js/buildings.js` with one catch-all Proxy stub for three.js, TSL, the materials, roofs and balconies (every property, call and `new` returns the stub) and the real `city-config.js` and `geodata.js`, so the lot layout runs for real; it also needs a `document` global.
2. **Slicing source text.** The test cuts out a function or block with a regex or `indexOf` and runs it in `vm.runInNewContext` with hand-built context variables:
   - `traffic*.test.cjs` match `^  function NAME(` through `\n  }` (two-space indent) in `js/traffic.js`.
     `traffic-population` also captures the vehicle-pool declaration and cursor state to run the full update with
     real placement and local density selection, stubbing rendering/driving and seeding the available roads.
   - `traffic-network-reuse.test.cjs` slices `createTrafficSystem` from its function declaration to
     `  // Sides of an intersection`, stubbing the initial mesh/material setup to check supplied-network identity
     and the default builder call. Keep this marker after the network destructuring.
   - `tree-distribution.test.cjs` captures the street landing checker at `const TREE_SP = 15;` and moved
     positions at `treePlacement.moved++;` to run the clearance audit against its existing furnished fixture.
     It shares that fixture with the trunk collider checks. To run those alone, use
     `node --test --test-name-pattern="street trees carry player colliders" tests/tree-distribution.test.cjs`.
   - `signal-display.test.cjs` captures the head group before `      const half = a.w / 2;` in street-details.js, then
     compares the rendered groups with real incoming road lanes. It also checks the shared texture and crossing audio.
   - `dworzec-crossings.test.cjs` exposes the internal `links` function by replacing the literal
     `return { along, across, next, crosswalks, segments, segmentsNear, ways: wayTracks, waysNear };` in pedestrian-routes.js to check real bidirectional connectivity.
     It also records `setFacing` at `dummy.rotation.set(0, Math.atan2(fx, fz), 0);` in street-details.js to check
     that the refuge head faces walkers at the actual southern landing.
   - `signal-placement.test.cjs` records actual vehicle-head placement at `          s1Matrices.push(m);` and the
     same `setFacing` marker to compare the restored Krucza head with its live incoming lane. It instruments
     `signalArmPoles.set(a, { site, poles: armPoles, hasHead: false });` and the consecutive
     `record.hasHead = true;` / `vehicleHeadSites.push({ site, a, p, group0 });` lines for runtime heads, plus
     the instanced-mesh and attribute creation. It slices `configureSignals` from traffic.js with the same
     two-space function marker as the traffic tests.
   - `median-refuge.test.cjs` records `createExtrudedPolygonMesh` at `const shape = createWorldXZShape(pts, holes);`
     in city-grid.js, checking emitted hedge polygons against the measured walking/waiting corridor.
   - `hetmanska-clearance.test.cjs` records the same extrusion marker for actual curbs/slabs. Its original-world
     replay omits city-config.js from `// The surveyed Hetmańska/Dmowskiego island` to
     `// Spatial index of the blocks`; keep those markers aligned with the surveyed correction.
   - `teleports.test.cjs` runs the part of `js/main.js` from `  function teleportTo(` to `  const openMapBtn`.
   - `opaque-shadows` slices `prepareOpaqueShadows` in `tsl-materials.js` through the final `export {` marker,
     checking the build-time scene/shadow branch and the exclusions for alpha, masks and transmission.
   - `facade-projection` slices `js/tsl-materials.js` between markers: `const facadeNormalVertex =`, `function facadeCell(`, `let bayWidth`, `const evaluateApartmentInterior`, `const rayWorld =` and `// Slab intersection`.
   - `boot-indexes` slices the boot indexes from their source: the buildings block outline grid, nearest-distance hierarchy and
     `outlineRay`/`outlineDist` (`const FRONT_REACH = 10;` to the lot-rect comment), the bridge corridors and SAT
     (`const bridgeCorridors = [];` to `const SIDES = `), `segmentGrid` (`function segmentGrid(cell = 24, walk = false) {`
     to the lane-distance comment), the tram pole block (`const poleCells = new Map();` to the `// March out from the track`
     comment) and the street-details curb grid (`const curbEdgeIndexes = new Map();` through `blockCurbDist` and
     `nearestCurbFrame`, before `const parkCollider`). Keep those markers aligned when the indexed functions move.
   - `boot-indexes-3` slices the part-3 fast paths: `ringDist` plus the 16 m edge grid (`js/city-grid.js`), the rail
     clearance bbox reject (`function railCells()` through `railClearance`), the walked `segmentGrid`, the rail
     keep-out `fillRect`, `crossingRuns` (inside `clearOpposingTracks`), the packed `createFootprintIndex` factory and
     its curb/obstacle setup, and the whole land-raster IIFE; it also runs
     `pavedPlazas()` with and without the road-segment buckets. Keep those markers aligned when the functions move.

   - `boot-indexes-4` slices `cornerClear` from `  function cornerClear(a, b, block) {` to
     `  // Clearance for a fallback connector:` in pedestrian-routes.js. It compares the 4 m early exit with the plain
     full scan on real outlines, exact band boundaries and degenerate edges, and counts distance calls to pin the
     early exit. The existing `boot-indexes` tests also cover deep/clipped curb rings and interior/exterior outline
     hierarchy queries against the plain scans.

   - `boot-indexes-5` slices `nearSegment` inside `segmentsNear` through its closing `    };`, the partial-park loop
     from `  const PARK_TREE_EDGE = 10;` to `  // One merged lawn mesh`, and the signal audit's grid helpers from
     `    const key =` to `    const curves =`. It compares segment acceptance against the plain projection on real
     road segments and boundaries, verifies one lazy lot build per partial-park block, and compares numeric signal
     buckets with the original string keys, including candidate order and negative cell boundaries.

   - `teatr-polska-surroundings` builds the real grid with the extrusion marker above and two recording replacements:
     `group.add(createFlatPolygonMesh(ring, 0.232, roadMat));` for each car-park surface and
     `const mesh = createFlatPolygonMesh(path.ring, 0.238 + i * 0.0004, pavingMat);` for each site path. It checks the
     full drawn lawns (not slivers), the three surveyed car parks, no parked cars, bench/lamp/planter colliders and the
     clear portico corridor. Keep those call texts exact, and keep the site pass after `// One merged lawn mesh` so the
     `boot-indexes-5` slice stays unchanged.

   If you rename, re-indent, reorder or reformat around these markers, the tests break. So do new free variables in a sliced block that the test context does not provide. When that happens, update the test's markers and context in the same change. Keep the tested behaviour as it is.
3. **Real ESM import.** `teleports`, `signals`, `city-text` and `road-network` tests run `await import('../js/city-config.js')` (signals and road-network also import `geodata.js`; road-network feeds both into a `loadModule`d `road-network.js`), and `geodata.test.mjs` imports a freshly built `geodata.js`. **`js/city-config.js` and `js/geodata.js` must import nothing beyond each other or other Node-loadable relative files.** A bare specifier such as `'three/webgpu'` cannot be resolved in Node, so adding one breaks these tests.

## loadModule: supported module syntax (hard constraint for js/ authors)

Each module that a `loadModule` test or the benchmark loads (cameras, controllers, city-map, touch-controls, vehicle-lights, pedestrians) must use only these forms. Use them across `js/` anyway, so a module can get tests later:

- `import * as NS from 'spec';` and `import { a, b as c } from 'spec';`. Multi-line braces are fine. The statement must start at column 0 and end with `;`.
- `export { a, b as c };` at column 0 with a `;`. Multi-line is fine. This is the house style: one export list at the end of the file.
- `export const|let|var|function|class name`. Only the first name is exported: `export const a = 1, b = 2;` silently drops `b`.

Verified to throw `Unsupported module syntax` or a SyntaxError:

- default imports
- side-effect `import 'x';`
- an import with no semicolon
- an indented import or export
- `export default`
- `export async function`
- `export function*`
- `export const { a } = ...`
- `export { a } from` and `export * from`
- `export { a }` with no `;`
- `import.meta`
- top-level `await`

Any line inside a template literal that starts with the word `import` or `export` also throws. Dynamic `import()` loads, but calling it rejects inside the vm.

Behaviour to know when writing a test:

- Every imported specifier needs a key in `imports`, even if the code under test never uses it (`Missing import stub: X`). Pass `{}` for unused ones. Keys match the exact specifier string, such as `'three/webgpu'`, `'three/tsl'` or `'./city-config.js'`.
- An imported name missing from a stub becomes `undefined` without an error, so stub every name the exercised path calls.
- `globals` becomes the vm global object. Nothing from Node leaks in: `window`, `document`, `performance`, `setTimeout` and so on are `undefined` unless you pass them. `console.log` exists but prints nothing, so pass `globals: { console }` when debugging.
- Objects and arrays created inside the module come from another realm. `assert.deepEqual(moduleArray, [1, 2])` fails even when the values match. Copy them first (`{ ...result }`, `[v.x, v.y]`, `.slice()`) or compare fields, as the existing tests do.
- The code runs in strict mode inside a function wrapper and returns only the exported bindings. To test methods without building scenes, tests often call `Object.create(Class.prototype)` and set only the fields they need (see `tests/controllers.test.cjs`).
- Exported `let` bindings are snapshots in this harness, unlike live ES-module imports. If a builder reassigns an
  exported array (for example city-grid's plaza and park sites), importing the original returned value into the next
  builder still gives the old value. Pass populated values explicitly when measuring a sequence of builders.

## Writing a new test

- Name it `tests/<area>.test.cjs` so the full-suite glob picks it up. Use `require('node:test')` and `require('node:assert/strict')`. Read the source with `readFileSync(join(__dirname, '../js/x.js'), 'utf8')` and pass it to `loadModule`. Model it on `tests/vehicle-lights.test.cjs` (a tiny `SpotLight`/`Vector3` stub for `'three/webgpu'`) or `tests/cameras.test.cjs` (`window`/`document` globals with event-target fakes).
- Stub only the Three.js surface the path touches, as small classes. Do not try to load real three.js in tests, because the repo has no local copy.
- Use `.mjs` only when you need real ESM or child processes (`import.meta.url`, `spawnSync`, `await import`), as `geodata.test.mjs` and `overpass.test.mjs` do. `overpass.test.mjs` tests `tools/overpass.sh` with a fake `curl` on `PATH` in a temp dir. Tests write only to `os.tmpdir()`, never into the repo.

## Coupled checks in tests/boot.test.cjs

- **To add a new `js/*.js` module**, also add `<link rel="modulepreload" href="./js/NAME.js" />` to `index.html`. Keep that exact attribute order and the self-closing ` />`, and place it after the import map and before the stylesheet. Then bump the expected preload count in `boot.test.cjs`, which is currently 53, one per file in `js/`.
- Relative imports must be `./name.js` paths that resolve to a preloaded URL.
- `index.html` must contain exactly two `<script>` tags (the import map and `./js/main.js`).
- `three` and `three/webgpu` must map to the same URL.
- Each `data-teleport="key"` button in `index.html` must have exactly one matching key in `TELEPORT_LOCATIONS` (`js/city-config.js`), and the reverse. The destination must be on a road and not inside a block.

## Pedestrian benchmark

`node tools/benchmark-pedestrians.mjs /abs/path/to/three/build/three.core.js` (or set `THREE_CORE_PATH`). You need a local three.js build, because the repo has none (any npm `three` package's `build/three.core.js` works). Verified run: about 7 s. It prints JSON with the ms per frame for 340 rigs, before and after, plus the reduction percentage. It first asserts that deferring the pose solve for hidden rigs gives bit-identical gait and poses, so it doubles as a correctness check after `PersonRig` changes. It loads `js/pedestrians.js` through `loadModule` with stubs only for `'three/webgpu'`, `'three/tsl'` and `'three/addons/utils/BufferGeometryUtils.js'`. It also builds its baseline by replacing the literal `if (updatePose) this.solve();`. If you add an import to `pedestrians.js`, add a stub here. If you change that line, update the replacement.

## Shelter–raised-ground audit

`node tools/audit-shelter-roadway.mjs [--before|--compare] [--json] [--top N] [--near x,z,r]` builds the furnished headless
network (street details' own road graph, as `tests/tram-infra.test.cjs` does) and measures every tram stop shelter's
real 4.6 × 1.6 m roof and advert footprint against the raised ground it stands on: each stop platform's rendered 3 m
box rectangles (`platformPieceRects`) and the raised sidewalk blocks (`blockAt`, underpass sidewalks included). The
footprint edge is sampled every 0.05 m and its interior on a 0.8 m grid; on a mixed platform that starts on a sidewalk
block and ends in the tram/bus reservation it also requires the shelter to stand on the block. It keeps the 3.6 m
car-lane envelopes and junction turning curves and the 1.75 m track keep-out, and counts catenary pole centres inside
the roof plus 0.15 m. `--before` loads `js/tram-infra.js` from commit `de70d64` and runs the same **current**
predicate, so the pre-fix count is reproducible; `--near` restricts the report to a centre and radius. It prints the
count, the worst overlaps, and the `raisedShelters`/`poleShelters` lists with their stop names/coordinates, and exits
non-zero while any overlap remains. Measured 2026-11-12: the old roadway predicate found **30 before** (8 in the
carriageway, 13 within the track keep-out, 10 on mixed platforms and 3 curb stops, several overlapping) and 0 after
`23c5a05`; the raised-ground predicate found **41** on the `de70d64` layout (7 raised-ground, 14 pole, the rest
lane/track/mixed) and **17** on the `23c5a05` layout (4 raised-ground, 13 pole). The rule then moved 38 shelters,
dropped 3 (all already dropped) and restored 7 the old roadway test had dropped, leaving **225** shelters and 0
overlaps; the browser build matched (38 moved, 3 dropped, 225 shelters). The Rondo Kaponiera north island shelter at
(−1455.6, 4.1) led the raised-ground cases with a **0.08 m** roof corner past the platform pieces; it moved to
(−1458.8, 4.3). `tests/shelter-roadway.test.cjs` runs the after audit, checks both Rondo Kaponiera north stops were
moved, and checks the pre-fix 0.08 m overhang and the pole shelter. `--compare` returns both reports as JSON from one
road network build and sets the exit status from the current layout. The audit uses the headless fixture, not the
browser's full collider set.

## Industrial structure collider audit

`node tools/audit-industry-colliders.mjs [--json]` builds the real headless world (`city-config.js`, `geodata.js`,
`city-grid.js`, `buildings.js`, `road-network.js`, `street-details.js`, `controllers.js`), captures the instanced
meshes (`IndustryCoolingTowers`, `IndustryChimneys`) and their `LatheGeometry`/`CylinderGeometry` profiles, checks
each structure's `0–2 m` rendered silhouette against its player collider(s) for walk-through penetration and
invisible-wall gaps, checks clearance against other buildings, road lanes, rails, and props, and drives
`ThirdPersonControllerManager.prototype.updatePerson` and `updateCar` straight at each structure from 8 directions.
It exits non-zero if any structure has `maxGap > 0.1 m`, `maxPenetration > 0.1 m`, overlaps, or pass-throughs.
`tests/industry-colliders.test.cjs` pins circular collision handling in `controllers.js` and runs the full audit
([record](observations/industry-colliders-2026-11-15.md)).

## Pole–outskirts clearance audit

`node tools/audit-pole-outskirts.mjs [--margin 0.3] [--band 300] [--near 60] [--top N] [--json] [--fail-on-clash]` builds
`runAudit({ worldOnly: true })` from `audit-tree-clearance.mjs`, the real tram/rail layouts and the production outskirts
building list (the private generators exported through a source suffix; `city-grid.railRectClear` is the live
predicate). It measures every tram catenary pole and railway mast, plus the street-details signal poles and lamp/column
masts outside the detail box or within `--band` m inside its edge, against the turned building boxes at pole-surface
clearance `--margin` (default 0.3 m, the balcony audit's threshold). `--near` is the reported nearest-building search
radius; a class with none inside it reports `null`. It prints the worst rows and a JSON summary. `--fail-on-clash`
exits 1 while a clash remains; the default run does not. Measured 10,586 poles against 46,753 boxes on 2026-11-19 after
the box-edge trim and the `--band` filter fix (6,596 poles at `--band 0`): **0 clashes** in every class (nearest tram
pole 1.058 m, nearest LED mast 1.177 m at (3748.8, 2842.42)). Before the trim the same run
found 17 street LED masts inside the M1/IKEA/Selgros satellite rectangles, which `street-details.js` now rejects with a
0.45 m `SATELLITE_KEEP` ([record](observations/tram-buffer-stops-2026-11-19.md#follow-up-2026-11-19-the-box-edge-rows-stop-at-the-satellite-malls)).
The audit is a static box check; it does not render the scene and does not test tree sites. `tests/outskirts-satellites.test.cjs`
pins the limited `satelliteClearance` query against the exact one, and `tests/tree-distribution.test.cjs` pins 0 LED masts
and 0 procedural street trees inside the footprints (plus the 12 dropped trees).

## Bridge parapet audit

`node tools/audit-bridge-parapets.mjs [--before <rev>] [--boot] [--json] [--top N] [--name <substring>]` builds
`js/bridges.js` with the shared three.js stub, records every instanced member and balustrade panel
(`tests/helpers/bridge-parapets.cjs`), keeps those standing on the street (parapet parts within 0.25–2.5 m, lamp posts
over 5 m tall and under 0.3 m across, taller hangers as `structure`) and every parapet collider, and samples each along
its long axis every 0.25 m against the 3.6 m lane envelopes of the painted network (straight lanes, lane shifts and
8-chord junction turning curves). The default network is `buildRoadNetwork([], [])` (~3 s); `--boot` builds the boot
network over the city grid and street furniture (~9 s) and measured the same rows on 2026-11-15. `--before` loads
`js/bridges.js` from a revision (`84a1443` is the pre-fix structure). It exits non-zero while anything overlaps.
`tests/bridge-parapets.test.cjs` pins 0 on Krzywoustego and the 4-member Dworcowa / Most Dworcowy residual
([record](observations/bridge-parapets-2026-11-15.md)).

## Pedestrian overlap audit

`node tools/audit-ped-overlaps.mjs` runs the real pedestrians, traffic and trams headless with the camera parked at
Centrum, Stare Miasto, Jeżyce, Łazarz, Wilda, Rataje, Rondo Kaponiera and Poznań Główny. Defaults are 3 simulated minutes
per focus point at 15 fps and seed 4242; the record below also used seed 77 (`--minutes`, `--fps`, `--seeds`, `--only`,
`--json` override them). After
20 s it samples once per simulated second: an overlapping pair is two placed peds with centres under 0.5 m apart, a
cluster is a connected group of at least four such peds lasting over 5 s, and it also reports citywide overlapping pairs
per second and crosswalk entries per minute so throughput is visible. Each cluster lists its centroid, street name,
member states, route positions, spawn origins and age. It uses the benchmark's headless world and omissions. Results are
in [observations/ped-overlaps-2026-11-05.md](observations/ped-overlaps-2026-11-05.md); no test runs the whole audit.
`tests/pedestrian-route-sinks.test.cjs` covers the route-side regression on the bare network (11 empty ends / 11 tracks,
ceilings 15/15) and builds the furnished headless world once to pin the five named landings, their kerb links, `next()`
for six city goals, and the 2.22 m rail / building / block / lane clearance.

## Traffic benchmark

`node tools/bench-traffic.mjs` runs the street traffic, pedestrians and trams headless on the real network, with no
three.js (every three.js/TSL import is an inert stand-in; `traffic.js`, `trams.js`, `road-network.js`,
`pedestrian-routes.js`, `street-details.js` (the furniture that closes lanes) and `tram-infra.js` (the tram stops) run
for real through `loadModule`). It parks the camera in turn at Jeżyce (Rynek Jeżycki), Łazarz (Głogowska), Centrum
(Św. Marcin), Rondo Kaponiera, Stare Miasto, Rataje (Rondo Rataje) and Wilda, rebuilds the world for each, runs
`--minutes` (default 5) at `--fps` (15) with `Math.random` seeded (`--seed`, 4242: a run is reproducible), and samples
the vehicles within 300 m once a second after 20 s. About 12–17 s per district. Options: `--only jezyce,lazarz` (keys
`jezyce lazarz centrum kaponiera stare rataje wilda`), `--top N` junctions, `--dump` (the longest wait as text: every
vehicle, tram and walker at its junction), `--watch x,z` (that junction every 30 s), `--trace x,z` (that junction every
second: signal phases, box, every lane queue on its arms and nearby trams; `--trace-min s` suppresses lines until a car
there has waited that long), `--json file`, `--ped-rooms` (the room audit below), `--snapshot s` (write the normal
per-district row for only the first `s` seconds to the JSON, for a run longer than the window being bounded), `--overlaps`
(count car–tram body contacts like `audit-tram-overlaps.mjs` and add an `overlaps` array to the JSON), and the experiments
`--no-peds`, `--no-trams`, `--no-signals` (they patch `traffic.js` by exact text and throw if it changed).

`--ped-rooms` samples pedestrians once a second and reports `ped-s` with `stuck > 0`, grouped by the `roomCause` that
`walk()` recorded: `queue`, `entrance`, `approach`, `merge`, `curb`, `curbQueue`, `hold`, `holdQueue`, `tram` or
`none`. `stuck` already excludes legitimate curb waits, split holds, pauses, conversations and crosswalk waits, so the
count is the retained check of the non-tram `room` terms; it does not replace the full pedestrian-overlap audit. The
cause and longest hold are also written to the `--json` row as `pedRoomSamples`, `pedRoomStuck`, `pedRoomLongest` and
`pedRoomCauses`.

This is a benchmark variant, not the complete browser scene: it does not build city-grid's sidewalks or square/park
furniture, passes empty plaza/park site lists to street-details, and omits landmark and bridge colliders. It builds the
city-block colliders once per process and passes them to the pedestrian route builder, so fallback connectors cannot cut
through building walls; landmark walls only add a little at this scale. Its network and crosswalk counts therefore differ
from the grid-and-furniture measurement snapshot in
[`world.md`](world.md#measurement-snapshot-2026-10-29) and from the full browser world. Compare runs with the same
builder inputs, seed, population rules and sample window.

Empty-ending counts are not printed by the benchmark, but `node tools/audit-crosswalk-landings.mjs` reads the same
`buildWorld()` result, exposes `links` (and the three connector tiers) with the source replacement used by
`tests/pedestrian-route-sinks.test.cjs`, and asks `links(track, ±1)` for every crosswalk track end. It prints the
empty ends, tracks, reason counts, every fallback/kerb-step leg's lane, rail and building clearance, the generated
spurs and the split runs' lane distance. Its `--full` switch builds the rendered world's landmark, bridge and
building colliders and the real city-grid curbs through `tools/audit-tree-clearance.mjs` instead of the benchmark's
city blocks. The 2026-11-08 run leaves **24 ends / 24 tracks** on the benchmark (full scene **18 / 18** on 2,397
crosswalks), down from **47 / 41**; the measured before/after pairs since the first fallback pass are 269 → 246 → 212
→ 156 → 47 ends and 247 → 225 → 197 → 143 → 41 tracks. Crosswalk count and the harness's omissions must be reported
with any count. The direct fit (up to 8 m), the 32 m fallback (16 m corridor) and the 32 m kerb step are measured
together, as are the 2 m rail keep and building colliders. Every fallback and kerb-step connector leg is audited
against each road lane with the exact segment-to-segment distance and reported as `laneHits` / `curbStepLaneHits`
(0; the former line-line form admitted 17 fallback legs by up to 1.09 m).

Per district it prints the cars sampled, mean speed (and of the moving ones), the share stopped (< 0.5 m/s), the longest
stopped queue in a lane, the distribution of finished waits (p50/p90/max), cars held over 60 and 120 s, why the stopped
cars stand (`v.waitReason`) and the **root cause**: it follows the wait-for graph (the leader, the tram whose proxy or
held curve is in the way, the cross traffic in the box, the last car in a full exit lane, the oncoming lead; a tram
follows its `obstacle` or `leader` (including an exit-room reservation's leader)) to the vehicle the queue really waits for (`queue moving`: the queue ahead is moving,
v only waits its turn). Then the junctions by stopped car-seconds with their throughput (cars entering a junction curve)
and root causes, deadlocks (cycles in that graph whose members all stood over 30 s), junction boxes with a car stopped
inside (its body centre past the stop line) over 20 s, and trams stopped over 60 s off a stop (with the pedestrian holding one). Last, a Markdown table of
every district. `tramsHeld60` retains the total continuous stop across all reasons; its text records the reason at
the longest sample. A car refused by a held tram curve follows the conflict actually held this frame and skips a tram
that is itself waiting for that car, matching `heldByTram`'s exemption; without that, a third tram's body covering the
junction made the car and the waiting tram look like a cycle (Kaponiera `-1468, 118`). That skip is `heldByTram`'s
exemption only; `tramRefusedClose` (the short-link bus guard in `enter`/`mayEnter`) calls it with `exempt = false`, so a
bus cycle through that guard is still followed and would be a real cycle. Separately, `switchHeld60`,
`maxSwitchWait` and `switchSeconds` measure the actual switch reason
every frame while speed is below 0.5 m/s, excluding boarding dwells. A long red followed by a short switch wait is
therefore distinguishable from a tram blocking a switch for over a minute. `tests/traffic-flow.test.mjs` runs the
benchmark for 5 simulated minutes at Jeżyce and Centrum as a regression test. It uses seed 1: seed 4242's five-minute
Jeżyce run reaches the separate pedestrian-in-the-box gridlock at `(-2069, -470)` (pedestrian-overlap backlog), which is
not a car–tram flow regression. The first 180 s of a seed 4242 Jeżyce run are kept as a bound (`deadlocks <= 1`,
longest hold under 130 s) so the known cycle cannot hide a new one; the test evaluates them on the `--snapshot 180`
row of one five-minute run, whose first 180 s are the old 3-minute run bit for bit. That same run passes `--overlaps`
and requires at most 11 car–tram first contacts (the west expansion's seeded order); the current tree settles at 5,
all stopped shared-lane touches. The pre-proxy baseline was eight, all with `tramWait = car`, six in the
`-2167, -498` cluster.

## Tram braking, overrun and tram–tram overlap audits

`node tools/audit-tram-overruns.mjs [--seed 4242 | --seeds 61,67,... | --default-seeds] [--minutes 5] [--fps 20] [--warmup 20] [--only wilda] [--jobs N] [--events] [--json out.json]`
instruments a headless copy of `js/trams.js` (`instrumentTramsForOverruns`) without altering RNG draws or driving output,
and tracks every active tram continuously per incarnation (`createOverrunTracker` using monotonic `totalU` across `path.trim()`).
After `--warmup` (default 20 s), it separately reports:
1. red-signal stop-line crossings on `red` / `redAmber`, distinguishing `trueRedOverruns` (not in `_signalCommits`) from
   legitimate `committedSignalClearings` (green-entered upstream complex clearings);
2. `occupiedSwitchOverruns` (entering `entryU` of a `nodeSwitch`, off-node `crossSwitch` or single-track `block` already
   occupied or claimed by another tram, including a merging tram from another branch still straddling `N`, or crossing `nodeU`
   while occupied if not already triggered at `entryU`);
3. `closedGateCrossings` (all gates including `signal`, `nodeSwitch`, `crossSwitch`, `block`, `nodeRoom`, `crossRoom`,
   `keepClear`, `road`, `platform`, `stop`, `end`, `complex`, and `entry <= 0.2` / `gap < 0.2` behind-probes), split into
   `forward` crossings and `behind` transitions (gates first observed closed behind the front or transitioning open → closed
   behind it, excluding fresh spawns), plus a `closedGateNonCreep` sub-breakdown (`speedPre >= 0.3` m/s or `dPost < -0.1` m)
   to separate dynamic crossings from sub-0.3 m/s IDM asymptotic equilibrium creeps within 0.1 m of the `-0.5` m gate offset.
`tests/tram-overruns.test.mjs` pins non-interference (bit-identical RNG and trajectories), synthetic true-red and
occupied/claimed switch overruns, behind-tram closed-gate transitions, `path.trim()` continuity, spawn baselines, and
zero false positives on committed complex clearings.
[20-seed baseline record](observations/tram-overrun-audit-2026-11-19.md).

`node tools/audit-tram-braking.mjs [--seed 4242] [--minutes 5] [--fps 20] [--only wilda]` reports episodes below
−3 / −5 m/s² and at or below −8.5 m/s² by district, reason and position, per active tram-hour after the 20 s warmup.
Only post-update speeds above 0.5 m/s count as braking. `--trace [--trace-out file]` instruments a headless copy of
`trams.js` and streams each active tram's binding gate and gate changes to JSONL (default `/tmp/tram-braking-trace-SEED.jsonl`);
the summary includes gate-closure diagnostics and detected overruns. `--trace-summary` gathers the same diagnostics
without writing per-frame JSONL. The summary also reports active tram time and distance for mean speed. The trace can
be hundreds of MB. Its comparison
of observed gates can leave a cause unresolved. Overruns only count crossings of observed closed gates within a frame;
they miss gates first observed behind the front, unobserved red crossings and buffer ends. These are lower bounds, not
a safety proof. The benchmark world and its omissions are the same as for the traffic benchmark.

`node tools/audit-tram-pairs.mjs [--seed 4242] [--minutes 5] [--fps 15] [--only wilda] [--tolerance 0.05]` uses the
overlap audit's separating-axis test on sections of distinct active trams after warmup, and reports pooled pairs,
pair-frames and first contacts. Each event carries `maxPenetration`, the deepest overlap of any section pair over the
run (metres). `overlapPairs` keeps the touching-inclusive raw count; `overlapPairsTolerant` counts only pairs whose
deepest penetration exceeds `--tolerance` (default 0, which keeps the raw touching-inclusive definition). A structural
contact at a mapped parallel-track pinch is often a few centimetres deep and only sampled in some phases, so the
tolerant count is the one to pair across seeds; always report the raw count too. Pooled IDs can be reused, and
between-frame and rendered contacts are not covered.
[Round 2 investigation](observations/tram-braking-2026-11-18.md) records the baseline and rejected variants.
`tests/tram-pair-penetration.test.mjs` pins the shared function (`tools/rect-penetration.mjs`) at separation,
tangency, 3 cm and 10 cm.

## Car–tram body overlap audit

`node tools/audit-tram-overlaps.mjs [--tolerance 0.05]` runs the same independent seeded worlds and update order as the
traffic benchmark. It accepts `--minutes`, `--fps`, `--seed`, `--only` and `--tolerance` with the same defaults and
district keys. Each JSON line reports a district's overlapping pooled vehicle–tram pairs, the number of pair-frames and
the first observed contact for each pair, plus each event's `maxPenetration` and the
`overlapPairsTolerant` count (pairs whose deepest section overlap clears the tolerance). After the 20 s warmup, it
compares each car and bus's oriented body rectangle against each active tram section on every frame; touching counts as
an overlap and leaves the default counts unchanged. Pooled IDs may be reused after respawning, so a pair is counted
once even if those objects meet again. It uses the benchmark's headless scene and omissions described above; it neither
proves collision-free behavior between frames nor checks the rendered scene. Each seed takes a few minutes for all
seven districts; `tests/traffic-flow.test.mjs` gets the same contacts from `bench-traffic.mjs --overlaps` on the
five-minute Jeżyce seed 4242 run it already makes as a bound. Results
over eight seeds are in [observations/tram-overlaps-2026-11-04.md](observations/tram-overlaps-2026-11-04.md).

## Pedestrians on carriageways

`node tools/audit-ped-roadway.mjs [--static-only|--dynamic-only] [--envelope span --connectors off] [--seeds 61,67,71] [--only centrum] [--json out]`
samples every pedestrian route track (sidewalk lines, corner links, way lines; crosswalk tracks are the crossings and are
exempt) every 0.5 m and counts the samples inside a vehicle carriageway (static), and counts ped-seconds of placed
walkers off crosswalks inside one over the eight districts (dynamic). `--envelope span` is the strict roadway (the lane-centre span plus 1 m, what the route builder rejects; `half` adds `edge.half - inset`, which reaches over curb paving), the default envelope is the lane span only plus the junction connector
curves (noisy at corners: curb-hugging links graze the swept curves, 7.6 km before the 2026-11 regression too). It builds
`buildWorld({ furnished: true })` (`tools/bench-world.mjs`): the city grid's sidewalks and park/plaza footprints reach the
road network as in `main.js`; the default bench world omits them, so it never prunes (or restores) a road at a park and
cannot show a park-related regression (`BENCH_FURNISHED=1` makes every tool that calls `buildWorld` use the furnished world). `tests/ped-roadway.test.mjs` (about 70 s) asserts the strict static total.
Record: [ped-roadway-2026-11-16](observations/ped-roadway-2026-11-16.md).

## Vehicle–walker overlap locations

`node tools/audit-walker-clearance.mjs --classify-overlaps --seed 61 --json` adds a surface classification to each
overlap encounter. Each negative-clearance frame with vehicle speed above 0.5 m/s uses the walker's current track
and its owning zebra's curb lines. The centre is in the modeled roadway span between those lines or in the track's
curb extension beyond them, including the shorter extensions onto strip refuges. An encounter with overlap frames
in both places is `mixed`. `stationaryCurbQueueFrames` counts curb-extension frames with zero walker speed and
`roomCause === 'curbQueue'`. The top-level `overlapSurfaces` tally includes trams. Use event `cls` to separate them
from the road vehicles counted by the acceptance gate. The audit measures rigid vehicle boxes and point walkers.
Its default output and encounter counts are unchanged.

## Accepting traffic changes

Eight historical seeds (`1 2 3 5 7 11 99 4242`) were tuned against for several rounds, and `Math.random` is shared by
traffic, pedestrians and trams, so any change in a walker's behaviour re-rolls every vehicle trajectory. Reading a
single seed set therefore mislabels noise as regression or gain ([the curb-fix finding](observations/curb-fix-traffic-2026-11-15.md)).
`tools/accept-traffic.mjs` compares a baseline git ref with the working tree on fresh seeds instead:

```
node tools/accept-traffic.mjs --base HEAD            # uncommitted edits against the last commit
node tools/accept-traffic.mjs --base poznan --ped --demand --jobs 6
```

- **What runs:** per seed and tree, `bench-traffic.mjs` (7 districts, 5 min, 15 fps), `audit-tram-overlaps.mjs` and
  `audit-walker-clearance.mjs` (the same 7 districts plus Poznań Główny: moving cars and buses within 0.5 m of, or over, a walker
  on a crosswalk, by length class; `--log x,z` traces one place frame by frame; trams are reported but not gated);
  `--ped` adds `audit-ped-overlaps.mjs` (3 min, 8 focus points), `--demand` adds `audit-demand-crossings.mjs`. The demand audit
  runs with `--benchmark` to preserve the benchmark fixture across revisions. The baseline
  is `git worktree add --detach` in a temp dir (removed afterwards, also on Ctrl-C); each tree runs its own `tools/`.
  `--work REF` replaces the working tree with another ref (to re-measure an old commit pair); `--base worktree`
  compares the working tree with itself. `--base` may also name an existing worktree directory, which is used as the
  baseline and never removed: that lets a baseline ref run with an uncommitted `tools/` change, such as the
  penetration-tolerant tram audit (see the [tram-pair record](observations/tram-braking-2026-11-18.md)).
- **Seeds:** default `61 67 71 73 79 83 89 97 101 103 107 109 113 127 131 137 139 149 151 157` — none is a historical
  seed or one of the curb-fix record's twelve (`13 17 19 23 29 31 37 41 43 47 53 59`). `--seeds a,b,c` overrides
  (positive integers below 2147483647). `--minutes`, `--fps`, `--jobs` (default half the cores), `--json out`.
- **Runtime signal heads:** `tools/bench-world.mjs` runs `addRuntimeSignalHeads` (the side-head stop-line shift, as `main.js` does) by
  default. `BENCH_RUNTIME_HEADS=0` skips it (the pre-shift world), `=noshift` runs it without the shift (a control: the call alone
  changes trajectories), `BENCH_STOP_MIN_LINK=12|0` overrides the shipped 17.5 m minimum link length. `accept-traffic` keys its cache
  by both variables and the furnished benchmark setting (`BENCH_FURNISHED=1`), on both sides.
- **Cost:** about 3 CPU-minutes per seed and tree for bench + tram, and the walker audit (8 districts) adds about 50 % on top; the default 20 seeds × 2 trees ≈ 2 CPU-hours, so
  roughly 25–30 min at `--jobs 6`. Results are cached per (tree content hash, tool, seed, minutes, fps) in the
  gitignored `.accept-cache/`: the hash covers `js/` and `tools/` as they are on disk, so a rerun with the same code, and
  the baseline side of every later comparison against the same ref, cost nothing. `--no-cache` forces a rerun. Identical
  (tree, seed) jobs are run once.
- **Reading it:** the table lists, per metric, the baseline and working totals over the seeds, the mean paired
  difference per seed (working − baseline) and its 95 % paired-bootstrap CI (10 000 resamples over seeds, fixed
  PRNG). Verdict `better` / `worse` only when the whole interval lies on one side of zero; touching zero is
  `within noise`. Gates (their `worse` fails the run): walker passes < 0.5 m and walker overlaps (cars, buses; `tools/audit-walker-clearance.mjs`), car–tram pairs, holds > 120 s, deadlocks, max wait, overall
  km/h, and with the options ped clusters and the demand audit's road-green counts. Per-district km/h, ped pairs/s,
  starved requests and `car–tram pairs (5 cm tolerant)` are `(info)`. The tolerant car–tram count and the tram audits'
  `overlapPairsTolerant` use the depth metric from `tools/rect-penetration.mjs` (see the audits above); the raw count
  stays the gate, so a body-rectangle tangency cannot fail a run on its own. A baseline ref older than the tolerance
  flag reports no tolerant count, and the metric is then left out of the table; a baseline ref without `tools/audit-walker-clearance.mjs` likewise drops the walker rows. A new deadlock pattern also fails: the same
  district and junction set in ≥ 3 working seeds and in none of the baseline's. Exit status 0 is "no statistically clear
  regression"; 1 is a gate failure; 2 is a crash.
- **Limits:** each gate has about a 5 % false-alarm rate (more across the twelve gated metrics), and 20 seeds only resolve
  shifts above the floor in [observations/traffic-noise-2026-11-15.md](observations/traffic-noise-2026-11-15.md).
  `within noise` means "not shown", not "equal"; a suspected small regression needs more seeds (`--seeds`, the cache keeps
  the earlier ones). Counts with mostly zeros (deadlocks) are only flagged when the pattern repeats. The same
  random-stream caveat applies when judging a hand-picked seed: use it for diagnosis, not acceptance.
- **Noise floor (same code, independent seeds):** `--base worktree --baseline-seed-shift 1000` runs the baseline side on
  seeds + 1000. Its output should read `within noise` on nearly every metric; numbers are in the observation record.

`tests/accept-traffic.test.mjs` covers the bootstrap, verdicts, exit logic and deadlock patterns of
`tools/accept-stats.mjs` without a simulation.

## Tram section sweep and standing-position audit

`node tools/audit-tram-stop-sweeps.mjs [--step 0.25] [--margin 0.1]` prints a summary followed by every non-shape
lane end whose standing 5.6 × 2.02 m van intersects a sampled turning-section envelope. It uses the benchmark world,
the real `TRAM_MODELS` and `poseSections`, and recursively follows short track pieces over permitted routed switches.
The section sweep is indexed only in the offline tool; it adds no app boot phase or runtime allocation. The margin
is in metres, the sampling step in track metres. This is a sampled diagnostic, not a continuous clearance proof.
Straight shared track is excluded from the turning envelope; connector queues and articulated buses need separate
body checks. `retreat` / `remaining` are null when the retreat cannot leave six metres of storage; `requiredRetreat`
still reports the hypothetical retreat along the extrapolated lane, up to 60 m.

`node --test tests/tram-sweep.test.cjs` checks the real section pose against a circular-chord reference, compares
indexed queries with a plain sampled union, exercises a clear retreated standing position, follows short switch
pieces, excludes straight shared track, catches an S bend whose midpoint and end tangents align, and requires every returned
retreat to clear the envelope while preserving storage (including search exhaustion). It loads the
whole tram module with rendering imports stubbed; no new source-slice marker or preload is needed.
The city-wide list and the eight-seed comparisons are in the
[2026-11-12 record](observations/car-tram-sweep-2026-11-12.md).

## Opposing tram-lane clearance audit

`node tools/audit-tram-opposing-lanes.mjs` lists JSON lines for each opposing track/lane run whose centre separation is
under 2.3 m for at least 5 m; the total on stderr counts directed runs and distinct road lanes. The default clearance is
0.9 m car half-width + 1.2 m tram half-width + 0.2 m margin. `--clearance` can lower the threshold, and `--min-length`
changes the 5 m cutoff. It uses the benchmark network and `mapTramsToRoads` runs, samples them every metre, and classifies
direction from each mapped run, so short encounters and unsampled gaps are not covered. The counts are not lengths of
unique physical streets where track runs overlap. The scene omissions above apply. It takes a few seconds. At `1eff3b4`
it listed 65 runs on 61 lanes (753 m). The Półwiejska lane correction left 64 runs on 60 lanes (668 m); the 2026-11-05
general pass against the real street-track pair leaves **62 runs on 58 lanes (626 m)**. The 2026-11-07 pass removes the
`< 12 m` exception, moving edge 305 clear, and the default report counts only street-running tracks a `route=tram`
relation uses: **47 runs on 45 lanes (417 m)**; the 14 runs / 12 lanes / 200 m on off-street formations or unused track
are summarized under `skipped` and can be listed with `--all` (61 / 57 / 617 m). `--compare` returns both reports
as one JSON object using the same network build. `tests/opposing-tram-audit.test.mjs` checks the row and total format,
that each default row is a used street track, that edge 7500, 3015, 3201 and 305 do
not appear, and the lane and length totals. `tests/shared-tram-lanes.test.cjs` slices `alignSharedTramLane` and removes
both `for (const e of edges) alignSharedTramLane(e);` and the `clearOpposingTracks();` call for its pre-fix control, so
keep those calls on their own lines. It also rebuilds the curbs/medians network with and without the correction and
asserts that no new straight connector becomes steeper than 15°.

## Tram edge queue benchmark

`node tools/bench-tram-edges.mjs --in-view --seed 4242 --tram-seed 1922` parks the headless focus just inside each
of the 11 track buffer stops at the detail-box edge, plus Jeżyce, Centrum and Rataje as central baselines, and runs
five simulated minutes at 15 fps (`--minutes`, `--fps`, `--seed`, `--tram-seed`, `--only` override them). It reports
the average active trams and those within 400 m/250 m of the focus, trams ever stopped over 30/60 s,
`deadEndWait`/`bufferWait`/`stuck` histograms, the queue at every buffer end (all and slow/stopped: max and final,
share of one-second samples) and the worst cluster of stopped trams, then a Markdown table. Without `--in-view` there
is no camera, so every tram is out of view; with it, a fake camera at the focus sees in every direction, so every tram
within `TRAM_CULL` 1,500 m counts as on screen: a 360° worst case, not the browser frustum. Tram seeds 1922/77/4242 and limits are in
[observations/tram-edge-jams-2026-11-04.md](observations/tram-edge-jams-2026-11-04.md). No test runs the benchmark;
`tests/tram-buffers.test.cjs` covers the spawn gate, moving-tram clock, render-range visibility, seed injection and
hidden queue retirement on synthetic track, and `tests/tram-road-proxies.test.cjs` covers the crossing proxy pad
(a stopped car's nose clear of the tram body) and the gate's 200 m look-ahead without the tram random sequence.

## Tram route membership benchmark

`node tools/bench-tram-routes.mjs` runs six independent headless worlds at Ostrów Tumski (907.1, -246.5),
Stare Miasto (0, 0), Dworzec (-1518.5, 557.7), Półwiejska (-250, 850), Rataje (1108, 1439) and Jeżyce
(-2056, -391), in world metres. Defaults: 10 simulated minutes per location, 15 fps and seed 4242, reset at each
location; `--minutes`, `--fps` and `--seed` override them. It emits JSON lines with per-location counts and off-route
edge details, then a total. Samples are taken once per simulated second from the first second, for every active tram,
without a distance filter. The front edge's route membership is compared with the tram's displayed direction and
numbered line. `other` means the edge has routes, but none with the tram's line number; `unused` means no route uses it.
`sameLine` counts a direction-membership mismatch where another route of the same line uses the edge. Sum counts before
dividing for the global share. Both benchmarks share `tools/bench-world.mjs` for the headless world setup.

The setup uses the same headless world and omissions as the traffic benchmark above. It does not check the rendered
scene or full tram body. Route selection can change ahead of the front as the path is extended; the displayed route
follows the front edge. The historical six-location run's exact coordinates, sampling point, seed, frame rate and setup
were not recorded; this is a reproducible reconstruction, not a controlled replay. On 2026-11-03 it sampled 84,235
tram-seconds: 0 on another numbered line's track and 0 on track without any route. Before the display timing fix, 355
samples of line 5 showed its return direction before the front entered that route; afterwards the same benchmark found
0 such samples. Historical pre-15.10 figures were 0.44% total and 0.06% on other routes' track, using the older
direction-membership classification.

## Signal head audit

`node tools/audit-signal-heads.mjs` prints JSON lines for the 210 historical strict-unmatched runtime edges and
A/B/C/D totals; `--before` stops after the earlier existing-pole additions. `--compare` returns both reports in one
JSON object from a single furnished scene build. A includes head along/lateral offsets
from the stop line; C reports the failure counts over up to 300 sampled sites and the least-blocked sample. The audit
and runtime use the same search, including actual lanes, turn samples, crossing landings and locally materialised
sidewalk, corner and refuge segments. The headless fixture uses live park/plaza data but omits building, landmark and
bridge colliders. The browser includes them, so candidate sites and counts can differ. The audit checks geometry, not
visual occlusion, and C does not rule out unsampled sites. `tests/signal-audit.test.cjs` checks the A/B/C/D counts before
(21/72/115/2) and after (208/0/0/2); `signal-placement.test.cjs` rebuilds the network with the new footprints and compares
lanes, crossings and pedestrian segments and their route connections near the new poles, as well as phase equality
over the full plan cycle (pedestrian plans included), facing, setbacks, reused pole curbside bounds
(`lateral <= half + 2.6 m`), overhead arm reach (`<= 12 m`), 0.5 m arm/head
rail clearance (`>= 2.22 m`), the 8 m/10.5 m visibility bands, foot rail clearance (`>= 3.1 m`), colliders and audio
registrations. It also builds the tram/rail catenary layouts and checks every overhead arm, foot and head against
every pole and mast (`>= 0.5 m`).
`tests/signal-geometry.test.mjs` runs the tree-clearance audit before sharing its full-collider scene with the
park-lamp/tree, rail-tree, signal sightline and span clearance checks, in that order. For the park check alone, run
`node --test --test-name-pattern="park lamps clear" tests/signal-geometry.test.mjs`. `tests/rail-trees.test.cjs` runs the rail-tree
before-control against a separate historical world. For the current rail check alone, run
`node --test --test-name-pattern="all tree placers" tests/signal-geometry.test.mjs`; name filtering can also run
the tree-clearance or signal checks independently.

## Balcony span audit

`node tools/audit-balcony-spans.mjs [--margin 0.3] [--near 8] [--top N] [--json] [--before]` builds the full-collider
fixture (`runAudit({ worldOnly: true })`, no browser), places the runtime signal heads, captures the static boot-time
signal poles/heads through exact source markers, and tests every raised element against every balcony slab+railing
volume from `world.blocks[].balconies` (one 1.0 m deep box per landing, using the renderer's slab and railing heights).
It covers span stays/drops/masts/heads, cantilever masts/arms/heads, ground heads/poles, the bridge fascia and the
static side poles with their vehicle and pedestrian heads. Segment distances are exact (ternary search); head box edges
are sampled every 2 cm. It prints the intersecting elements, volumes and worst overlaps, and the nearest gaps up to
`--near`. Measured 2026-11-18: 189 runtime heads + 4,926 static elements, 19,426 stacks / 59,938 volumes after the
production filter; spans, cantilevers, ground and bridge heads are clear at 0.3 m (nearest 1.010 m span mast). Before
the fix a **static pole/head at Głogowska (junction 3045) came within 0.044 m of a Łazarz balcony** (block 936; pole
0.096 m), and `--before` still reproduces those two rows. The audit calls `street.pruneBalconies` on its own blocks
before reading them, exactly as `main.js` does, so the default run reports 0 rows and `balconyFilter` in the summary
counts the trimmed landing(s). The filter's pure geometry and trim/drop rule are pinned by
`tests/balcony-clearance.test.cjs`, which slices the block out of `js/street-details.js` between the
`// --- Balcony clearance against signal elements` and `// --- End balcony clearance helpers` markers and checks the
recorded 0.096 m / 0.044 m gaps. The full-world audit is not a test (a second world build would add ~14 s); run it by
hand after changing signal or balcony geometry: it should report 0 rows. The fixture omits airport, canopy, outskirts and city-grid
colliders; no rendered check is possible headless
([record](observations/balcony-spans-2026-11-18.md)).

## Demand-crossing audit

`node tools/audit-demand-crossings.mjs [--benchmark] [--seeds 4242,77] [--minutes 5] [--fps 15] [--only id1,id2] [--json]`
builds the **furnished** headless world (`buildWorld({ furnished: true })`, `tools/bench-world.mjs`: the city grid's
sidewalks and footprints reach the road network as in `main.js`), lists all 26 two-arm demand-crossing signals — the
browser's node set, ids and coordinates to within the records' 0.1 m rounding
([reconciliation](observations/demand-crossings-audit-2026-12-02.md)) — groups
them into 200 m focus batches (offsetting single-node or close batches by 100 m so `spawnPed` can place crossers in its
60–280 m ring), and simulates traffic + pedestrians. Per node it reports NPC requests, phases served, request-to-WALK
latency (min/p50/max), minimum road green (>= 20 s), 2 s request delay, red clearance (>= crossing width / 1 m/s),
curb-wait starvation (> 60 s without a request), road-green crossing violations, and unvisited nodes.
The traffic acceptance runner passes `--benchmark` to compare the same fixture across revisions. This uses the
bare benchmark by default (25 demand nodes here) and honors `BENCH_FURNISHED=1` for furnished comparisons when both revisions support that setting.
In the bare fixture a signal pole blocks the crossing at node 4178.
`tests/demand-crossings.test.mjs` runs a 1.5-minute seed `5` subset on nodes `2654` (`(415.5, 523)`), `139`,
`1667` and `4178` ([first record](observations/demand-crossings-2026-11-15.md)).

## Canopy clearance audit

The canopy and shelter clearance tests share one furnished world in `tests/canopy-clearance.test.cjs`.
Use `--test-name-pattern="no placed prop"` on that file to run the shelter audit alone.

`node tools/audit-canopy-clearance.mjs --json` reports remaining intersections in `hits` and `counts`. Railway
masts whose centres fall inside their matched OSM platform/roof ring are reported separately in
`acceptedRoofOpenings` and `acceptedRoofOpeningCount`, and excluded from hit totals. If a source ring is unavailable,
the audit accepts only centres inside a rectangle containing no rail centreline and at least 2.5 m from every rail
centreline. The non-JSON summary reports this as `acceptedRoofOpening`. The audit does not check railway wires or
cantilevers against decks; the station survey records those geometric limitations.
