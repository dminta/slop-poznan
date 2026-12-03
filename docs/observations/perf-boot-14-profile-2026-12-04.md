# Boot profile 14: where the headless world build spends its time after the Dec 3 speedups (2026-12-04)

## Result

On `b5e2e70` (`Size frontage view rasters to the block island instead of its bounding box`, Node v26.14.0,
18 logical cores; load averages 2.05/2.53/3.35 before the five builds and 2.85/2.64/3.35 after), five fresh headless
world builds take **6,608.4 ms median / 6,518.4 ms minimum**, with a **167.8 ms (2.5 %)** run-to-run spread. The five
phases that own the build are `blocks` **1,525.8 ms**, `streetDetails` **1,609.3 ms**, `signalHeads` **1,417.0 ms**,
`cityGrid` **681.7 ms** and `config` **439.3 ms** (medians); together they are **85.8 %** of the total.

A 3-run `node --cpu-prof` pass (6,818.1 ms median total) puts **GC first at 541.7 ms (7.9 %)**, then
`hitsCommitReserve`'s per-part sample loop **222.3 ms**, `pointInPolyIndexed` **218.6 ms**, the `city-config` module top
level **177.0 ms**, `roadClearance` **152.1 ms**, `buildStreetDetails`' open-coded body **136.4 ms**,
`separateCoplanarWalls` **133.8 ms**, the land-raster IIFE **124.9 ms** and `sightBlockedBySupport` **120.6 ms** self.
Per file, `street-details.js` is the clear inclusive leader (**2,815.9 ms**, counting both its build phase and the
signal audit), then `buildings.js` **1,448.5 ms**, `city-config.js` **1,257.1 ms**, `pedestrian-routes.js` **762.0 ms**
and `city-grid.js` **719.7 ms**.

Wall-clock instrumentation in a scratch copy confirms the sampled ranking is roughly right but not exact, and re-checks
the known `separateCoplanarWalls` inflation: **`hitsCommitReserve` 280.8 ms**, **`pointInPolyIndexed` 175.6 ms**,
**`roadClearance` 167.4 ms**, the land raster **153.9 ms**, **`sightBlockedBySupport` 145.8 ms** and
**`separateCoplanarWalls` 115.7 ms** per process (timer-corrected medians of 5 runs). The sampled 133.8 ms for
`separateCoplanarWalls` is still above its 115.7 ms wall time, so its profile share remains inflated.

The three exact (output-hash-identical) next fixes with the largest measured saving potential are
**`buildings.js:hitsCommitReserve` (280.8 ms)**, **`street-details.js:sightBlockedBySupport` (145.8 ms)** and
**`buildings.js:separateCoplanarWalls` (115.7 ms)**. The two biggest predicates, `pointInPolyIndexed` and
`roadClearance`, are already near their per-call floor; the remaining `pointInPolyIndexed` body idea is on the
backlog's "do not retry" list and no exact `roadClearance` candidate was found. The 24 reconstructed build-output
SHA-256 hashes are identical between the clean and the instrumented scratch copy, and
`node --test tests/boot.test.cjs` still passes 4/4.

## Method

- Read `AGENTS.md`, `docs/backlog.md` (item 4, including its "do not retry" list) and
  `docs/observations/perf-boot-13-2026-11-19.md` first.
- `tools/bench-boot-headless.mjs` runs the build (`config` → `blocks` → `cityGrid` → `landUse` →
  `streetDetails` → `traffic` → `tramLayout` → `railLayout` → `signalHeads` → `balconyClearance` → `paint` →
  `tramInfra` → `trams`) through `tests/helpers/module.cjs` with inert Three.js/TSL stand-ins and the seeded
  `Math.random` (4242). Five runs were executed back to back with `--json`; this session started no other work during
  the measurement window.
- `node --cpu-prof` ran the same tool three times into separate directories. A scratch parser summed `samples` weighted
  by `timeDeltas`, took the median self ms per `function|url|line` key across the runs, and separately credited each
  sample to every distinct file on its stack once for the inclusive-per-file table.
- Wall-clock: a scratch copy of `js/` (under the session temp directory, never in the repo) wrapped the selected calls
  in `performance.now()` accumulators, and the stock tool ran it with `--root <scratch root>`; the real `js/`, `tests/`
  and `tools/` were not edited. The timer adds 15.32 ns per timed call in this Node build (measured with an empty
  callee through the same `performance.now` indirection), and every call was timed, so the raw value is
  `body + 15.32 ns × calls`; the table reports both raw and corrected. Five instrumented runs were used; the two
  outliers where a GC landed inside the timed call are visible in the ranges.
- One meta run recorded call counts and input sizes: 16,811,088 `pointInPolyIndexed` calls, 3,298,448
  `roadClearance` calls, 34,391 `hitsCommitReserve` calls (51,761 parts), 940 `sightBlockedBySupport` calls (6,595
  supports, 1 head), 1 `separateCoplanarWalls` call (51,619 items in 2,097 frames) and 1 land-raster call.
- Raw JSON, CPU profiles and scratch scripts remain under
  `/private/var/folders/vh/8_hg605x4b5696y2ytw2fky40000gn/T/opencode/boot14/`; nothing was added to the repo except
  this record.

## Machine and load

```
0:26  up 18 days, 21:18, 2 users, load averages: 2.05 2.53 3.35   (before the five builds)
0:27  up 18 days, 21:19, 2 users, load averages: 2.85 2.64 3.35   (after the five builds)
0:37  up 18 days, 21:29, 2 users, load averages: 3.15 2.96 3.14   (after profiling)
```

Node v26.14.0, 18 logical cores, 48 GiB, macOS on Apple silicon. Same Mac and HEAD as the stale `~6,970 ms` single run
quoted in the task; this five-run median is 6,608.4 ms.

## Headless build timings (5 runs)

Per-run total build time (ms):

| Run | Total | config | blocks | cityGrid | landUse | streetDetails | traffic | railLayout | signalHeads | balcony | paint | tramInfra | trams |
| ---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 6,673.3 | 429.4 | 1,701.8 | 676.7 | 118.0 | 1,550.6 | 135.6 | 311.8 | 1,408.0 | 13.5 | 41.8 | 141.1 | 138.9 |
| 2 | 6,608.4 | 439.3 | 1,527.4 | 681.7 | 120.1 | 1,639.9 | 134.1 | 312.5 | 1,394.4 | 14.1 | 45.5 | 144.2 | 149.1 |
| 3 | 6,518.4 | 422.3 | 1,476.8 | 684.9 | 120.2 | 1,598.2 | 135.0 | 290.1 | 1,417.0 | 13.6 | 42.0 | 145.5 | 166.9 |
| 4 | 6,562.1 | 441.0 | 1,517.4 | 672.8 | 120.7 | 1,609.3 | 136.4 | 264.0 | 1,443.4 | 11.8 | 43.5 | 145.3 | 150.3 |
| 5 | 6,686.2 | 439.3 | 1,525.8 | 700.5 | 122.6 | 1,668.7 | 136.0 | 322.1 | 1,420.3 | 14.9 | 43.2 | 145.0 | 141.8 |

`tramLayout` is 0.0 ms in every run (the street-details build already lays the tram infrastructure); it is omitted
from the run table.

Per-phase median and minimum (ms), sorted by median:

| Phase | Median | Min | Max | Share of median total |
|---|---:|---:|---:|---:|
| streetDetails | 1,609.3 | 1,550.6 | 1,668.7 | 24.4 % |
| blocks | 1,525.8 | 1,476.8 | 1,701.8 | 23.1 % |
| signalHeads | 1,417.0 | 1,394.4 | 1,443.4 | 21.4 % |
| cityGrid | 681.7 | 672.8 | 700.5 | 10.3 % |
| config | 439.3 | 422.3 | 441.0 | 6.6 % |
| railLayout | 311.8 | 264.0 | 322.1 | 4.7 % |
| trams | 149.1 | 138.9 | 166.9 | 2.3 % |
| tramInfra | 145.0 | 141.1 | 145.5 | 2.2 % |
| traffic | 135.6 | 134.1 | 136.4 | 2.1 % |
| landUse | 120.2 | 118.0 | 122.6 | 1.8 % |
| paint | 43.2 | 41.8 | 45.5 | 0.7 % |
| balconyClearance | 13.6 | 11.8 | 14.9 | 0.2 % |
| **total** | **6,608.4** | **6,518.4** | **6,686.2** | **≈100 %** |

## Ranked sampled profile (Node `--cpu-prof`, 3 runs, median, `timeDeltas`-weighted)

Profile totals: **6,818.1 ms** (runs 6,818.1 / 6,742.4 / 6,830.7). GC self: **541.7 ms** (runs 541.7 / 561.9 / 487.7,
**7.9 %** of the profile). `(native)`, `(program)`, the `main` wrapper of the bench tool and Node module-loader frames
are excluded from the table; the bench's own `main` was 119.0 ms self.

Top 25 application functions/call sites by self time (ms, median of the three runs):

| Function / call site | File | Self (ms) |
|---|---|---:|
| `hitsCommitReserve` per-part sample loop (`(anon)` in the profile) | `buildings.js` | 222.3 |
| `pointInPolyIndexed` | `city-config.js` | 218.6 |
| module top level (`(anon)`) | `city-config.js` | 177.0 |
| `roadClearance` | `city-config.js` | 152.1 |
| `buildStreetDetails` open-coded body | `street-details.js` | 136.4 |
| `separateCoplanarWalls` | `buildings.js` | 133.8 |
| land raster IIFE (`(anon)`) | `city-config.js` | 124.9 |
| `sightBlockedBySupport` | `street-details.js` | 120.6 |
| `buildCityGrid` open-coded body | `city-grid.js` | 114.0 |
| `isBlockAt` | `city-config.js` | 113.2 |
| `auditRuntimeSignalHeads` open-coded body | `street-details.js` | 101.2 |
| `laneClear` | `pedestrian-routes.js` | 96.7 |
| `file` (signal-audit grid filing) | `street-details.js` | 95.9 |
| `createFootprintIndex` query closure (`(anon)`, called from `blockedOnStreet`) | `road-network.js` | 80.1 |
| `blockAt` | `city-config.js` | 76.0 |
| `buildCityBlocks` open-coded body | `buildings.js` | 71.7 |
| `outlineDist` | `buildings.js` | 70.3 |
| `buildRoadNetwork` open-coded body | `road-network.js` | 69.8 |
| `blockReserves` frame map (`(anon)`) | `buildings.js` | 69.6 |
| `isClearOfWalls` | `city-config.js` | 61.2 |
| `addRuntimeSignalHeads` open-coded body | `street-details.js` | 59.6 |
| `parkCollider` | `street-details.js` | 55.0 |
| `outlineBounds` | `buildings.js` | 53.8 |
| `clear` | `pedestrian-routes.js` | 51.5 |
| `railWithin` | `city-grid.js` | 44.6 |

Top 10 files by inclusive time (ms, median of the three runs). Inclusive credits each file once for every sample
that has it anywhere on the stack, so the rows overlap and add up to more than the profile total:

| File | Inclusive (ms) |
|---|---:|
| `street-details.js` | 2,815.9 |
| `buildings.js` | 1,448.5 |
| `city-config.js` | 1,257.1 |
| `pedestrian-routes.js` | 762.0 |
| `city-grid.js` | 719.7 |
| `road-network.js` | 563.9 |
| `tram-infra.js` | 530.6 |
| `trams.js` | 127.5 |
| `traffic.js` | 124.5 |
| `landuse.js` | 94.7 |

`street-details.js`'s inclusive total is larger than its 1,609.3 ms `streetDetails` phase because the same module also
owns `auditRuntimeSignalHeads` inside the 1,417.0 ms `signalHeads` phase.

## Wall-clock instrumentation (scratch copy of `js/`, 5 runs)

Each row times the named call in the scratch copy with `performance.now()` on every invocation; the raw median still
contains the timer's 15.32 ns per call, which is subtracted in the last column. These six cover the five largest
non-GC functions/call sites that can be bracketed without timing a whole phase (`hitsCommitReserve`,
`pointInPolyIndexed`, `roadClearance`, `separateCoplanarWalls` and the land-raster IIFE) plus
`sightBlockedBySupport` as the next named function, which the task's context flags. `pointInPolyIndexed` and
`roadClearance` are called so often that the timer is a large share of their raw value.

| Call site | File | Calls / process | Raw median (ms) | Raw range (ms) | Timer-corrected (ms) | `--cpu-prof` self (ms) |
|---|---|---:|---:|---:|---:|---:|
| `hitsCommitReserve` | `buildings.js` | 34,391 | 281.3 | 277.9–290.2 | **280.8** | 222.3 |
| `pointInPolyIndexed` | `city-config.js` | 16,811,088 | 433.2 | 430.0–442.8 | **175.6** | 218.6 |
| `roadClearance` | `city-config.js` | 3,298,448 | 217.9 | 213.5–300.4 | **167.4** | 152.1 |
| land raster IIFE | `city-config.js` | 1 | 153.9 | 146.3–159.4 | **153.9** | 124.9 |
| `sightBlockedBySupport` | `street-details.js` | 940 | 145.8 | 139.9–150.5 | **145.8** | 120.6 |
| `separateCoplanarWalls` | `buildings.js` | 1 | 115.7 | 94.8–241.3 | **115.7** | 133.8 |

The raw ranges show two GC outliers (300.4 ms on `roadClearance`, 241.3 ms on `separateCoplanarWalls`); the medians
are stable. Instrumented builds took 7,032–7,410 ms (median 7,117.5 ms) against 6,518–6,686 ms clean, i.e. **+509 ms
(+7.7 %)** for the counters, the per-call timers and the extra allocation; the clean build is the number to quote.

Input sizes from the meta run:

- `hitsCommitReserve`: **19** commit landmark reserves; **51,761** parts over 34,391 calls (1.5 parts/call). Each part
  currently transforms up to 9 samples to world space for each reserve, i.e. roughly **8.8 M** `toWorld` results per
  build, with a linear `inPts` ring scan whenever a sample lands in a reserve's AABB.
- `sightBlockedBySupport`: **6,595** tram poles and rail masts, 2 lane offsets × 2 backs and 1 head per call, i.e.
  roughly **24.8 M** point-to-segment distance tests across the 940 calls.
- `separateCoplanarWalls`: **51,619** boxes in **2,097** rotation frames; up to 12 `map`+`sort` sweeps per frame.
- `pointInPolyIndexed`: 16.8 M calls spread over many call paths (the largest single path, `yardFitsBlock` →
  `insideCurbIsland`, is only 13 % of its self time), so call-count reduction needs a city-wide design, not one caller.

## Candidate ranking and next fixes

Ranked by measured wall-clock time, with the exact (output-hash-identical) change that is still available and the
backlog's "do not retry" verdict:

| Rank | Measured (ms) | Exact change | "Do not retry" status |
|---:|---:|---|---|
| 1 | 280.8 | `buildings.js:hitsCommitReserve`: transform each part's 4 corners once per call into a world AABB and reject each of the 19 reserve rings by AABB before the 9-sample loop; index each reserve ring with the same z-slot/edge formula as `pointInPolyIndexed` instead of the linear `inPts`. Both changes are pre-rejects on the same predicate. | Not rejected. The rejected `createFootprintIndex` union bbox was a different index and a different call pattern; this one removes ~8.8 M transforms, so measure it, do not infer it from sample counts. |
| 2 | 175.6 | `city-config.js:pointInPolyIndexed`: no body change left that is provably identical; the function already has the AABB, slot and baked x-span pre-rejects. Any gain must cut the 16.8 M calls at its many callers. | Body ideas are rejected (`per-edge x-range branches in pointInPolyIndexed`). |
| 3 | 167.4 | `city-config.js:roadClearance`: body already uses the flat `GUIDE_FLAT`, first-segment split and bbox-first rejection; no exact lever found. | Not on the list. The rejected 12 m `laneGrid` cells are a different index (`tram-infra`), so they neither help nor block this. |
| 4 | 153.9 | `city-config.js` land raster IIFE: one-shot fill + chamfer over 19.3 M cells; the near-water block skip and typed-array paths are already in. No exact lever found. | Not on the list; no candidate proposed. |
| 5 | 145.8 | `street-details.js:sightBlockedBySupport`: reuse the existing 8 m `supportCells` grid for the 6,595 supports instead of scanning them all; query the cells overlapped by the segment's AABB expanded by 0.35 m and keep the same `t ∈ (0.01, 0.98)` / `Math.hypot < 0.35` test on those candidates. A support more than 0.35 m outside the segment's AABB cannot pass, so the result is identical. | Not rejected (the existing grid already serves `supportClear` in the same function). |
| 6 | 115.7 | `buildings.js:separateCoplanarWalls`: remove the per-sweep `{ e, f }` object allocation with parallel arrays and an index sort that keeps the same comparator order and the stable tie order (the pull choice depends on sorted order). Grouping stays on the same `toFixed(6)` key. | Not rejected. Sampled self (133.8 ms) still overstates it, so wall-clock must confirm any change. |

### Ranked "next fix" list

1. **`buildings.js:hitsCommitReserve`** — 280.8 ms measured. Hoist the part world AABB out of the 19-reserve loop and
   index the reserve rings. Largest single saving, and most of it is redundant transforms rather than the polygon test.
2. **`street-details.js:sightBlockedBySupport`** — 145.8 ms measured. Reuse the `supportCells` 8 m grid; this is a
   small, local change with a clear 24.8 M → few-hundred-thousand candidate reduction.
3. **`buildings.js:separateCoplanarWalls`** — 115.7 ms measured. Replace the 12 allocating sorts per frame with
   allocation-free index sorts; confirm by wall clock, not by the inflated sample count.

No exact change is proposed for `pointInPolyIndexed` (175.6 ms), `roadClearance` (167.4 ms) or the land raster
(153.9 ms): their hot loops are already at the floor reached by earlier passes, and the remaining
`pointInPolyIndexed` body idea is on the "do not retry" list.

## Equivalence and verification

- 24/24 headless build hashes match between the clean repo and the instrumented scratch copy (0 mismatches:
  `blocks.*`, `grid.*`, `street.*`, `network.final`, `crosswalks`, `pedestrian.links`, `tramLayout`, `railLayout`,
  `paint`, `tramInfra.*`, `tram.graph`), so the instrumentation did not change the build output.
- `node --test tests/boot.test.cjs`: **4/4 pass** (0 fail, 0 skipped).
- `git status` is clean; the only new file is this record.

## Rerun commands

```sh
TMP=${TMPDIR:-/tmp}
# 5 headless builds
for i in 1 2 3 4 5; do
  node tools/bench-boot-headless.mjs --json "$TMP/boot14/run$i.json"
done

# 3 CPU profiles
for i in 1 2 3; do
  node --cpu-prof --cpu-prof-dir="$TMP/boot14/prof/run$i" tools/bench-boot-headless.mjs
done

# hashes (clean vs instrumented scratch copy)
node tools/bench-boot-headless.mjs --hashes --json "$TMP/boot14/hashes-clean.json"
node "$TMP/boot14/bench.mjs" --root "$TMP/boot14" --hashes --json "$TMP/boot14/hashes-scratch.json"

node --test tests/boot.test.cjs
```

The wall-clock step is a scratch copy of `js/` with `performance.now()` accumulators around the six calls above and a
`__perf` sink in the bench's vm globals; it was run five times with `--root <scratch root>` and is not part of the
repo.
