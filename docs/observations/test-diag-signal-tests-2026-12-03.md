# Where the six signal tests spend their 20–35 s CPU — 2026-12-03

Diagnosis only; no file under `js/`, `tools/`, `tests/` or `css/` was changed. Context:
[`test-times-2026-12-03.md`](test-times-2026-12-03.md) put the six files at 147.9 s CPU (16.3 % of the suite's
905.55 s): `signal-placement` 33.99, `signal-clearance` 27.65, `signal-geometry` 22.38, `signal-audit` 18.66,
`hetmanska-clearance` 24.77 and `canopy-clearance` 20.43; this re-run measured 145.3 s. This record re-runs each
one alone, instruments every builder call in a copy of the tree at `/private/tmp/sigdiag`, and profiles the three
heaviest. Structure follows [`test-diag-traffic-flow-2026-12-03.md`](test-diag-traffic-flow-2026-12-03.md).

Node 26.14.0 on macOS (darwin). **The machine was busy with other agents, so wall seconds are inflated; CPU seconds
(`user` + `sys` from `/usr/bin/time -l`, which includes waited-for children) are the comparable number.** Numbers
are one run unless stated. The instrumented copy adds a few percent; its per-file totals match the clean runs, so
the per-call attribution below is used only for the split, not for the headline totals.

## Summary

| File | CPU s (clean) | of six | wall s | max RSS MB | tests |
| --- | ---: | ---: | ---: | ---: | ---: |
| `tests/signal-placement.test.cjs` | 33.03 | 22.7 % | 25.07 | 1,663 | 8 |
| `tests/signal-clearance.test.cjs` | 26.79 | 18.4 % | 20.80 | 1,621 | 4 |
| `tests/signal-geometry.test.mjs` | 22.73 | 15.6 % | 16.34 | 1,570 | 3 |
| `tests/signal-audit.test.cjs` | 18.52 | 12.7 % | 13.54 | 1,061 | 1 |
| `tests/hetmanska-clearance.test.cjs` | 24.07 | 16.6 % | 17.75 | 1,586 | 4 |
| `tests/canopy-clearance.test.cjs` | 20.12 | 13.9 % | 14.36 | 1,449 | 4 |
| **sum** | **145.26** | **100 %** | **107.9** | — | **24** |

All six are dominated by deterministic headless world builds. Every one of them spends 88–100 % of its CPU inside
builders (or inside the `auditRuntimeSignalHeads` classification that reads a built world; clearance's instrumented
sum is 101 %, within run noise). There is no large test body, no simulation loop and no spawn cost except
`signal-audit`'s ~1.6 s.

| File | CPU in builders | of file | largest phase |
| --- | ---: | ---: | --- |
| signal-placement | 31.4 | 95 % | 7 networks (5 explicit, 9.3 s) + 2 street builds (8.4) + 4 runtime-head passes (4.8) |
| signal-clearance | 27.1 | 101 % | 3 furnished worlds (20.2) + vm-evaluated control `city-config` (5.9) |
| signal-geometry | 22.2 | 98 % | 1 full-collider world (16.0) + runtime heads (4.7) + span audit (0.5) |
| signal-audit | 17.0 | 92 % | 1 furnished world (11.0) + runtime heads (2.8) + head classification (2.8) |
| hetmanska-clearance | 23.1 | 96 % | 2 paired worlds (23.1), every phase built twice |
| canopy-clearance | 17.7 | 88 % | 1 full-collider world (15.6) + runtime heads (3.7) |

## 1. What each file builds, and what it costs

Call counts come from a scratch `loadModule` wrapper in `/private/tmp/sigdiag/tests/helpers/module.cjs` that times
every exported builder and every returned `addRuntimeSignalHeads` / `auditRuntimeSignalHeads` method with
`process.cpuUsage()`. None of the six calls `main.js`'s `buildWorld()`: each reconstructs the subset it needs from
`city-grid`, `buildings`/`landmarks`, `street-details` and `road-network`, either in the test process or in an audit
tool child. "Inside street details" is the furnished network `buildStreetDetails` builds for tree clearance at
`js/street-details.js:1869`; it is included in that builder's total, so it is listed separately only to avoid double
counting.

| Builder | placement | clearance | geometry | audit | hetmanska | canopy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `buildCityGrid` | 1 | – | 1 | 1 | 2 | 1 |
| `buildCityBlocks` | – | – | 1 | – | – | 1 |
| `buildLandmarks` (+ 8 landmark modules) | – | – | 1 | – | – | 1 |
| `buildBridges` | – | – | 1 | – | – | 1 |
| `buildCanopies` | – | – | – | – | – | 1 |
| `buildStreetDetails` | 2 | 3 | 1 | 1 | 2 | 1 |
| `buildRoadNetwork` explicit | 5 | 3 | 1 | 1 | 4 (2 raw, 2 furnished) | 1 |
| `buildRoadNetwork` inside street details | 2 | 3 | 1 | 1 | 2 | 1 |
| `createPedestrianRoutes` | 7 | 3 | 1 | 1 | 2 | 1 |
| `layoutTramInfrastructure` | 2 | – | 2 | 1 | 1 | 1 (inside street) |
| `layoutRailInfrastructure` | 2 | – | 1 | 1 | – | 1 |
| `addRuntimeSignalHeads` | 4 | – | 2 | 2 | – | 1 |
| `auditRuntimeSignalHeads` | – | – | 1 | 2 | – | – |
| `configureSignals` (vm run) | 1 | 3 | 1 | 1 | – | – |
| control `city-config` (vm eval) | – | 1 | – | – | native data: URL | – |

The `signal-placement` and `signal-clearance` counts include builds made by their `test.before` hook; every later
call is a test-time rebuild.

### `tests/signal-placement.test.cjs` — 33.0 CPU s

One fixture world in `test.before`, then four of the eight tests rebuild parts of it to prove invariants. The two
street builds are different by design: the first replays the old park bounds to recover a missing head (baseline), the
second is the instrumented fixture all later tests use.

| Phase | calls | CPU s | share |
| --- | ---: | ---: | ---: |
| `buildCityGrid(inert())` (no building footprints/colliders) | 1 | 1.84 | 5.6 % |
| `buildStreetDetails` (baseline 3.92 + fixture 4.45) | 2 | 8.37 | 25.3 % |
| — furnished network inside those builds | (2) | 4.40 | 13.3 % |
| explicit `buildRoadNetwork` (5 calls: 1.67, 2.14, 1.79, 1.77, 1.94) | 5 | 9.31 | 28.2 % |
| `createPedestrianRoutes` (6 on the same edges + 1 on `without`) | 7 | 1.84 | 5.6 % |
| `layoutTramInfrastructure` | 2 | 2.45 | 7.4 % |
| `layoutRailInfrastructure` | 2 | 2.81 | 8.5 % |
| `addRuntimeSignalHeads` (0.007 + 0.002 + 0.014 + 4.81) | 4 | 4.82 | 14.6 % |
| module loading, assertions, process start | — | 1.6 | 4.8 % |

Every one of the seven networks returns the same 13,256 edges (digest `c139bae459e2`) although the five explicit
calls pass five different footprint sets (35,129–35,552 items). The before-hook fixture, test 4's runtime placement
(4.8 s) and the two later tram/rail layouts (2.6 s each) dominate; the two final tests each rebuild the network
(1.8 + 1.9 s) and compare it with the fixture.

### `tests/signal-clearance.test.cjs` — 26.8 CPU s

Three complete furnished worlds from `furnished()`: one for the clearances, one with a re-imported
`city-config` whose `SIGNAL_OFFSET_OVERRIDES` table is emptied (the control), and one after the clearance probes
to prove no accumulation. There is no `buildCityGrid` call; `city-grid` is loaded only for `clearOfRails` /
`railClearance`.

| Phase | calls | CPU s | share |
| --- | ---: | ---: | ---: |
| `buildStreetDetails` (3.92, 5.32, 3.81) | 3 | 13.06 | 48.7 % |
| — furnished network inside those builds (2.06, 2.68, 2.10) | (3) | 6.85 | 25.6 % |
| explicit `buildRoadNetwork([], details.footprints)` (2.29, 2.48, 2.40) | 3 | 7.15 | 26.7 % |
| `createPedestrianRoutes` | 3 | 1.05 | 3.9 % |
| control `city-config` evaluated in a vm | 1 | 5.84 | 21.8 % |
| assertions and process start | — | ~0 | — |

The three networks return 13,247 identical edges (digest `7d5bedf3737d`) and the three street builds return the same
furniture digest `a285adca769b`; the second only passes a different config to `configureSignals`, so the plans (not
the furniture) are what differ. The single largest avoidable charge is the control config: loading the same source
through a native `data:` URL costs 0.59 CPU s instead of 5.48 (measured twice, both 5.48 vs 0.59;
`tests/hetmanska-clearance.test.cjs:81-84` already uses that pattern).

### `tests/signal-geometry.test.mjs` — 22.7 CPU s

All three tests share one full-collider world built by `buildSignalAuditWorld()` from `tools/audit-signal-spans.mjs`
(commit 3a90072 already merged this; the first test pays the build). That world is the expensive one: landmarks,
68k building colliders, bridges, street furniture checked against every building, the furnished network, tram
and rail supports, and two `addRuntimeSignalHeads` passes.

| Phase | calls | CPU s | share |
| --- | ---: | ---: | ---: |
| `buildCityBlocks` | 1 | 3.84 | 16.9 % |
| `buildLandmarks` (8 sub-builders) | 1 | 0.21 | 0.9 % |
| `buildCityGrid` (68,370 building colliders) | 1 | 1.78 | 7.8 % |
| `buildBridges` | 1 | 0.17 | 0.7 % |
| `buildStreetDetails` (full colliders) | 1 | 5.42 | 23.8 % |
| — furnished network / tram layout inside it | (1/1) | 2.41 / 0.92 | 10.6 / 4.0 % |
| explicit `buildRoadNetwork` | 1 | 2.29 | 10.1 % |
| `createPedestrianRoutes` | 1 | 0.30 | 1.3 % |
| `layoutTramInfrastructure` (second call) | 1 | 1.38 | 6.1 % |
| `layoutRailInfrastructure` | 1 | 0.86 | 3.8 % |
| `addRuntimeSignalHeads` (0.02 prune + 4.59 placement) | 2 | 4.74 | 20.9 % |
| `auditSignalSpans` (incl. `auditRuntimeSignalHeads` 0.26) | 1 | 0.5 | 2.2 % |
| module loading / startup | — | 0.5 | 2.2 % |

### `tests/signal-audit.test.cjs` — 18.5 CPU s

The test itself only spawns `tools/audit-signal-heads.mjs --compare` (16.8 CPU s standalone, 1,142 MB) and asserts
on 153 KB of JSON; the test process adds ~1.7 s of spawn, JSON parse and the `city-config` import.

| Phase (in the child tool) | calls | CPU s | share |
| --- | ---: | ---: | ---: |
| `buildCityGrid` (empty options) | 1 | 1.84 | 9.9 % |
| `buildStreetDetails` (audit capture seam, real `satellite-sites`) | 1 | 4.08 | 22.0 % |
| — furnished network inside it | (1) | 2.09 | 11.3 % |
| explicit `buildRoadNetwork` | 1 | 2.51 | 13.6 % |
| `createPedestrianRoutes` | 1 | 0.33 | 1.8 % |
| `layoutTramInfrastructure` / `layoutRailInfrastructure` | 1 / 1 | 1.21 / 1.42 | 6.5 / 7.7 % |
| `addRuntimeSignalHeads` (0.02 prune + 2.78 placement) | 2 | 2.80 | 15.1 % |
| `auditRuntimeSignalHeads` (before 2.63 + after 0.13) | 2 | 2.76 | 14.9 % |
| child start, JSON, parent | — | 1.6 | 8.6 % |

### `tests/hetmanska-clearance.test.cjs` — 24.1 CPU s

Two complete worlds, "actual" and "original" (the former with the Hetmańska curb cut replayed out of `city-config`),
built only to prove that every lane, crossing and furniture footprint is identical. The test asserts the equality,
so both sides are the point — but the work is a pure duplication.

| Phase | calls | CPU s | share |
| --- | ---: | ---: | ---: |
| `buildCityGrid` (1.91 + 1.76, same empty options) | 2 | 3.67 | 15.2 % |
| raw `buildRoadNetwork(grid.sidewalks, grid.footprints)` (2.05 + 2.04) | 2 | 4.09 | 17.0 % |
| `buildStreetDetails` (4.14 + 4.28) | 2 | 8.42 | 35.0 % |
| — furnished network inside them (2.12 + 2.16) | (2) | 4.28 | 17.8 % |
| explicit furnished `buildRoadNetwork` (2.77 + 2.32) | 2 | 5.09 | 21.1 % |
| `createPedestrianRoutes` | 2 | 0.67 | 2.8 % |
| `layoutTramInfrastructure` | 1 | 1.19 | 4.9 % |
| module loading / startup | — | 0.9 | 3.9 % |

### `tests/canopy-clearance.test.cjs` — 20.1 CPU s

The first test spawns `tools/audit-canopy-clearance.mjs --json` (19.9 CPU s standalone, 1,445 MB); the other
three slice pure functions out of `tram-infra.js` / the tool and cost milliseconds. The child builds the
full-collider world plus canopies and a canopy-aware street pass.

| Phase (in the child tool) | calls | CPU s | share |
| --- | ---: | ---: | ---: |
| `buildCityBlocks` | 1 | 3.56 | 17.7 % |
| `buildLandmarks` / `buildCanopies` / `buildBridges` | 1 / 1 / 1 | 0.26 / 0.01 / 0.16 | 2.1 % |
| `buildCityGrid` (47,082 colliders) | 1 | 2.06 | 10.2 % |
| `buildStreetDetails` | 1 | 4.47 | 22.2 % |
| — furnished network / tram layout inside it | (1/1) | 1.64 / 0.89 | 8.2 / 4.4 % |
| explicit `buildRoadNetwork` | 1 | 1.67 | 8.3 % |
| `createPedestrianRoutes` | 1 | 0.39 | 1.9 % |
| `layoutRailInfrastructure` | 1 | 1.35 | 6.7 % |
| `addRuntimeSignalHeads` | 1 | 3.73 | 18.5 % |
| ESM module loading (`three-stub`, landmarks, canopies, bridges) and startup | — | 2.2 | 10.9 % |

## 2. Which builds are identical, and what the duplication costs

Digests are the first 12 hex of a sha1 over JSON of the build inputs and outputs. The network digest covers every
node `(id, x, z, signal)` and edge `(id, sx, sz, dx, dz, len, lanes, stopLead, setbackTo)`; the grid digest covers
sidewalks, footprints, colliders, prop colliders, cut plazas, plaza/tree/lamp arrays; the street digest covers
vehicle heads, audio signals, furniture footprints, collider count and shifted stop lines; the tram/rail digests
cover poles, arms, spans, masts, viaducts and piece count.

**Files cannot share memory across processes.** `node --test` runs every file in its own child, and `signal-audit`
and `canopy-clearance` spawn a further child. The only sharing today is inside one file (`signal-geometry`'s
`world ??=`, `signal-audit`'s before/after report on one world). Everything below is therefore paid once per
process unless a fixture is merged into one file or an on-disk cache is introduced.

### 2a. The same build repeated (bit-identical output; a cache may hit)

| Build | Copies and CPU | Same inputs? | Extra copies cost |
| --- | --- | --- | ---: |
| City grid, output `1b858da69de0` | placement 1.84; signal-audit 1.84; hetmanska 1.91 + 1.76 | placement ↔ audit exactly (same source, `{}` options). Hetmanska uses `{}` too and its output is bit-identical; its source has the `recordPolygon` seam, so a source-hash key would miss it | 5.6 |
| Furnished network `c139bae459e2`, 7,087 sidewalks + 35,443 footprints | placement 1.67 + 1.79 (main and test 3 rebuild); hetmanska 2.77 + 2.32 (actual and original) | identical input hash `7c47cc8cead4` and identical 13,256-edge output | 6.9 |
| Furnished network `c139bae459e2`, 35,552 footprints | placement 1.77 + 1.94 (tests 4 and 5) | identical input hash `36c341975742` | 1.9 |
| Street details `a285adca769b` | clearance 3.92 + 5.32 + 3.81 | same source and options; the second imports the control config, and the third runs after the first mutated `config.SIGNAL_PLANS` | 9.2 |
| Street details `1472796a5a65` | hetmanska 4.14 + 4.28 (placement's instrumented fixture 4.45 has the same output, see 2b) | hetmanska pair identical; placement's source is instrumented and its options differ | 4.3 (hetmanska only) |
| Tram layout `af0f0cb52cbc` | placement 1.33; geometry 0.92 + 1.38; audit 1.21; canopy 0.89 | same furnished network content | 4.8 |
| Rail layout `cb8f8053e5f1` | placement 1.31 + 1.50; geometry 0.87; audit 1.42; canopy 1.35 | same furnished network content | 5.6 |
| Pedestrian crosswalks `1fbe91c65fc7` | placement 6 × ~0.25; geometry 0.30; audit 0.33; hetmanska 0.67; canopy 0.39 | same crosswalk output | 3.0 |
| City blocks (not digested; same builder) | geometry 3.84; canopy 3.56 | same data, different source seams | 3.6 |
| Landmarks (not digested) | geometry 0.21; canopy 0.26 | same builder | 0.3 |
| Control `city-config` (not a duplicate; avoidable cost) | clearance 5.84 | native import of the same source costs 0.59 | 5.3 |

Two important qualifications:

- Several of these repeats are deliberate regression guards, not accidents. `signal-placement` tests 3–5 rebuild
  the furnished network precisely to prove that runtime signal poles do not move a lane; `hetmanska` builds both
  worlds to prove the curb cut changes only ground queries; `signal-clearance`'s third build exists to detect
  schedule accumulation. A cache that returns the first result would silently disable the check.
- The network output is the same for 15 builds across five files (placement 7, geometry 2, audit 2, hetmanska's
  two furnished ones, canopy 2): 31.4 CPU s, all producing 13,256 edges. Only 8.8 s of that is recoverable by exact
  input matching; the rest is different fixtures whose union of obstacles happens to leave the same graph. The same
  holds for tram layouts (5 copies, 5.7 s), rail layouts (5, 6.5 s) and routes (11, 3.2 s).

### 2b. Different inputs, the same result (not cacheable by input hash)

| Build | Copies | CPU s | Why the inputs differ |
| --- | ---: | ---: | --- |
| Furnished network `c139bae459e2` | 15 | 31.4 | placement's five footprint sets, geometry/audit/canopy's full colliders: 35,129–53,035 obstacles, all 13,256 edges; 6 of the 15 are the exact-input pairs in 2a |
| City grid sidewalks/footprints | 2 | 3.84 | geometry passes 68,370 and canopy 47,082 colliders, producing different collider arrays (`632908fa4e28` / `64046ab644d9`) but the same sidewalks/footprints, so both pay the full build |
| Street details `1472796a5a65` | 3 | 12.9 | placement's instrumented copy vs hetmanska's plain one; `buildingColliders: []` vs `undefined` |
| Tram layout `af0f0cb52cbc` | 5 | 5.7 | called with `network` objects from different fixtures (never the same object) |
| Rail layout `cb8f8053e5f1` | 5 | 6.5 | as above |
| Crosswalks `1fbe91c65fc7` | 11 | 3.2 | routes built on those different networks |

The 15-network row is the clearest evidence that the cost is the *builder*, not the data volume: `buildRoadNetwork`
pays ~2.1 CPU s to walk the geodata and rebuild the same 13,256-edge graph, and the passed obstacle arrays only
decide whether a lane is cut (here never). The one fixture that does differ is `signal-clearance`: its furniture
set has no plaza rectangles, so it yields 13,247 edges and `7d5bedf3737d`; all six of its builds (three inside
street details, three explicit) repeat that same graph.

## 3. Candidate changes ranked by CPU saved / risk

Do not implement from this record; the ordering is by measured saving per unit of correctness risk.

1. **Evaluate `signal-clearance`'s control `city-config` with a native `data:` URL instead of a vm.** Saves
   **~5.2 CPU s (19 % of the file)**, almost no risk: the same source text runs through the real ESM loader with
   `'./geodata.js'` rewritten to a file URL, exactly as `tests/hetmanska-clearance.test.cjs:81-84` already does.
   Measured separately: vm 5.48 s vs native 0.59 s. Verify the two override assertions and `SIGNAL_PLANS` length
   still pass.

2. **Stop rebuilding the furnished network that `buildStreetDetails` already built for tree clearance.** The
   builder computes `treeNetwork` at `js/street-details.js:1869` with the same sidewalks, footprints and
   sub-3.5 m building colliders that the callers later pass to `buildRoadNetwork`; for `signal-clearance` the
   graph is equal today but not built from the same input array: `footprints` is mutated after line 1869 (lamp, LED and
   gas footprints are relocated or nulled at lines 2476–2580 and compacted at 2590), and the graphs agree only because
   those edits change no lane. For `signal-geometry`, `signal-audit` and `canopy-clearance` the outputs are
   bit-identical (`c139bae459e2`). The network is already returned as `result.roadNetwork` (`js/street-details.js:3951`;
   `js/main.js:252` and `tests/tree-distribution.test.cjs:62` use it), so no `js/` change is needed, only test and tool
   callers that use it where the caller's inputs match. Saves the explicit builds: **7.15 (clearance) + 2.29 (geometry) + 2.51 (audit) + 1.67 (canopy) =
   ~13.6 CPU s**, with no assertion removed — each `furnished()` call still rebuilds the internal network, so
   clearance's accumulation check and geometry's three shared-world checks remain. Risk: medium, because the
   *caller's* obstacle list would no longer independently produce the graph; `signal-audit`'s explicit network
   omits the building colliders (its output matches today), so that one should be checked first. Do not apply to
   `signal-placement` or `hetmanska`: they do not pass `grid`, so their internal tree network has no sidewalks or
   grid footprints and is a different input.

3. **Merge `signal-geometry` and `canopy-clearance` into one file/process with a shared full-collider base world.**
   Both build landmarks, city blocks and a collider grid through `tools/audit-tree-clearance.mjs`; sharing the
   base removes one `buildCityBlocks` (3.6–3.8) + landmark pass (0.25) and possibly one grid build (1.8–2.1):
   **~4–5.8 CPU s**, 2–3 % of the six. Risk: medium-high. Canopy's world adds canopies (geometry's already has
   bridges) and uses a different building-collider set, so its grid/street outputs differ
   (`64046ab644d9`/`7fb7fcab3d01` vs `632908fa4e28`/`37ed207e3b09`); a shared base must be a superset with
   per-test options, and both files pin exact counts.

4. **Merge `signal-placement` and `hetmanska-clearance`, or share their actual world.** They build the same
   empty-options grid (`1b858da69de0`), the same street furniture (`1472796a5a65`) and the same furnished network
   (`c139bae459e2`); only hetmanska's "original" A/B side needs its own config/grid. Sharing one process could
   remove roughly **5–9 CPU s** (grid 1.8, street 4.2, network 2.8, less the parts hetmanska needs twice). Risk:
   medium-high — it is a test-file merge, and placement's instrumented street source has to become an option rather
   than a copy.

5. **Memoize `buildRoadNetwork` inside a process, keyed by a content hash of `(sidewalks, obstacles)`.** Recovers
   the exact-input repeats: placement `7c47` 3.46 → 1.67 and `36c` 1.77 + 1.94, hetmanska `7c47` 2.77 + 2.32
   (**~5.9 CPU s**); extending the same cache to the networks built inside street details saves another ~2.1 s for
   each repeated fixture (two in clearance, one in hetmanska). Risk: medium. The returned network
   is mutated: `signal-placement`'s second `layoutTramInfrastructure` call returns a *different* digest
   (`07a355d0a985`) from the first (`af0f0cb52cbc`) after `addRuntimeSignalHeads` has run, which proves the shared
   graph changes. A cache must return a deep copy (hashing + copying 13k edges and 35k footprints costs ~0.1–0.3 s)
   or the callers must be read-only, and the repeated builds in tests 3–5 are the regression check itself.

6. **Deterministic on-disk cache of build output keyed by source + input hash.** A realistic ceiling is the four
   identical city grids (5.5 s), the four identical `7c47` networks (6.9 s) and, if the control config is included
   in the key, two of clearance's three street builds (3.8 s): **~16 CPU s across the six** (11 %). Risk: high. The
   network result carries closures (`connector`, `curvePoint`, `laneOffset`, `isRoadClear`), the grid and street
   results carry THREE groups and meshes; none are JSON-serialisable without a codec, and a cache hit must still
   return a fresh mutable graph. The key must cover every `js/*.js` source (including the 4.7 MB generated
   `geodata.js`), every test-injected source patch and every stub; one missed input silently serves another
   fixture's world — exactly the class of regression these tests exist to catch. This is the largest single
   theoretical saving but the worst saving/risk ratio.

7. **Test-only trims (low risk, small).** Run `audit-signal-heads.mjs` in-process instead of `execFileSync`
   (~1.6 s of spawn/JSON/parent). `signal-placement`'s baseline street build (3.9 s) exists only as a count
   reference; pinning those counts removes it but drops the independent baseline guard. `signal-clearance`'s
   third world cannot be removed without removing the accumulation check. `signal-geometry` already builds once
   for all three tests; further sharing is candidate 3.

8. **Do not look for a single hot function.** The profiles are spread. `signal-placement` (26.96 s sampled,
   33.0 CPU): 88.9 % of samples are in the vm-loaded `js/` modules; the top row is an anonymous callback in one
   of those modules (`module.js:154`, 9.1 %), then `buildRoadNetwork` 4.7 % (1.26 s), road-network helpers
   (`stationTracks` 3.3 %, `alignSharedTramLane` 2.7 %, `railWithin` 2.7 %, `streetRuns` 2.6 %,
   `crossingRuns` 2.5 %) and `layoutRailInfrastructure` 1.7 %.
   `signal-clearance` (22.42 s sampled, 26.8 CPU): 19.2 % of samples are the control config's top-level
   evaluation, then `buildRoadNetwork` 4.9 %, `stationTracks` 3.2 %, `alignSharedTramLane` 2.7 %.
   `signal-geometry` (16.72 s sampled, 22.7 CPU): 70.5 % in vm-loaded modules, 11.6 % in `buildings.js`, 9.1 % in
   `city-config.js`; the top function is `railClearance` at 3.4 %. Removing the duplicate fixtures and the vm
   config gives far more than any loop rewrite.

## Notes for reproducing

- Clean totals: `nice -n 15 /usr/bin/time -l node --test tests/<file>` from the worktree.
- Scratch harness and runs: `/private/tmp/sigdiag/` — `tests/helpers/module.cjs` wraps every exported builder (and
  returned `addRuntimeSignalHeads` / `auditRuntimeSignalHeads`) with `process.cpuUsage()` and writes one JSON line
  per process (`SIGDIAG_FILE=...`). The per-call detail includes a sha1 of the relevant inputs and outputs; the
  tool wrapper for `buildSignalAuditWorld`/`auditSignalSpans` is in `/private/tmp/sigdiag/tools/audit-signal-spans.mjs`.
- Profiles: `NODE_OPTIONS="--cpu-prof --cpu-prof-dir=/private/tmp/sigdiag/prof/<file>" node --test tests/<file>`;
  summary with `/private/tmp/sigdiag/analyze-profile.mjs`. The test-runner parent is idle in the two spawned-file
  tests, so profile the child tool directly for those.
- Control-config measurement: `/private/tmp/sigdiag/control-config-timing.mjs vm|native` (5.48 vs 0.59 CPU s,
  repeated twice).
- The instrumented run adds a few percent; phase shares use the instrumented run, headline CPU uses the clean
  `/usr/bin/time` run. A copy of the wrapper (`module-instrumented.cjs`), the profile analyser, the control-config
  harness and the six raw per-call JSONL runs is in `.agent-task/`.
