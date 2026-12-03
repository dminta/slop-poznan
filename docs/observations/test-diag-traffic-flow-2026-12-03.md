# Where `tests/traffic-flow.test.mjs` spends its 102 s CPU — 2026-12-03

Diagnosis only; no `js/`, `tools/`, `tests/` or `css/` file was changed. Context:
[`test-times-2026-12-03.md`](test-times-2026-12-03.md) measured this file at 74.81 s wall, 102.06 s CPU, 1,666 MB
peak RSS and 3 passing tests — 11.3 % of the suite's 905.55 s CPU. This record re-runs the three tests alone, profiles
the file and the three headless tools it spawns, and measures the world build and the simulation loops separately.

Node 26.14.0 on macOS (darwin). **The machine was busy with other agents, so wall seconds are inflated; CPU seconds
(`user` + `sys` from `/usr/bin/time -l`) are the comparable number.** Every number below is one run unless stated.

## Summary

| | CPU s | of file | wall s | max RSS MB |
| --- | ---: | ---: | ---: | ---: |
| Test 1 — seed 1, Jeżyce + Centrum, 5 min | 49.54 | 50.5 % | 36.87 | 1,689 |
| Test 2 — seed 4242, Jeżyce, 3 min | 22.35 | 22.8 % | 15.90 | 1,467 |
| Test 3 — seed 4242, Jeżyce, 5 min overlap audit | 26.25 | 26.7 % | 19.50 | 1,262 |
| **sum / peak** | **98.14** | **100 %** | **72.27** | **1,689** |

Split of those 98.14 CPU s, measured by wrapping `buildWorld()` and the update loop in a copy of each tool's loop
(scratch harness in `.agent-task/`): **world build 50.33 s (51.3 %), simulation 44.07 s (44.9 %), process start and
reporting 3.74 s (3.8 %)**. In main-thread wall terms the profile below gives build 45.0 %, simulation 49.3 %, other
5.7 % — the build has more background GC/compilation CPU per wall second than the simulation does.

The file builds the world **four times** and simulates **1,080 district-seconds** (16,200 frames at 15 fps). The two seed-4242
Jeżyce runs are the same simulation: test 2's 3 minutes are the first 180 s of test 3's 5 minutes, bit for bit.

## 1. The three tests

All three only spawn a tool with `spawnSync` and assert on its JSON/text output; no simulation runs in the test process.

**Test 1 — `traffic flows at Jeżyce and Centrum: bounded seeded cycles, nobody held over 2 minutes`**
Runs `tools/bench-traffic.mjs --minutes 5 --seed 1 --only jezyce,centrum --json <tmp>` (default 15 fps, tram seed
1922). Two districts × 300 s = 600 district-seconds, two worlds built inside the one bench process, one seeded spawn
per district (`Math.random` is reset to seed 1 before each). Asserts the child exits 0; `districts.length === 2`; and
per district `deadlocks === 0`, `switchHeld60 === 0`, `longestHeld < 120`, `stoppedPct < 40`, `meanKmh > 12`.
Measured this run: Jeżyce 14.3 km/h, 33.3 % stopped, longest hold 57 s; Centrum 15.5 km/h, 29.6 % stopped, 48 s; no
deadlocks, no switch hold.
CPU 49.54 s (user 49.08, sys 0.46), wall 36.87 s, RSS 1,689 MB.

**Test 2 — `seed 4242 Jeżyce keeps its known pedestrian box cycle bounded`**
Runs `bench-traffic.mjs --minutes 3 --seed 4242 --only jezyce --json <tmp>`: 180 district-seconds at 15 fps (default),
one world. Asserts exit 0, `deadlocks <= 1`, `longestHeld < 130`, `held120 <= 1`, `meanKmh > 12`. Measured: 15.8 km/h,
28.5 % stopped, longest hold 83 s, 0 deadlocks, 0 held over 120 s.
CPU 22.35 s (22.04 + 0.31), wall 15.90 s, RSS 1,467 MB.

**Test 3 — `Jeżyce traffic does not rear-end the trams it shares a lane with`**
Runs `tools/audit-tram-overlaps.mjs --minutes 5 --fps 15 --seed 4242 --only jezyce`: 300 district-seconds, one world,
the same update order and the same seeded LCG as the bench. Each frame it tests every car/bus body rectangle against
every active tram section after a 20 s warmup. Asserts exit 0, `rows.length === 1`, `overlapPairs <= 11`. Measured this
run: 2 overlapping pairs in 144 pair-frames.
CPU 26.25 s (25.96 + 0.29), wall 19.50 s, RSS 1,262 MB.

Commands (one test at a time, so the CPU figure belongs to that test):

```
nice -n 15 /usr/bin/time -l node --test --test-name-pattern="traffic flows at" tests/traffic-flow.test.mjs
nice -n 15 /usr/bin/time -l node --test --test-name-pattern="seed 4242 Jeżyce keeps" tests/traffic-flow.test.mjs
nice -n 15 /usr/bin/time -l node --test --test-name-pattern="does not rear-end" tests/traffic-flow.test.mjs
```

## 2. Profile

`node --cpu-prof --test` on the file profiles only the `node --test` parent: 51,447 of its 51,455 samples are in
`spawnSync` at `node:internal/child_process` (it just waits for the test-file child, which waits for the tool child).
To get the real work, the three tool processes were profiled directly with the exact arguments each test uses
(`--cpu-prof --cpu-prof-dir=.agent-task/prof`), and the three profiles were unioned; their weighted totals sum to
75.99 s, matching the 76.32 s those three runs took. Self time is weighted by `timeDeltas` (the Chrome DevTools
definition). The profile samples the JS thread; `/usr/bin/time` CPU also counts V8's background GC/compile threads and
profiling overhead, which accounts for most of the gap between the file's 98.14 CPU s and this 76 s of JS-thread wall.

Top 10 by self time, union of the three tool runs (98,347 samples, 75.99 s weighted):

| # | Function | File | self s | share |
| ---: | --- | --- | ---: | ---: |
| 1 | `drive` | `trams.js` | 9.26 | 12.2 % |
| 2 | `obstacleGap` | `trams.js` | 5.97 | 7.9 % |
| 3 | `walk` | `traffic.js` | 3.73 | 4.9 % |
| 4 | `update` | `trams.js` | 2.54 | 3.3 % |
| 5 | `update` | `traffic.js` | 2.17 | 2.9 % |
| 6 | garbage collector | (V8) | 1.67 | 2.2 % |
| 7 | footprint-index fill (anonymous) | `road-network.js` | 1.41 | 1.9 % |
| 8 | `renderCar` | `traffic.js` | 1.36 | 1.8 % |
| 9 | `sweep` | `trams.js` | 1.01 | 1.3 % |
| 10 | program (non-JS) | (V8) | 0.83 | 1.1 % |

The top 10 are 39.4 % of the weighted samples; the rest is a long tail of many build helpers. Within the simulation
phase, `trams.js` is 52.1 % of self time and `traffic.js` 44.1 % (`bench-world.mjs` 1.5 %, `city-config.js` 1.0 %).
Tram driving — `drive`, `obstacleGap`, `sweep` and `trams.update` — is 18.8 s, 24.7 % of the whole union: the tram
system, not the cars, is the single biggest simulation cost.

World build vs simulation, per tool run (main-thread wall from the profiles, matching the harness timings in §3):

| Run | build | simulation | other |
| --- | ---: | ---: | ---: |
| Test 1 bench (2 worlds, 600 s) | 16.02 s (41.1 %) | 21.00 s (53.9 %) | 1.78 s (4.6 %) |
| Test 2 bench (1 world, 180 s) | 8.99 s (54.5 %) | 6.36 s (38.5 %) | 1.10 s (6.7 %) |
| Test 3 audit (1 world, 300 s) | 9.17 s (44.6 %) | 10.13 s (49.3 %) | 1.25 s (6.1 %) |
| union | 34.18 s (45.0 %) | 37.49 s (49.3 %) | 4.13 s (5.7 %) |

A separate harness timed `buildWorld()` and the update loop with `process.cpuUsage()` (all threads; its totals line up
with the 98.14 s): first build in a process 13.4 / 13.3 / 13.6 CPU s for tests 1/2/3 (8.85–8.94 s wall), second build in
test 1's process 10.11 CPU s (6.81 s wall), and simulations 12.02 + 12.45 CPU s (test 1), 7.77 s (test 2), 11.83 s
(test 3). The simulated-time cost is about **41 ms CPU per simulated second** (2.7 ms per frame at 15 fps).

## 3. Answers

### (a) How many times is the world built, and could the builds be shared inside the file?

**Four times.** Test 1's single bench process builds one world per district (2), test 2 builds one, test 3 builds one.
That is 50.33 CPU s, just over half the file. `bench-world.mjs` already caches what it can per process — the 51,626
building colliders from `buildCityBlocks` (~2.1 s wall) and the pedestrian-route module — so test 1's second build is
about 25 % cheaper than the first (10.1 vs 13.4 CPU s; 6.8 vs 8.9 s wall).

As the file stands the builds cannot be shared, for two structural reasons:

- each test spawns a fresh tool process with `spawnSync` (and `node --test` already runs the file in its own child), so
  nothing is shared across tests but the OS page cache;
- each district calls `buildWorld()` itself (`runDistrict` in the bench, the district loop in the audit). The world is
  re-built to give every seeded district run an identical, fresh spawn; the traffic/tram systems keep their state, and
  there is no reset/re-instantiation API to reuse one world for the next district.

Two builds are genuinely the same, though: test 2 and test 3 build the identical seed-4242 Jeżyce world with the same
`buildWorld({})` options and run the same update order. Sharing them means running that scenario once in one process,
which is the change in (c).

Inside test 1's process, sharing the static half of the world (road network, street details, building colliders, tram
infrastructure) between Jeżyce and Centrum would save most of the second build's 10 CPU s, but it needs a tool feature
that builds the static world once and creates a fresh traffic/tram system per district. That is not a test-only change,
and it would have to preserve the seeded spawn state exactly.

### (b) Are simulated minutes/seeds redundant between the 3 tests?

**Yes for test 2 and test 3; no elsewhere.** Test 2 is `seed 4242, Jeżyce, 180 s, 15 fps`; test 3 is
`seed 4242, Jeżyce, 300 s, 15 fps`. Both seed `Math.random` with the same LCG, call `buildWorld({})` with the same
defaults, and call `trams.update(...)` then `traffic.update(...)` with `dt = 1/15`, the same player and the same camera
centre `(-2056, -391)` (the bench passes `{ x, z }`, the audit its district object `{ key, x, z }`; the extra `key` is
not read by the simulation). Test 2's 180 s are therefore the first 180 s of test 3's run, bit for bit. Verified by
hashing every vehicle's and tram's `(x, z, yaw, s, speed, waitReason, conn)` / `(x, z, speed, waitReason, u)` after
180 s in both call shapes: both prints gave `44d7fc13b62dbe092b8c5ee2a83037650d9da05ba654a0a3f69fc3fce2de0d36`.
That makes 60 % of test 3's simulation and a whole 13.3 CPU s world build redundant — 22.35 s, 22.8 % of the file.
(The overlap audit's per-frame contact test only reads simulation state, so it does not change the trajectory.)

Nothing else repeats: test 1 is seed 1 (not 4242), and Centrum appears only there, so its 600 district-seconds are
unique. Its two districts do spawn from the same seeded world, but the camera-centred spawn/culling diverges them
quickly: hashing vehicle and tram state after 15 s already gives different states for the Jeżyce and Centrum focuses
(`3d9202c5…` vs `83d1e902…`). The two seed-1 simulations are not duplicates of each other or of seed 4242.

### (c) The smallest change that would cut CPU without removing an assertion

**Run the seed-4242 Jeżyce scenario once instead of twice.** Have one of the two tools report the other's counters —
the cheapest is to make `tools/bench-traffic.mjs` print the car–tram first-contact count that
`audit-tram-overlaps.mjs` already computes (its frame loop is the same loop), or symmetrically make the audit report
the bench row — and replace tests 2 and 3 with a single 5-minute spawn whose output feeds both sets of assertions
(test 2's bounds can be evaluated on the first 180 s window so its recorded values stay comparable). No assertion is
removed: same seed, district, fps, update order and warmup; the flow bounds, the `held120`/deadlock/mean-speed bounds
and the `overlapPairs <= 11` bound all stay.

Test 2's bounds cannot simply reuse the 5-minute output: the bench accumulators cover the whole run, and the test file notes
that seed 4242 hits a pedestrian gridlock by minute five. The merged run therefore needs a new snapshot of the counters at
t = 180 s (a new option or print, not a rewording), against which test 2's bounds are evaluated.

That deletes test 2's entire child process: one world build (13.3 CPU s), 180 s of duplicate simulation (7.8 CPU s)
and ~1.3 s of startup, about **22.4 CPU s, 22.8 % of the file** (98.1 → ~76 s) minus the merged run's other-tool
counter (the contact test or the once-a-second sampling, ~1–2 s), with a few dozen changed lines in one tool plus the
test. It is the only redundant work in the file: the remaining ~76 s is test 1's two unique seeded
districts (49.5 s, of which ~23.5 s is the two builds) plus test 3's five-minute run (26.3 s, including its 13.6 s
build and the 120 s of simulation beyond test 2's window).

Do **not** reach for the obvious-looking build costs first: `separateCoplanarWalls` inside `buildCityBlocks` shows up
as 31 % of raw samples, but instrumenting its single call site in a scratch copy of `buildings.js` measured it at
0.21 s per process (~0.8 s of the file); the unweighted sample count is distorted by sampling bursts during that tight
loop. The dominant real build costs are spread across `road-network.js` (footprint index, curves, component search),
`street-details.js`, `tram-infra.js`, `pedestrian-routes.js` and the traffic/tram system construction, all of which are
paid once per process and would each be a larger change to remove.

## Notes for reproducing

- The `--cpu-prof` profiles are in `.agent-task/prof/`; the harness scripts that produced the build/simulation split,
  the prefix hash and the instrumented `separateCoplanarWalls` timing are in `.agent-task/` (`time-world.mjs`,
  `time-phases.mjs`, `prefix-check.mjs`, `time-build.mjs`, `analyze.mjs`, `union.mjs`).
- Profiling the whole file with `--cpu-prof` alone is misleading: it profiles the test-runner parent, which is idle in
  `spawnSync`. Either profile the three tools directly or export `NODE_OPTIONS="--cpu-prof --cpu-prof-dir=..."` so it
  reaches the spawned processes.
- The audit reports 2 overlapping pairs on the current tree (assertion bound 11, docs say the tree settled at 5), so
  the overlap assertion has ample slack for the merge in (c).
