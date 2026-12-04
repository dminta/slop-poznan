# Backlog history, 2026-12-04

Closed items removed from docs/backlog.md by the cleanup, text verbatim as it stood at commit 4bdf1f1; link targets
are written as in docs/backlog.md (relative to docs/), so they resolve against docs/, not against this directory.

## Walker overlaps: Centrum and Jezyce fixed

Closed/stale because: Centrum e7b0a55 + 5575c49; Jeżyce 02ce0f6 + 5575c49.

  - **Centrum browser verification:** The local 5958 → 473 fix holds the zebra until the articulated trailer clears
    its full band. Both seed 151 roadway encounters disappear, and the 20-seed acceptance run passes. Verified in the
    rendered scene on 2026-12-03 on WebGPU high and WebGL2 low at midday: the walker stays at the curb until the
    trailer's rear corner has passed the band (trailer rear 0.36 m past the band edge at the last held frame),
    then crosses.
    [Furnished replay and acceptance](observations/centrum-furnished-crosswalk-2026-12-03.md#trailer-based-reservation).
    [Browser check](observations/browser-checks-walker-reservations-2026-12-03.md).
  - **Jeżyce:** The 5001 → 4697 → 4703 right turn now keeps its incoming-side reservation until the turning body has
    left the walking line: `configureJezyceTurnCrossing` sweeps that one lane-0 connector with the widest car's body
    and raises its `crosswalkEnd` from the nominal 6.05 m to 14.95 m. The seed 113/149/157 roadway overlaps at
    (−2028.8, −531.3) are gone. The general per-turn sweep was rejected (718 connectors lengthened, no acceptance
    gain; it also re-timed traffic into a turning-body-over-curb encounter at (−2039.9, −596.5) in two seeds, which
    is a waiting-pedestrian position behind the paint, not a reservation release). Verified in the rendered scene on
    2026-12-03 on both backends: the far-curb walker is held until release at cs 18.29 m, with the body 1.0 m clear of
    the walking line and 0.36 m minimum centre-to-body clearance; the audit point at (−2028.8, −531.3) still lies
    0.42 m inside the body at closest approach, while the held walker stays 0.36 m clear; the (−2039.9, −596.5)
    waiting-pedestrian reading was confirmed with a pinned probe pedestrian (body 0.85 m over the hold line while the
    side-2 reservation held).
    [Record](observations/jezyce-turn-reservation-2026-12-03.md).
    [Browser check](observations/browser-checks-walker-reservations-2026-12-03.md).

## Stop lines vs Table 7.2 items (1) and (4)

Closed/stale because: stop lines 2a01b28 checked 2026-12-01.

  (1) every approach has a head (the earlier class-C pair was an audit artifact, fixed);
  (4) **checked 2026-12-01** on both WebGPU high and WebGL2 low (0 console
  errors/warnings): fixed 30 pole-blocked ground approaches (6 shifted L17.5) with overhead repeaters, cleared procedural street
  trees from L17.5 lead-car sightlines, and widened all close `< 10 m` overhead spans to `>= 10.23 m`
  ([record](observations/browser-checks-side-heads-2026-12-01.md)).

## Canopy follow-up

Closed/stale because: canopy accepted 2026-11-19/12-01, no open work.

- **Canopy follow-up (low priority):** Railway mast openings in mapped platform roofs are accepted (36 openings,
  0 clearance audit hits after polygon decks for overbuilt column-safe canopies including #1 and #19 and edge-graze
  clearance in `js/tram-infra.js`). #18 (its stored rectangle matches the source ring; track 194 runs elevated under a
  ground-based soffit 2.0–3.1 m above its ballast) was reviewed on 2026-11-19 and **accepted** as a flat-world
  approximation — a real fix needs elevated platform decks, not a placement tweak.
  [Follow-up](observations/canopy-clearance-2026-11-17.md#follow-up-2026-12-01-1-overbuild-and-railway-mast-clearance).

## Rataje seed-4 deadlock (rechecked 2026-11-15)

Closed/stale because: Rataje seed 4 gone at HEAD per bl-gaps-4's run 17.5 km/h / 0 deadlocks.

- **Rataje seed-4 car–tram deadlock (rechecked 2026-11-15):** no longer reproduced at `6bc437f`: both the full
  and isolated five-minute seed-4 runs give 0 Rataje deadlocks, 16.3 km/h and a 46 s longest hold. Restoring only
  the two pedestrian curb expressions from before `9798737` recreates the exact historical T300 / 58 s cycle:
  line 13's committed-car road gate → car 49 inside `(1026, 1671)` → that tram's opposing-lane pad.
  The queued tram release correctly refuses because the oncoming-inclusive body sweep returns 2.5 m, while the
  car-side pad release only runs before entry. Extending it to connector following with both 20 s waits,
  verified rear storage and a connector-only latch clears the historical cycle but adds car 49 / tram 13 contact
  (0 → 1 pair, 17 frames): the car drives into the stopped nose. **Rejected; no game code changed.** Do not
  retry that bypass merely with different waits/latching: this opposing run needs actual path clearance, not
  just space to store the rear. The fresh nine-seed × seven-district baseline has 0 deadlocks, 18 holds >120 s
  (all Kaponiera) and 48 car–tram pairs; it includes seed 4 and the later curb fix. Measurements and source
  controls are in the
  [Rataje investigation](observations/rataje-seed4-deadlock-2026-11-15.md). The original
  [capacity finding](observations/kaponiera-signal-capacity-2026-11-15.md) predates the curb fix.

## Walker roadway census: seed 73 sentences

Closed/stale because: seed 73 no fix, documented limit.

Poznań Główny seed 73 (18 m bus 207, −1.27 m) is a bus stored across the node 161 zebra: its rear overlaps walkers
from 158.73 s at 0 m/s, and the counted overlap begins only when the stored bus pulls away at 160.60 s; the
160.67 s tail release is not causal. Its only vehicle-side prevention is the rejected 4660 instantaneous
admission guard, so no fix is retained.

## Kaponiera holds: the original sentence fragment

Closed/stale because: Kaponiera claim stale, seed 61 Jeżyce deadlock link 4685.

at `8c41595` (8 seeds × 7 districts, 5 min) every hold > 120 s and
every deadlock is in Kaponiera:

## Stop lines versus Table 7.2, item (3): L17.5 deadlock sites

Closed 2026-12-04: does not reproduce at HEAD, see [record](l175-deadlock-sites-2026-12-04.md).

(3) traffic, 20 + 20 seeds
  against feff6af, all within noise: holds > 120 s 32 → 37, deadlocks 2 → 3; the base already deadlocks at Rataje@1026,1671 (seed 211)
  and Jeżyce@−2069,−470 (seed 197, kept). **Open deadlock sites under L17.5:** Wilda@−108,1867;−123,1864;−123,1931;−138,1927 (seed 103)
  and Kaponiera@−1136,127 (seed 263), both new.

## Walker overlaps: Centrum, Jeżyce, Wilda and Stare Miasto fixed

Closed 2026-12-04 (the Centrum and Jeżyce fixes are in the first section above).
- **Wilda seed 79** (bus 201, node 3457, −0.21 m at (−153.2, 1995.8)): `buildOccupancy` in `js/traffic.js` now applies
  the generic tail rule inside the connector branch too (`s = v.conn ? e.len + v.cs : v.s`), so the previous crossing
  stays reserved while the 18 m bus's rear is still over the paint (`31c21ea`). Seed 79 overlap 1 → 0; 20 fresh seeds
  walker overlaps 120 → 120, holds > 120 s 22 → 20, deadlocks 1 → 1, no gate worse.
- **Stare Miasto seed 131** (car 21, node 1270, −0.16 m at (−50.5, −290.2)): `configureStareMiastoStraightCrossing`
  in `js/road-network.js` links the straight side-1 → side-2 move to the side-0 zebra and sweeps the 18.18 m connector
  (`crosswalkEnd` 12.7 m) (`cea6e62`). Seed 131 overlaps 5 → 0; 20 fresh seeds walker overlaps 120 → 115, car–tram
  pairs 58 → 54, mean +0.01..+0.07 km/h, no gate worse. Per-seed overlaps rose at seeds 127 (3 → 10), 89 and 139
  (+4 each): single-node chaos, within the paired CI.

## Removed from the backlog by the user (2026-12-04)

The user removed these items as not worth doing; the text is unchanged from docs/backlog.md at `c71e64a`.

### 1. Road levels and richer road-priority classification

- Road levels and richer road-priority classification; revisit only with a runtime consumer.

### 7. Bare-disabled signal plans

- **Bare-disabled signal plans (2026-11-16):** the furnished network now keeps every bare edge and disables only the
  6 plans the bare graph disables (12 Rondo Rataje, 16 Krańcowa/Główna, 129 and 130 Chartowo, 414 Byka, 474
  Wieruszowska/Grunwaldzka). They are multi-arm OSM signals whose network node is a 2-side bend of a merged complex,
  not mid-block pedestrian crossings, so they are correctly disabled; a real crossing there would need the complex's
  crosswalk layout checked in a browser. The `SIGNAL_POLE_KEEPOUT` list in street-details.js is a stop-gap: a general
  rule that also needs the turning curves would have to build the network before the furniture (~450 ms).

### 14. Performance on older devices

- **Performance on older devices** (users report slowness): measured 2026-11-11 in headless Chrome (WebGPU, Apple
  silicon, 1280 × 720): Rynek street view 1,553 draws / 7.9 M triangles / 11–13 ms renderer CPU, Centrum drone 2,851
  draws; the sun-shadow pass is ~half the draws and 68 % of submitted instances at Rynek are off screen; 903 MB JS
  heap, 412 MB GPU memory. Done: frozen static matrices (`c1f5e66`, renderer CPU −20 to −24 % at Rynek) and indexed
  load-time predicates (boot 18.4 → 11.9 s at 1× on a busy machine,
  [record](perf-boot-predicates-2026-11-11.md)), the block frontage / curb / tram-rail indexes of boot
  part 2 (`outlineRay` and the tram/rail nearest queries; headless build 15.4 → 9.5 s;
  [record](perf-boot-2-2026-11-11.md)), boot part 3 (land raster near-water block skip, road-network
  crossing-run rejects / CSR components / split footprint hash, city-grid ring and road-segment buckets, rail
  keep-out row spans; browser boot 1× −4 % and 6× −21 %, headless build 14.7 → 9.4 s;
  [record](perf-boot-3-2026-11-11.md)), a low graphics tier (`js/graphics-quality.js`:
  `?quality=` or auto-detected from the GPU identity / WebGL2 / ≤ 4 cores / ≤ 4 GB / touch-first unknown GPU; Rynek
  renderer CPU 16.3 → 12.0 ms, GPU 34 → 6 ms), halved mural / tram plate canvases
  ([record](perf-memory-2026-11-11.md)), the low-tier tree profile
  ([record](perf-trees-2026-11-11.md): the Centrum drone drops 488 of 1,879 draws and 72 % of tree
  triangles; Rynek −85 draws at street level; high is pixel-identical), and draw-call batching (roofs merged per
  piece, lamp mast + housing merged, cheap-prop culling cells, merged prop shadow stand-ins on high only; see
  [record](perf-draw-calls-2026-11-11.md) for the rebased ablation). Real-device measurement with
  `?stats=1` was dropped by the user on 2026-12-04.
  Retained JS heap after GC is now ~843 MB high / ~780 MB low: after the first captured-scope release
  (−104 MB, [record](perf-heap-2026-11-11.md)), the second pass releases local building/tree/road staging
  and packs immutable footprint queries (a further ~43 MiB per tier, with equivalent graph hashes and unchanged frame
  p50; [record](perf-heap-2-2026-11-12.md)).
  Street furniture geometry trimmed (lamp masts, hydrants, gas lanterns, bollards, columns: −43 % furniture
  triangles, frame −12 to −14 %; [record](perf-heavy-props-2026-11-11.md)).
  Sun shadow cadence: one depth map per cascade, the far cascade every second frame (shadow draws −31 to −42 %,
  renderer CPU −15 to −19 %, GPU memory −72 MB on high; [record](perf-shadows-2026-11-11.md)). It relies
  on `SunShadowNode` internals: recheck shadows on both backends after any three.js SHA bump.
  Opaque shadow shader consolidation cuts programs 287 → 224 high / 267 → 206 low and median compile + warm-up
  8–18% across tiers/profile-cache states, with equivalent screenshots on both backends
  ([record](perf-shaders-2026-11-12.md)).
  Boot part 4 removes curb-ring interior visits, short-circuits corner-link band checks and adds an outline-distance
  hierarchy: precompile init 7.16 → 6.70 s at 1× / 45.42 → 42.74 s at 6×, with identical build hashes and unchanged
  retained heap ([record](perf-boot-4-2026-11-12.md)).
  Boot part 5 reuses park lots and trims signal-placement work: precompile init 6.63 → 6.29 s at 1× /
  43.04 → 40.78 s at 6×, with matching build hashes and unchanged retained heap
  ([record](perf-boot-5-2026-11-12.md)).
  Cached per-pass chunk boxes reduce submitted triangles by up to 10% with fewer draws and unchanged programs;
  GPU-time savings remain unproven ([record](perf-culling-2026-11-12.md)).
  Next steps, in order:
  1. ~~Measure real devices with `?stats=1`~~ dropped by the user (2026-12-04); the steps below start only if the user
     asks for more performance work.
  2. **Scene shader compile** still takes ~1 s on this Mac; only on request: further material
     consolidation, and keep the full warm-up until deferred first-use hitches can be ruled out.
  3. **JS heap** (~843 MB high / ~780 MB low retained): runtime land rasters, scene/geometry buffers, remaining
     route/collider/guide indexes and shader NodeData (~38 MB) dominate. On request only:
     further exact packing or geometry deduplication; shader-cache release needs a renderer-supported lifecycle.
     Post-upload attribute release remains unsafe in the pinned three.js; keep GEO/BLOCKS late-reader inputs.
  4. **Remaining boot work** after thirteen passes: Current figure (2026-12-04, `b5e2e70`): the headless world
     build takes 6,608 ms median / 6,518 ms minimum over five runs
     ([boot profile 14](perf-boot-14-profile-2026-12-04.md)); the 9.68 s below is the part-13 figure from
     2026-11-19. boot part 13 ([record](perf-boot-13-2026-11-19.md)) replaces `laneDistance`'s
     `segmentGrid` (`tram-infra.js`) with a compact CSR typed-array `flatSegmentGrid`,
     skips unused curvature/tangent work in `makeCurve`/`curvePoint` (`road-network.js`, `tram-infra.js`,
     `street-details.js`, `traffic.js`), switches `roadClearance` to a flat `GUIDE_FLAT` grid, bakes `±1e-9` slack into
     `sx0`/`sx1` and uses typed-array `fill` (`city-config.js`), adds a detail-box `railFastGrid`, single-pass
     `clipHalfPlane` and cached piece bboxes in `cutSlab` (`city-grid.js`), pre-filters roadway candidates and corner
     edges (`pedestrian-routes.js`), shares `outlineEdgeGrid` edge arrays in `outlineRay` (`buildings.js`), and adds
     AABB/squared-distance pre-rejects in `clearStreetTree` (`street-details.js`) (headless Node build 10.35 → 9.68 s
     median / −6.44%, min 10.25 → 9.59 s / −6.48%, 5/5 interleaved pairs faster, `streetDetails` −7.1%,
     `signalHeads` −10.1%, `cityGrid` −11.5%, `blocks` −3.3%, 24/24 output hashes identical, −97.21 MiB retained
     heap, −272 MiB rss). Earlier, boot part 12 ([record](perf-boot-12-2026-11-19.md)) adds
     per-slot x spans to `createPolygonIndex`/`pointInPolyIndexed` (`city-config.js`), switches the street-details curb
     edge grid from 4 m to 32 m cells, rejects crosswalk landings with a cached Chebyshev box and precomputes
     tree-keepout chords (`street-details.js`) (headless Node build 10.64 → 10.25 s median / −3.68%,
     min 10.61 → 10.14 s / −4.41%, 5/5 interleaved pairs faster, `streetDetails` −9.2%, `signalHeads` −2.4%,
     24/24 output hashes identical, +1.89 MiB retained heap, −48 MiB rss). Earlier, boot part 11
     ([record](perf-boot-11-2026-11-16.md)) adds exact
     segment-to-segment `railSegHasSegs` pre-filtering for `laneClear` (`city-grid.js`, `pedestrian-routes.js`), caches
     per-edge curb frames and inlines edge tests in `nearestCurbFrame` (`street-details.js`), skips duplicate
     `clearOfRails` checks in `findOverhead` (`street-details.js`), precomputes Bernstein basis tables in `makeCurve`
     (`road-network.js`), and indexes `TRAM_SURFACE_GRID` (`city-config.js`) with a flat `Int32Array` bucket grid
     (headless Node build 10.42 → 10.04 s median / −3.73%, min 10.37 → 9.98 s / −3.70%, 5/5 interleaved pairs faster,
     `signalHeads` −12.9%, `tramInfra` −30.3%, `cityGrid` −4.5%, 24/24 output hashes identical, +0.06 MiB retained
     heap). Earlier, boot part 10 ([record](perf-boot-10-2026-11-15.md)) precomputes
     `LANE_GUIDE` segment records and adds bbox/squared-distance rejection in `roadClearance`, packs `px`/`pz`
     `Float64Array` vertex coordinates in `createPolygonIndex`/`pointInPolyIndexed` (`city-config.js`), switches
     `createFootprintIndex` to 32 m cells with flag-partitioned `ids` (`road-network.js`), and adds single-cell
     fast paths, hoisted limits and bbox-before-`accept` in `segmentGrid` (`tram-infra.js`) (headless Node build
     10.08 → 9.95 s median / −1.29%, min 10.04 → 9.80 s / −2.37%, 5/5 interleaved pairs faster, `streetDetails` −3.3%,
     `blocks` −4.5%, `railLayout` −8.2%, 24/24 output hashes identical, +3.80 MiB retained heap). Earlier, boot part 9
     ([record](perf-boot-9-2026-11-14.md)) cut 12.05 → 11.62 s median / −3.52% (browser precompile `[init]`
     for passes 8 + 9: 6.77 → 6.59 s at 1× / 44.26 → 41.65 s at 6×; passes 6–7 are not separately revertible now that later commits use `railWithin`). Remaining larger budgets in Node `--cpu-prof` are
     `road-network` footprint index (0.42 s self), `tram-infra` `within` + `nearest` + `add` (0.29 + 0.12 + 0.07 s),
     `pointInPolyIndexed` (0.22 s), `railWithin` (0.22 s), `outlineRay` (0.18 s), `laneClear` (0.17 s),
     `roadClearance` (0.14 s), `makeCurve` + `curvePoint` (0.13 + 0.10 s), `clear` in `pedestrian-routes.js` (0.13 s),
     and `isBlockAt` (0.11 s);
     do not retry 12 m `laneGrid` cells, a whole-city flat `Int32Array` grid for `railWithin`, a flat `Int32Array` grid
     for `landingGrid` (`clearOfCrosswalks`), extra
     `segmentGrid` edge fields (+30.1 MiB heap), duplicated per-bucket `bounds` or a per-bucket union bbox in
     `createFootprintIndex` (the union rejected 1.29 M of 2.34 M single-cell queries but was 0/5 pairs faster), per-edge
     `x`-range branches in `pointInPolyIndexed`, a separate `_mainlineCells` map in `railWithin`, or lower-bound binary
     search in `curvePoint`.
     Workers or deferral would need
     pure layout/buffer boundaries (cityGrid + traffic: 17.64 s upper-bound budget), only on request.
     The [worker boundary study](perf-workers-2026-11-12.md) stopped at Stage 1: production remains
     synchronous and there is no `?workers=0` or worker path. The large phases are mostly pure logic, but a worker
     on the current chain can overlap only the next independent branch. Runtime signal heads (5.56 s) model
     2.4–3.2 s net at 6×, not clearly above 3 s; blocks/cityGrid/streetDetails return 50–73/52/15+ MiB measured
     records that the next stage waits for, and a worker's config + geodata alone retain 85 MiB. The scratch
     tram/rail worker regressed even with an unthrottled worker; page CPU throttling does not throttle a dedicated
     worker. Revisit
     workers only with a compact worker-consumable geodata/config projection or baked layouts, pure layout
     modules returning flat typed-array records, and a multi-stage pipeline measured under worker throttling and a
     process-peak budget. The raw cyclic network is not a cloneable boundary.
  5. **Remaining off-screen instances:** masts, local gas lanterns and members of intersecting chunks still dominate;
     a conservative hierarchy/range approach, only on request, measuring per-pass CPU and buffer
     uploads. Smaller heavy-mesh cells added 52–232 draws for only 0.7–2.6% extra triangle savings and were rejected.
  6. Tree LOD / draw distance for the high tier (low already has its own profile), only on request.
  7. **High-altitude panoramic vistas** were the draw peak (Winogrady `wp5`: 2,039 scene draws on High / 1,584 on Low from
     chunk accumulation across 3–8 km of city). Done: a far-block merge for the 1 km static chunks and per-landmark steel/gold
     batching (−34 % high / −44 % low on WebGPU and WebGL2, merge on/off bit-identical,
     [record](perf-vistas-2026-11-15.md)), then whole-crown tree LOD 2 in 400 m far cells with per-instance
     moves (tree scene draws at wp5 616 → 264, scene draws −23 % High / −7 % Low, WebGPU High renders bit-identical, no flight
     hitch, [record](perf-tree-vistas-2026-11-15.md)), then per-bridge section batching and the outskirts
     borough far merge (wp5 Bridges 138 → 90 draws, Outskirts 97 → 41,
     [record](perf-bridges-outskirts-2026-11-16.md)). Left: 600 m tree cells (150 tree draws at wp5 but
     +20 % shadow triangles at Centrum). The tree level sweep is incremental now (about 4.5 k of 118 k trees visited
     per update, 0.50 → 0.05 ms,
     [record](perf-tree-sweep-2026-11-16.md)).
  [Ranked opportunities](perf-older-devices-2026-11-11.md).

### 22. Roadway vehicle–walker overlaps (only Poznań Główny seed 73 left)

- Roadway vehicle–walker overlaps: Centrum, Jeżyce, Wilda (seed 79, `31c21ea`) and Stare Miasto (seed 131, `cea6e62`)
  are fixed; their history is in [the cleanup record](backlog-history-2026-12-04.md#walker-overlaps-centrum-jeżyce-wilda-and-stare-miasto-fixed).
  Only Poznań Główny seed 73 (18 m bus 207, −1.27 m, a stored bus across the node 161 zebra) remains: a documented
  limit with no retained fix (the only vehicle-side prevention is the rejected 4660 instantaneous admission guard).
  Rejected: the general per-turn connector sweep (718 connectors lengthened, no acceptance gain).
  [Record](walker-roadway-survey-2026-12-03.md),
  [city-wide clearance observations](walker-clearance-residual-2026-12-01.md).
