# Demand-crossing audit coverage reconciliation — 2026-12-02

On `48ff03a` (`js/` identical to `de5f564`, the tree of the [2026-12-01 browser pass](demand-crossings-2026-12-01.md)).
The [2026-11-30 browser check](browser-checks-2026-11-30.md) counted **26** demand-crossing nodes in the browser and
reported the headless audit at **23** ("ids a few lower, four browser ids without counterpart, one audit node with none
in the browser"). Reconciled: the 23 was the audit's list from its birth tree `9798737` (2026-11-15,
[the original audit record](demand-crossings-2026-11-15.md)), not a same-commit measurement; the genuine fixture gap was
the audit's **bare** benchmark world, which cannot lay node 4178's zebra because a signal pole survives on its landing
only without the city grid. `tools/audit-demand-crossings.mjs` now builds the **furnished** world by default
(`buildWorld({ furnished: true })`); its `--benchmark` flag keeps the bare fixture for traffic acceptance, where
historical refs ignore the unknown flag and so audit the same world on both sides. The default audit lists **26/26
browser nodes** — same ids, coordinates within the records' 0.1 m
rounding, matching durations wherever the browser records report them. No game code changed.

## 1. Why the recorded comparison mismatched

Two separate effects, both reproduced in scratch worktrees:

**A stale list.** The 2026-11-30 observation compared its fresh browser 26-list against the audit's recorded 23-node
table from 2026-11-15. `git worktree add --detach <tmp> 9798737` and enumerating
`n.signal && n.signalTiming.pedestrian` over `buildWorld({ furnished: false })` there reproduces that table exactly:
23 nodes, ids `565 1010 1561 1612 1662 1826 2342 2402 2634 2719 3150 3158 3271 3282 3436 5102 5287 5326 5454 7021
7235 7548` plus `139` — "a few lower" than the browser's, node `2342` at `(1979.9, 2611.7)` is the observation's
"(1980, 2612)", and `194`, `1629`, `2310`, `4178` are exactly the four browser ids with no counterpart. That tree's
graph had **8002 nodes / 13187 edges**.

**The ids shifted with the graph, not the fixture.** Node ids are sequential over the post-filter node array
(`js/road-network.js`, `nodes.forEach((n, i) => (n.id = i))`), so the 27-node growth to the browser-check tree
(`6edc6b3`: 8029 nodes / 13247 edges) shifted many ids; `2634 -> 2654` is +20. The pruned-roads restorations in between
also re-added the third arm of the `(1980, 2612)` junction: on every tree since, that site is a regular 3-arm signal
(node 2359 at HEAD), so the audit-only demand node correctly disappeared. Re-running the same bare enumeration **on
`6edc6b3` itself** already gives **25 nodes whose ids and coordinates match the browser's** — the "23 with lower ids"
reading was an artefact of comparing across trees, and `194`, `1629` and `2310` exist bare on that tree too.

## 2. The real gap: the bare fixture cannot build node 4178's crossing

The one browser node the bare world still lacks at HEAD is `4178` (`(3926.2, -127.6)`), and the chain is measured:

1. The bare street-details build (no city grid) keeps the site's **fifth signal pole**, footprint box
   `3931.22..3931.52 x, -123.34..-123.04 z` (`kind: 'signal'`), standing on the **east landing** of the node's zebra;
   the furnished build drops it — 5 signal footprints within 15 m of the site bare, **4** furnished (36,085 vs 35,195
   street footprints overall).
2. `buildRoadNetwork`'s `walkable` therefore returns false at the landing: the zebra walk
   `(3921.89, -120.83) -> (3932.7, -122.9)` fails `clear()` in `pedestrian-routes.js`'s `crosswalkOf` (instrumented
   rejection `walk-blocked`; `network.walkable` false exactly at the two samples touching the pole box, true along the
   whole walk in the furnished world). Arm side 0 fails earlier (`no-landing`) in both worlds.
3. No crosswalk is laid, so `traffic.js configureSignals()` calls `configurePedestrianSignal(n, false)`: the plan is
   disabled and `n.signal = false` — `getDemandNodes` never lists the node. Furnished, the zebra exists
   (`len 11.0`, duration `19.8 s`, landings on blocks 611 and 587).

This is the documented bare-world caveat (`docs/testing.md`, the traffic benchmark section: "a carriageway that a park
footprint or sidewalk rectangle prunes in the browser exists in it") biting a *crosswalk landing* instead of a
carriageway. The bare demand-node set has drifted before (22 at the Phase 16 snapshot, 23 at the audit's birth, 25 at
HEAD), so bare/browser parity was never structural.

## 3. Fix and verification

`tools/audit-demand-crossings.mjs` now builds the furnished world by default — the same fixture
`tools/audit-ped-roadway.mjs` uses, the city grid's sidewalks/footprints reaching the road network as `main.js` passes
them — while `--benchmark` restores the bare benchmark fixture (and `BENCH_FURNISHED=1` selects furnished even there).
Verification on `48ff03a`:

- `node tools/audit-demand-crossings.mjs --seeds 4242 --minutes 0.3` lists **26 nodes** matching the browser list id
  for id: `139 194 569 1015 1566 1617 1629 1667 1831 2310 2420 2654 2739 3171 3179 3292 3303 3457 4178 5123 5311
  5350 5478 7047 7261 7575`; `unvisitedNodes 0`, 26 requests, 25 phases served (one pending at the 18 s batch end), 0
  starved, 0 road-green entries, 0 clearance/green/delay failures. Coordinates agree with the two browser records to
  within their 0.1 m rounding (largest `|dx|+|dz|` 0.10 m).
- Plan durations match the browser-pass records exactly: `194`, `569`, `4178` at `19.8 s` and `2310` at `26.8 s`
  ([2026-12-01](demand-crossings-2026-12-01.md)); `2654` 26.6, `3292` 23.35, `3457` 20.55, `3171` 22.85, `139` 28.1,
  `2739` 26.35, `2420` 22.85, `5123` 26.37, `1629` 25.4 ([2026-11-30](browser-checks-2026-11-30.md)).
- `node --test tests/demand-crossings.test.mjs` passes on the furnished world (seed 5, 1.5 min, nodes `2654`, `139`,
  `1667`, `4178`; 31 s wall): 4 nodes, 0 unvisited, at least one phase served per site and observed latency within 26 s, 0 walkers on road green, 0
  starved.
- `node tools/audit-demand-crossings.mjs --benchmark --seeds 4242 --minutes 0.3` lists the bare fixture's **25 nodes**
  (the browser set minus `4178`, same ids/coordinates, 24 phases served in the short window), so the acceptance path
  reproduces the historical bare counts.

The full-default run (seeds `4242,77`, 5 min per batch, 15 fps) on the furnished world: **26 demand nodes, 0
unvisited, 386 requests, 362 phases served** (the rest pending at batch ends), **0 starved, 0 walkers entering on
road green**, 0 clearance / road-green / request-delay failures, request-to-WALK latency at most `25 s` at every node
(the 20 s spacing plus the 5 s to WALK). `maxCurbWait` is 33–50 s at most sites; `1015` reaches `121.1 s` and `4178`
`66.1 s` with `starved 0` — the documented `mayCross` hold while queued vehicles occupy `n.crossing[side]`, always with
a request pending. The `18` roadway-during-green events all sit at node `1629` with `enteredOnGreen 0`: walkers held
mid-crossing and still on the roadway when the road green returned, the straggler semantics the regression test
comment describes — no walker is ever released on the green. `4178` itself is served normally: 16 requests, 16 phases,
latency `7.07/25/25`, `89` visitors.

## 4. Residual limits and how to re-verify

- The furnished headless world still omits landmark, bridge and outskirts colliders
  (`tools/bench-world.mjs`: "less the buildings... landmark, bridge and outskirts colliders stay omitted"), so its
  equality with the browser node set is empirical, not guaranteed. It is exact on this tree; any future furniture,
  landuse or signal change can shift ids or flip a site's arm count again — in **both** worlds.
- Node ids are tree-dependent (the `2634 -> 2654` shift above). The audit pins nothing by id except through `--only`;
  `tests/demand-crossings.test.mjs` selects `2654, 139, 1667, 4178` and will need those ids updated if the graph shifts
  again.
- `tools/accept-traffic.mjs --demand` passes `--benchmark` so both trees use the benchmark fixture (bare by
  default). Set `BENCH_FURNISHED=1` to opt into furnished benchmarks. Furnished runs have separate cache entries.
- To re-verify against the browser after a world change: run the audit with a short window
  (`node tools/audit-demand-crossings.mjs --seeds 4242 --minutes 0.3`) and compare the id/x/z table with the browser's
  `n.signalTiming.pedestrian` node list read from the page console (the method of the 2026-11-30 pass). The bare-vs-
  furnished enumeration used here is a scratch script (`buildWorld` from `tools/bench-world.mjs`, filter
  `n.signal && n.signalTiming?.pedestrian`, print `id, x, z, sideCount, duration`), kept untracked in `.agent-task/`.
