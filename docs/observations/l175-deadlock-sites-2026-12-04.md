# L17.5 deadlock sites at the 2026-12-04 head

The [stop-line record](signal-stopline-2026-11-17.md) and [backlog](../backlog.md) item "Stop lines versus Table 7.2"
(3) list two deadlock signatures added by variant L17.5 (`SIDE_HEAD_MIN_LINK = 17.5`): Kaponiera@-1136,127 (seed 263)
and Wilda@-108,1867;-123,1864;-123,1931;-138,1927 (seed 103). Both were measured in the 20 + 20-seed acceptance run on
the tree rebased onto `feff6af`. This record re-runs the two seeds on head `4bdf1f1` (2026-12-04) and finds **no
deadlock at either site in any of five variants**. Step 2 (`--trace`/`--watch`) was therefore not needed. No `js/`,
test or backlog file was changed.

## Method

The fixture is the stock benchmark world (`buildWorld()`; no `BENCH_FURNISHED`), 5 min, 15 fps, the seed reset before
each district and the 20 s warmup. The bench reports a deadlock as a cycle in its wait-for graph whose members all
stood over 30 s (`deadlockDetails` in the JSON row). A table row says "no" when the district reports 0 deadlocks and no
`deadlockDetails` member sits at the site's coordinates.

```sh
# Kaponiera, seed 263
node tools/bench-traffic.mjs --only kaponiera --seed 263 --minutes 5 --fps 15 --json kap-L175.json
BENCH_RUNTIME_HEADS=0 node tools/bench-traffic.mjs --only kaponiera --seed 263 --minutes 5 --fps 15 --json kap-noheads.json
BENCH_RUNTIME_HEADS=noshift node tools/bench-traffic.mjs --only kaponiera --seed 263 --minutes 5 --fps 15 --json kap-callonly.json
BENCH_STOP_MIN_LINK=0 node tools/bench-traffic.mjs --only kaponiera --seed 263 --minutes 5 --fps 15 --json kap-L0.json
BENCH_STOP_MIN_LINK=12 node tools/bench-traffic.mjs --only kaponiera --seed 263 --minutes 5 --fps 15 --json kap-L12.json

# Wilda, seed 103
node tools/bench-traffic.mjs --only wilda --seed 103 --minutes 5 --fps 15 --json wilda-L175.json
BENCH_RUNTIME_HEADS=0 node tools/bench-traffic.mjs --only wilda --seed 103 --minutes 5 --fps 15 --json wilda-noheads.json
BENCH_RUNTIME_HEADS=noshift node tools/bench-traffic.mjs --only wilda --seed 103 --minutes 5 --fps 15 --json wilda-callonly.json
BENCH_STOP_MIN_LINK=0 node tools/bench-traffic.mjs --only wilda --seed 103 --minutes 5 --fps 15 --json wilda-L0.json
BENCH_STOP_MIN_LINK=12 node tools/bench-traffic.mjs --only wilda --seed 103 --minutes 5 --fps 15 --json wilda-L12.json

# Cross-check that no district, not only these two, reports a cycle
node tools/bench-traffic.mjs --seed 263 --minutes 5 --fps 15 --json all263.json
node tools/bench-traffic.mjs --seed 103 --minutes 5 --fps 15 --json all103.json
jq '.districts[] | {district, deadlocks, deadlockDetails}' all263.json all103.json
```

The JSON snippets below are `jq '.districts[0]'`. "Time to deadlock" is "–" because no cycle formed within the 300 s
run; the earliest possible report is after every cycle member has stopped for over 30 s.

## Deadlock result

| Site | Seed | Variant | Deadlock | Time to deadlock |
|---|---|---:|---|---|
| Kaponiera (-1136, 127) | 263 | L17.5 (shipped) | no | – |
| Kaponiera (-1136, 127) | 263 | no runtime heads (`BENCH_RUNTIME_HEADS=0`) | no | – |
| Kaponiera (-1136, 127) | 263 | heads call, no shift (`BENCH_RUNTIME_HEADS=noshift`) | no | – |
| Kaponiera (-1136, 127) | 263 | L0 (`BENCH_STOP_MIN_LINK=0`) | no | – |
| Kaponiera (-1136, 127) | 263 | L12 (`BENCH_STOP_MIN_LINK=12`) | no | – |
| Wilda cluster (four nodes) | 103 | L17.5 (shipped) | no | – |
| Wilda cluster (four nodes) | 103 | no runtime heads (`BENCH_RUNTIME_HEADS=0`) | no | – |
| Wilda cluster (four nodes) | 103 | heads call, no shift (`BENCH_RUNTIME_HEADS=noshift`) | no | – |
| Wilda cluster (four nodes) | 103 | L0 (`BENCH_STOP_MIN_LINK=0`) | no | – |
| Wilda cluster (four nodes) | 103 | L12 (`BENCH_STOP_MIN_LINK=12`) | no | – |

The full 7-district runs agree: **0 deadlocks and an empty `deadlockDetails` in all 14 district rows** (seeds 263 and
103), not just Kaponiera and Wilda.

## Kaponiera, seed 263

| Variant | cars | mean km/h | stopped | queue | max wait s | held > 120 s | site stopped car-s | site max wait s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| L17.5 | 64 | 12.6 | 50.8 % | 4 | 150 | 1 | 1862 | 68 |
| no runtime heads | 63 | 14.3 | 45.9 % | 5 | 126 | 3 | 1556 | 124 |
| heads call, no shift | 64 | 13.5 | 46.4 % | 5 | 81 | 0 | 1662 | 58 |
| L0 | 69 | 12.0 | 52.3 % | 4 | 96 | 0 | 1850 | 59 |
| L12 | 64 | 13.3 | 48.7 % | 4 | 114 | 0 | 1676 | 68 |

The site is a 4-arm signal and the 94 % stopped reason there is `signal`; the shift moves its stopped car-s only
1556 → 1862 (L0 1850, L12 1676, call-only 1662) while the site max wait falls 124 → 68 s. The node lies **330 m** from
the Kaponiera camera, outside the benchmark's 300 m `RADIUS`, so its `through 0` is a sampling artifact: the site row
collects root causes of cars inside the radius whose chain ends at that junction, exactly as it did when the signature
was recorded. There is no queue into the junction that forms a cycle.

## Wilda, seed 103

| Variant | cars | mean km/h | stopped | queue | max wait s | held > 120 s |
|---|---:|---:|---:|---:|---:|---:|
| L17.5 | 25 | 15.3 | 34.0 % | 7 at (-108, 1867) | 39 | 0 |
| no runtime heads | 24 | 19.1 | 27.2 % | 3 at (-123, 1931) | 39 | 0 |
| heads call, no shift | 26 | 16.8 | 31.2 % | 6 at (-156, 1992) | 26 | 0 |
| L0 | 26 | 16.2 | 32.3 % | 7 at (-138, 1996) | 35 | 0 |
| L12 | 26 | 15.9 | 33.4 % | 6 at (-138, 1996) | 36 | 0 |

Site detail, `stopped car-s / max wait s` at W1 (-108,1867), W2 (-123,1864), W3 (-123,1931), W4 (-138,1927). A dash means
the node fell outside the printed top-8 junctions, not zero.

| Variant | W1 | W2 | W3 | W4 |
|---|---|---|---|---|
| L17.5 | 713 / 29 | 161 / 22 | 416 / 21 | 266 / 18 |
| no runtime heads | 242 / 25 | – | 328 / 22 | 113 / 23 |
| heads call, no shift | 233 / 25 | – | 443 / 24 | 80 / 20 |
| L0 | 167 / 14 | – | 387 / 30 | – |
| L12 | 308 / 18 | 66 / 18 | 575 / 29 | 163 / 33 |

All four nodes are unsignalised give-way nodes. L17.5 raises the longest queue at W1 from 3 (control) to 7 and stopped
car-s 242 → 713, but the four site max waits stay at 18–29 s and the district maximum is 39 s, so no member reaches the
detector's 30 s floor. L0 also reaches queue 7 and L12 queue 6, so this is the shift's queue storage at work, not the
17.5 m threshold choosing these arms.

## Shift footprint at the sites

At head `4bdf1f1`, no incoming edge at any recorded junction carries a shifted stop line (`stopLead` 0 on all of
them): Kaponiera (-1136,127) 0 / 0 / 0, W1 0 / 0 / 0, W2 0 / 0, W3 0 / 0 / 0, W4 0. The nearest shifted lines are
194 m from Kaponiera and 133 m from Wilda; only five shifted edges lie within 250 m of either site (leads 0.7–1.0 m).
L17.5 therefore does not move these junctions' own approach lines in the current world; any effect is through upstream
release timing, and it no longer closes a cycle here.

## Recommendation

**Does not reproduce at HEAD; drop both sites from backlog item (3).** The measured criterion (a wait-for cycle with all
members stopped over 30 s) is absent in L17.5, L0, L12, the no-heads control and the shift-disabled control for both
seeds, and in a full 7-district run of each seed. There is no cycle to name and no fix candidate to offer. The remaining
Wilda queue move (3 → 7 vehicles, 242 → 713 stopped car-s at W1) is a queue-storage cost without a deadlock; it is a
single-seed observation and would need a fresh multi-seed `accept-traffic` run before any `SIDE_HEAD_MIN_LINK` change.
The historical r3 totals remain as recorded; only the two "open deadlock sites" names are obsolete.

## What is unchanged

No `js/`, test, `index.html`, geodata or `docs/backlog.md` file changed. The JSON and log files used above live under
`/private/var/folders/.../T/opencode/l175-diag/` and are not committed; the only commit is this record.
