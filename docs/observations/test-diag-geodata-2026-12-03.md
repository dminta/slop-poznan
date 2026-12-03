# Where `tests/geodata.test.mjs` spends its 43 s CPU / 2.2 GB — 2026-12-03

Diagnosis only; no `js/`, `tools/`, `tests/` or `css/` file was changed. Context:
[`test-times-2026-12-03.md`](test-times-2026-12-03.md) measured this file at 35.75 s wall, 42.80 s CPU and
2,232 MB peak RSS for its single test — 4.7 % of the suite's 905.55 s CPU. This record re-runs the test alone,
profiles the build child it spawns, and measures every build module separately.

Node 26.14.0 on macOS (darwin). **The machine was busy with other agents, so wall seconds move by a few percent
between runs; CPU seconds (`user` + `sys` from `/usr/bin/time -l`) are the comparable number.** Every number below is
one run unless stated.

## Summary

| | CPU s | of file | wall s | max RSS |
| --- | ---: | ---: | ---: | ---: |
| Whole file, `node --test tests/geodata.test.mjs` | 43.70 | 100 % | 36.59 | 2,110 MiB |
| — test process itself (setup, compare, import, 95 assertion sites) | ≈ 0.3 | 0.7 % | 0.23 | — |
| — the `tools/build-poznan.mjs` child it spawns | ≈ 43.4–45.0 | ≈ 99 % | 37.0–38.2 | 2.1–2.3 GiB |

The file runs the build **once**, in one child process, and that child is the whole cost. Inside the build the CPU
splits almost entirely between two import-time raster passes:

| Phase (module) | CPU s | of build | wall s | what it is |
| --- | ---: | ---: | ---: | --- |
| Blocks and frontage frames (`poz-blocks.mjs`) | 24.63 | 55.6 % | 22.06 | 1 m block raster, island labelling, lot rects, turned frontage frames |
| Landuse patches (`poz-landuse.mjs`) | 13.53 | 30.6 % | 10.62 | 11 per-class masks, opened and traced on the 2 m raster |
| Water and land (`poz-water.mjs`) | 3.07 | 6.9 % | 2.64 | land raster, water burn-in, land components |
| Buildings and industry (`poz-buildings.mjs`) | 1.61 | 3.6 % | 1.29 | OSM footprints on the block raster, programmes, anchors, objects, fallback lots |
| Roads (`poz-roads.mjs`) | 0.38 | 0.9 % | 0.22 | ways split into pieces, plazas, rail, tram routes |
| Piotrowo (`.mjs`) | 0.30 | 0.7 % | 0.15 | campus masses and grounds |
| Canopies (`.mjs`) | 0.21 | 0.5 % | 0.12 | `building=roof` rectangles and posts |
| Trees (`.mjs`) | 0.19 | 0.4 % | 0.06 | `natural=tree` projection and dedupe |
| Parks/landmarks (`poz-extra.mjs`) | 0.09 | 0.2 % | 0.06 | park coverage, landmark sites, labels |
| Build body (`build-poznan.mjs`): water labels, road graph, `GEO`, `JSON.stringify`, write, per-key log | 0.18 | 0.4 % | 0.13 | writing is 25 ms + 2 ms; the per-key KB log is 9 ms |
| **sum** | **44.19** | **100 %** | **37.35** (plus 0.1 s startup) | |

By the categories in the task: **raster work is 96 %** (blocks 56 %, landuse 31 %, water 7 %, buildings 4 %),
**roads 0.9 %**, **trees 0.4 %**, **writing 0.4 %**. There is no separate road/buildings/trees phase to blame — the build
spends its time turning OSM polygons into rasters.

## 1. The test

`tests/geodata.test.mjs` has one test, `Poznań geodata builds offline with default paths in a checkout containing
spaces and non-ASCII characters`, timeout 180 s. It:

1. makes `fs.mkdtempSync(path.join(os.tmpdir(), 'Poznań Zażółć 東京 '))`, `tools/` and `js/` inside it;
2. copies every `tools/*.mjs` (**69 files, 1,028,798 B**) and **symlinks** `tools/data` (the 69 MB of `poz_*.json`
   snapshots are not copied);
3. deletes `GEO_DATA` from the environment, so the build reads the committed snapshots through the symlink and writes
   `<tmp>/js/geodata.js` by default;
4. spawns `node --max-old-space-size=8192 <tmp>/tools/build-poznan.mjs` with `spawnSync`, `encoding: 'utf8'`,
   `timeout: 180000`;
5. asserts exit status 0, then `cmp`s the fresh `js/geodata.js` against the committed file **byte for byte** (this is
   the stale-output guard), imports the fresh module, and runs the contract assertions.

There are 95 `assert.*` call sites (many inside loops over blocks, lots, pedestrian ways and tram chains): version 2,
≥ 3 land rings and the Warta, a bridge link, link flags (bits 0–4 only; > 300 tram strips only on tram links), > 100
signals, plausible speed limits, the exact 58 landmark names with finite/positive/in-box footprints, > 500 blocks,
`blockStats` (one per block, programmes 0–12, specific blocks, built share), `blockFootprints`, `blockParkBuildings`,
`blockAnchors`, `blockObjects`, `blockFallbackLots` (no lot reaches a pedestrian-street corridor), `industry`,
`canopies` (geometry, posts, the Poznań Główny platform canopy), `pedestrianWays`, `frame.ll` at the Ratusz, and the
tram network (closed-track bridges, stops on tracks, routes, lines 7/8/17 over Most Chrobrego and the three loop
assertions).

The only input is `tools/data/poz_*.json` (OSM via Overpass, ODbL); there is no network access. During one build the
process reads **150.7 MB** of snapshot text: `poz_buildings.json` is parsed four times (25.6 MB each: `poz-blocks.mjs`
railway islands, `poz-buildings.mjs`, `poz-canopies.mjs`, `poz-piotrowo.mjs`), `poz_aeroway.json` twice, everything else
once. Warm-cache read time is 14 ms in total and `JSON.parse` 310 ms (see §3b).

Run alone (the command in the task):

```
nice -n 15 /usr/bin/time -l node --test tests/geodata.test.mjs
```

gave `36.59 real, 43.05 user, 0.65 sys`, 2,212,265,984 B maximum RSS and `pass 1, fail 0`. Instrumenting a scratch copy
of the test with `process.cpuUsage()` around each step gave: temp setup and copy 0.01 s CPU, `spawnSync` 0.00 s CPU
(the parent only waits) and 37.83 s wall, compare + import of the 4.7 MB output 0.06 s CPU, assertions 0.22 s CPU.
The parent is ≈ 0.3 s, i.e. 0.7 % of the file.

## 2. Profile of the build child

The test's child is the exact command at line 39 of the test. Profiling `node --test` itself is useless here (it sits
in `spawnSync`, as in the traffic diagnosis), so the build was run directly in a scratch copy under
`/private/tmp/geodata-diag/` (the same 69 `tools/*.mjs` plus a `data` symlink):

```
nice -n 15 /usr/bin/time -l node --max-old-space-size=8192 \
  --cpu-prof --cpu-prof-dir=.agent-task/prof --cpu-prof-name=build.cpuprofile \
  /private/tmp/geodata-diag/tools/build-poznan.mjs
```

It produced a byte-identical `js/geodata.js` and took 37.99 s wall, 44.28 user + 0.78 sys, 2.33 GB RSS — within noise
of the plain runs (37.0–38.2 s, 43.8–45.0 CPU). The profile has 33,809 samples and 37.91 s of weighted self time,
matching the wall clock. The remaining ~6–7 s of CPU (≈ 15 %) is V8's background GC/compiler threads and the profiler
itself, which the JS-thread sampler does not attribute to functions.

Top 10 by self time (`dt1` is the Felzenszwalb distance-transform inner loop, `edt` its wrapper):

| # | Function | File | self s | share |
| ---: | --- | --- | ---: | ---: |
| 1 | `blockFrames` | `tools/poz-blocks.mjs:494` | 7.953 | 21.0 % |
| 2 | `dt1` | `tools/geo-util.mjs:115` | 6.739 | 17.8 % |
| 3 | `maskRects` | `tools/poz-blocks.mjs:400` | 5.904 | 15.6 % |
| 4 | views-map callback | `tools/poz-blocks.mjs:565` | 3.955 | 10.4 % |
| 5 | `labelComponents` (also called twice inside every `traceComponents`) | `tools/geo-util.mjs:222` | 2.874 | 7.6 % |
| 6 | module top-level loops (anonymous) | `tools/poz-blocks.mjs:1` | 1.740 | 4.6 % |
| 7 | `edt` | `tools/geo-util.mjs:107` | 1.019 | 2.7 % |
| 8 | garbage collector | (V8) | 0.725 | 1.9 % |
| 9 | module top-level loops (anonymous) | `tools/poz-landuse.mjs:1` | 0.665 | 1.8 % |
| 10 | `markUsed` | `tools/poz-blocks.mjs:615` | 0.584 | 1.5 % |

The top 10 are 84.8 % of self time. The next entries are `traceComponents` 0.525 s, `scanRings` 0.499 s, `open` 0.495 s,
the per-row edge sort at `poz-blocks.mjs:541` 0.339 s, `load` (snapshot reads and `JSON.parse`) 0.320 s, `lotRects`
0.227 s, `fillRing` 0.216 s and `scanPark` 0.211 s.

By file (self time, so `geo-util` is the shared raster helpers called from several phases):

| File | self s | share |
| --- | ---: | ---: |
| `tools/poz-blocks.mjs` | 21.106 | 55.7 % |
| `tools/geo-util.mjs` (`dt1`, `edt`, `labelComponents`, `traceComponents`, `open`, `scanRings`, `fillRing`) | 13.162 | 34.7 % |
| unattributed / V8 | 1.067 | 2.8 % |
| `tools/poz-landuse.mjs` | 0.701 | 1.8 % |
| `tools/poz-buildings.mjs` | 0.622 | 1.6 % |
| `tools/poz-extra.mjs` | 0.388 | 1.0 % |
| `tools/poz-base.mjs` | 0.323 | 0.9 % |
| `tools/poz-water.mjs` | 0.233 | 0.6 % |
| `tools/poz-roads.mjs` | 0.142 | 0.4 % |
| `tools/build-poznan.mjs` | 0.055 | 0.1 % |
| others (`canopies`, `roadgraph`, `piotrowo`, `trees`, `aeroway`) | 0.098 | 0.3 % |

Because the module work happens at import time, per-phase timings need a wrapper that imports each module in the
build's own order and then imports `build-poznan.mjs` (whose imports are then cached and only its body runs). Two runs
with `process.cpuUsage()` around each import gave the phase table in the Summary (run 1; run 2 is within 1 %). The
child total is the same 44.2–45.0 s CPU as `/usr/bin/time`.

Inside the two big phases (a second wrapper with `Date.now()` marks in scratch copies, output still byte-identical):

| Phase | Breakdown | wall s |
| --- | --- | ---: |
| `poz-blocks` 22.1 s | base raster + riverside strip 0.71, plazas 0.13, road/rail stamping 0.24, railway building islands 0.15, aerodrome 0.07, island labelling 0.48, sidewalk erosion 0.68, **block loop 18.8** (of which `lotRects` 1.7 and **`blockFrames` 17.0**), park share + assembly ≈ 0.2 | 22.1 |
| `poz-landuse` 10.6 s | island raster + erosion EDT 0.43, park/plaza/water burn-in 0.44, class raster 0.03, then **11 classes × (mask 52 ms + `open(2)` 535 ms + `traceComponents` 270 ms) ≈ 9.4**, setup ≈ 0.9 | 10.6 |
| `poz-water` 2.6 s | water polygons 0.02, land raster fill 1.28, the direct `labelComponents` call 0.18, trace land 0.38 + rings 0.40 | 2.6 |

`blockFrames` is called for every block of ≥ 300 m² that is not ≥ 98.5 % rectangular — with bearing 0 that is almost
every Poznań block. Its 17.0 s are: assigning each island cell to the nearest outline edge (the function's own 7.95 s
self), rasterising up to three turned frontage views (3.96 s), `maskRects` twice per view (part of the 5.90 s), and
`markUsed` (0.58 s).

## 3. Answers

### (a) Is any phase repeated or redundant?

**The build itself is run once, not twice.** The test has one spawn, and each module's import-time work runs once. The
`node --test` split (runner parent → test file child → build child) is startup only: the test process costs ≈ 0.3 s CPU.
The only duplicated inputs are the snapshot parses: `poz_buildings.json` is read and parsed four times (about 0.28 s of
`JSON.parse`; see (b)).

**Inside the build, one phase is structurally repeated: the landuse pass.** `poz-landuse.mjs` builds, for each of its
11 output classes, a mask over the whole 13,612 × 5,677-cell detail box at 2 m (19.3 M cells), then calls `m.open(2)`
and `traceComponents(m)` on that whole-box raster. `open(2)` itself runs **two** full EDTs (erosion then dilation), so
the 11 classes cost **22 whole-box EDTs**: 5.90 s of `open` plus 2.97 s of tracing and 0.58 s of mask filling ≈ 9.4 s
(21 % of the build CPU), although each class's mask occupies a small part of the box. This is the same work repeated
eleven times on eleven disjoint masks, not a phase that produces a different result.

Two smaller redundancies are real but not worth chasing:

- `blockFrames` runs `maskRects` twice per view (per view: 12 rectangles restricted to the frame's region, then 10 on
  everything left) and rescans the full turned view each time (5.90 s of `maskRects` in total, including `lotRects`).
  The passes are sequential (the second mask depends on `used` marked by the first), so this is not repeated work.
- `lotRects` (1.7 s) and `blockFrames` (17.0 s) both pack rectangles for the same island, but both outputs are
  consumed: `b.rects` is used by `city-grid.js` for the curb-sidewalk cover and road side walls even when `b.frames`
  exists, so `rects` cannot be dropped without changing the output and the runtime.

### (b) Can the temp copy / `--max-old-space-size=8192` setup be cheaper?

**The temp copy costs nothing measurable, and the heap flag costs nothing measurable.**

- The copy is 69 `.mjs` files, 1,028,798 B, plus two `mkdir` and one symlink: a `process.hrtime` harness around exactly
  the test's setup took **8.0 ms**, 0.02 % of the run. `tools/data` is symlinked, so the 69 MB of snapshots are never
  copied. Only 14 of the 69 modules (249,073 B) are imported by the build; copying only those would save ≈ 6 ms — not a
  lever. Nor is the input I/O a lever: the child reads 150.7 MB of snapshot text in 14 ms (warm page cache) and spends
  310 ms parsing it, ≈ 0.8 % of the CPU. (The 77 MB of that 150.7 MB is redundant: `poz_buildings.json` is parsed four
  times. A memoised `load` was **slower**, not faster — see below.)
- `--max-old-space-size=8192` is a GC ceiling, not a reservation. Four runs of the same build to the same
  byte-identical output:

| Heap cap | CPU s (user + sys) | wall s | max RSS |
| --- | ---: | ---: | ---: |
| `--max-old-space-size=8192` (test) | 44.25 | 37.40 | 2,210,676,736 B |
| `--max-old-space-size=4096` | 45.03 | 38.24 | 2,406,563,840 B |
| `--max-old-space-size=2048` | 44.12 | 37.28 | 2,274,295,808 B |
| default (no flag) | 43.76 | 36.97 | 2,332,770,304 B |

All four pass and are byte-identical; the spread is run noise and the peak stays around 2.2 GB, below every cap. Keep
the flag (the docs recommend it as a safety margin for the 1 m rasters and EDTs), but do not expect a CPU win from
removing or lowering it.

**A tempting-looking redundancy is a trap:** memoising `load` in `poz-base.mjs` (a `Map` keyed by file name) removes three
25.6 MB parses but made the build **worse**: 49.09–50.14 user s (three runs) versus 43.2–44.4 s, with the same
2.25–2.29 GB RSS. The modules mostly finish with their parsed snapshot and let it become garbage; a cache keeps one
copy live and promoted, so the major GCs traverse it and the savings never arrive. Do not do this.

### (c) The smallest change that cuts CPU without weakening the assertion

**Do the landuse class masks, opening and tracing on the class's own bounding box instead of on the whole detail box,
and leave everything else alone.** No assertion changes: the emitted `GEO.landuse` is unchanged, so the byte-for-byte
comparison and every runtime/derived assertion stay as they are.

A prototype in a scratch copy of `tools/poz-landuse.mjs` replaced the loop body:

```js
const m = new Raster(BX0, BZ0, BX1, BZ1, RES);
for (...) m.d[i] = eligible[i] && !taken.d[i] && ids.includes(cls.d[i]) ? 1 : 0;
m.open(2);
const { components } = traceComponents(m, { minCells: MIN_CELLS, minHoleCells: MIN_HOLE_CELLS });
```

with a first pass that finds the bbox of the class's 1-cells over the same arrays, then a `Raster` created at that
world position (grown by two 2 m cells), filled from the global arrays at the offset, `open`ed, and traced. Because the
raster's `x0/z0` are the real world coordinates, `traceComponents` returns the same rings; everything outside the crop
is zero in both masks. `cmp` against the committed `js/geodata.js` was **byte-identical** on two runs. This is ≈ 25–30
lines in one file (no `geo-util` change, no output change).

Measured (plain runs, no profiler):

| | CPU s (user + sys) | wall s | `poz-landuse` CPU s |
| --- | ---: | ---: | ---: |
| current build | 43.76–45.03 | 36.97–38.24 | 13.53–13.75 |
| cropped prototype | 38.12–38.52 | 32.45–32.58 | 8.02–8.23 |

That is **≈ 5–6 CPU s (11–14 %) and ≈ 4.5–5.7 s wall (12–15 %)** saved; the 2.2–2.3 GB RSS peak is unchanged.
A smaller-diff variant — crop only `m.open(2)` and keep tracing the whole raster — saved 2.6 s wall in the same
prototype; the full crop is barely more code for another ~2 s.

**What remains after `de8af1c`.** That commit removed the per-cell closures from the EDT inner loops and the
empty-column scans from `maskRects`; measured with the parent commit's tools against the same data, the build went from
**64.92 s wall / 73.75 CPU / 2.59 GB** to **37.4 s / 43.7–44.3 CPU / 2.2 GB** (−41 % CPU, −28 s). The functions it
touched are still the top two (`dt1` 17.8 %, `maskRects` 15.6 %) because the remaining cost is the **area processed**,
not the inner-loop bookkeeping. With the landuse crop applied, the profile's file shares become `poz-blocks` 20.3 s of
32.8 s sampled (62 %), `geo-util` 8.6 s (26 %), `landuse` 1.0 s (3 %). The remaining costs, in order:

1. `blockFrames` — 17.0 s wall (≈ 45 % of the post-crop CPU): 7.95 s self for the per-cell nearest-outline-edge owner
   search, 3.96 s rasterising the turned views, ~4.2 s `maskRects`, 0.58 s `markUsed`. The next worthwhile change, but
   it is an algorithmic one (e.g. assigning island cells to clusters with a per-cluster distance transform, or filling
   only island cells in the turned views), not a small edit. Do not start with micro-optimising `maskRects`: the last
   commit already did that.
2. Landuse after the crop ≈ 8 s: the remaining full-box scans are the island erosion (0.43 s), the park/plaza/water
   burn-in (0.44 s) and the bbox pass over the mask (0.55 s); the per-class masks, opening and tracing are then
   proportional to their own extents.
3. `poz-water` 3.0 s: 1.28 s to fill the land raster, 0.18 s `labelComponents`, 0.78 s tracing land and rings.
4. `poz-buildings` 1.6 s and everything else < 0.8 s. Writing the 4.6 MB output is negligible (25 ms
   `JSON.stringify`, 2 ms `writeFileSync`, 9 ms for the per-key KB log).

## Notes for reproducing

- The profile is `.agent-task/prof/build.cpuprofile` (exact child command, `--max-old-space-size=8192`); the analyzer
  is `.agent-task/analyze.mjs` (weighted self time by `timeDeltas`, grouped by function and file). `.agent-task/profile-summary.txt`
  has the full top-30 and by-file lists.
- `.agent-task/copy-timing.mjs` measures the test's temp setup. The phase wrappers live in
  `/private/tmp/geodata-diag/tools/phase-cpu.mjs` (unmodified tools), `/private/tmp/geodata-phase*/tools/phase-run.mjs`
  (instrumented mark-up copies) and `/private/tmp/geodata-optclean/` (the cropped-landuse prototype); the logs
  `phase*.log`, `opt*.log`, `heap-*.log`, `before.log` and `cache*.log` are in `.agent-task/`.
- Profiling the test file with `--cpu-prof` alone profiles the test-runner parent, which waits in `spawnSync`; profile
  the build command from line 39 of `tests/geodata.test.mjs` instead.
- The pre-`de8af1c` number came from `git archive de8af1c^ tools` into `/private/tmp/geodata-before` with the same
  `tools/data` symlink and the same `node --max-old-space-size=8192` command.
- `tests/geodata.test.mjs` finishes in 32–38 s against a 180 s timeout, so the headroom is ~5×; the win here is suite
  time (≈ 14 % off the one file), not avoiding a timeout.
