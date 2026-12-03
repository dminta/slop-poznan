# Jeżyce: incoming zebra reservation through the 5001 → 4697 → 4703 turn — 2026-12-03

At `e7b0a55`, the right turn from edge 5001 into 4703 drops the incoming-side (side 1) reservation at node 4697 once
the car's centre reaches `half + setbackTo + CROSSWALK` (6.05 m before the vehicle half length). The walker then steps
onto the side-1 zebra while the turning body still sweeps across its walking line. The prior
[decision trace and replay](jezyce-walker-repeat-2026-12-03.md) identified the release and its sampled lower bound. On
seeds 113, 149 and 157 the reduced five-minute audit reproduced the same overlaps (roadway-classified in that record)
at approximately (−2028.8, −531.3):

```sh
BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only jezyce --seed 113 --log -2028.8,-531.3
BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only jezyce --seed 149 --log -2028.8,-531.3
BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only jezyce --seed 157 --log -2028.8,-531.3
```

| Seed | Before: vehicle / pedestrian | Before: time, minimum, speed | After: event at the same point |
|---|---:|---:|---|
| 113 | car 22 / pedestrian 227 | 138.3 s, −0.33 m, 9.09 m/s | none (nearest: +0.38 m at 137.9 s) |
| 149 | car 10 / pedestrian 215 | 239.4 s, −0.38 m, 8.11 m/s | none |
| 157 | car 30 / pedestrian 267 | 260.3 s, −0.15 m, 8.14 m/s | none |

The audit totals are not paired before/after: changing the reservation re-rolls the shared random stream. The audit
totals therefore say nothing about the change on their own; the paired acceptance run below is the behavioural gate.

## Change

`configureJezyceTurnCrossing` in `js/road-network.js` handles this one movement. It finds the crossing by node
(−2029.15, −541.55), side 1, and crossing midpoint (−2032.37, −537.63); within that arm it takes the right-turn move
whose incoming end is (−2053.4, −517.2) and outgoing end (−2009.8, −530.3), lane 0. At each 0.25 m station of that
lane's cached connector it tests the vehicle body rectangle (the widest car's 2.8 m half length and 1.01 m half width,
plus a 0.3 m walker allowance) against the crossing's actual walking lines. The last station that touches a line, less
the 2.8 m half length, is stored as the connector's `crosswalkEnd`; `claim()` adds each vehicle's own half length, so
the release moves with the vehicle's body length instead of using one fixed car size. Nothing is keyed by edge id,
which differs between the reduced and furnished worlds.

The connector runs 23.343128 m and its side-1 walking line is still touched by the body at centre station 17.75 m, so
it gets `crosswalkEnd = 14.95 m` instead of the 6.05 m fallback. A 2.8 m-half car therefore keeps side 1 reserved until
`cs = 17.75 m`, past the previously sampled last negative frame at 16.907 m; a shorter car releases earlier, a bus
later. The edge-level `crosswalkEnd` is deliberately not raised: it feeds `mayEnter`'s incoming-side look-ahead on
entry from further upstream, which has its own horizon, while this bug is a commitment through the connector.

The reduced benchmark world's connector geometry and walking tracks are unchanged; the only configuration change is
that one connector's `crosswalkEnd`. `tests/traffic.test.cjs` asserts that in the real
benchmark network: rebuilding the configuration with the compound pass alone as the baseline, the narrow pass changes
exactly one connector and leaves it at 14.95 m. A headless furnished-world scan gives the same node coordinates,
walking line, 23.34 m connector and 14.95 m `crosswalkEnd` (edge ids differ).

## Rejected general pass

The first attempt applied the same body sweep to every non-straight move of every crossing-owning arm. In the reduced
fixture it lengthened 718 turn connectors (508 by under 0.25 m, 16 by more than 2 m). Its paired 20-seed acceptance
run passed no gate as `worse`, but no metric improved either: walker passes under 0.5 m 429 → 438, walker overlaps
122 → 135 (mean +0.65 per seed, 95 % CI [−0.35, +1.7]), deadlocks 1 → 3 (CI [0, +0.25]). That run is preserved
with the task notes; it is not the result this tree ships.

That pass also produced a new encounter at about (−2039.9, −596.5) in two seeds, absent at the same point in the base
run of those seeds:

| Seed | General pass: event | Narrow pass: event at the point |
|---|---|---|
| 113 | car 59, 51.3 s, −0.60 m, 4.84 m/s | none |
| 149 | car 4, 272.1 s, −0.63 m | none |

The cause is not the longer reservation at that turn. The point is the west approach of the node (−2037.8, −590.3)
side-2 zebra: a car turning right from the side-2 arm (−2030.6, −619.3) into the side-1 outgoing edge on a 12.1 m
connector. The general pass raised *that* connector's `crosswalkEnd` only from the nominal 6.05 m to 6.2 m, and the
pedestrian in seed 113 was at track station 1.47 m of 10.5 m, still short of the 1.6 m curb-hold line (1.43 m before
the paint). `mayCross` returned false throughout (side 2 stayed reserved by that car), so this was never a walker
released onto the zebra: the turning body at `cs` 5.39–5.71 m swept 0.6 m over the spot where the pedestrian waits.
No `crosswalkEnd` value protects a pedestrian standing behind the paint. The base world has the same connector path
and walking tracks there and simply did not have a waiting pedestrian in those two seed runs; the general pass
re-timed traffic at the other 717 connectors, and in this model the body-over-curb sweep met a waiting walker. The
narrow pass leaves those other connectors alone and reproduces neither event (seeds 113, 149 and 157 all report no
event at the point).

## Tests

`tests/traffic.test.cjs` slices `configureJezyceTurnCrossing` and checks a turn whose centre never crosses the walking
line but whose body does: the reservation ends at the rear-corner station, a straight move keeps the nominal depth,
and a crossing at another node is not touched. A second test builds the reduced benchmark world, rebuilds the
configuration with the compound pass as the baseline and checks that the Jeżyce pass changes exactly that connector to
14.95 m.

```sh
node --test tests/*.cjs
node --test tests/
```

`tests/*.cjs` passed 745 tests; the full `tests/` run passed 787 tests (including the geodata rebuild).

## Paired traffic acceptance

`nice -n 15 node tools/accept-traffic.mjs --base HEAD --jobs 3` (baseline `e7b0a55`, working tree uncommitted)
finished with exit status 0 and "No statistically clear regression". No gate read `worse`; the safety counts moved
slightly in the better direction (walker overlaps 122 → 120, passes under 0.5 m 429 → 428) and every metric is within
noise. The gate summary follows.

| metric | baseline | working | mean diff / seed | 95 % CI | verdict |
|---|---|---|---|---|---|
| walker passes < 0.5 m (cars, buses) | 429 | 428 | -0.05 | [-0.45, +0.25] | within noise |
| walker overlaps (cars, buses) | 122 | 120 | -0.1 | [-0.4, +0.15] | within noise |
| walker passes < 0.5 m, 18 m buses (info) | 33 | 33 | 0 | [0, 0] | within noise |
| walker passes < 0.5 m, cars (info) | 395 | 394 | -0.05 | [-0.45, +0.25] | within noise |
| walker passes < 0.5 m, trams (info) | 176 | 176 | 0 | [0, 0] | within noise |
| car–tram pairs | 56 | 56 | 0 | [-0.15, +0.15] | within noise |
| car–tram pairs (5 cm tolerant) (info) | 55 | 53 | -0.1 | [-0.3, +0.1] | within noise |
| holds > 120 s | 21 | 22 | +0.05 | [0, +0.15] | within noise |
| deadlocks | 1 | 1 | 0 | [0, 0] | within noise |
| max wait s | 2203 | 2196 | -0.35 | [-1.05, 0] | within noise |
| km/h all | 304 | 304.4 | +0.02 | [0, +0.05] | within noise |
| km/h Jeżyce (info) | 280.7 | 282.1 | +0.07 | [-0.04, +0.2] | within noise |
| km/h Łazarz (info) | 277.3 | 277.3 | 0 | [0, 0] | within noise |
| km/h Centrum (info) | 292.4 | 292.4 | 0 | [0, 0] | within noise |
| km/h Kaponiera (info) | 260.2 | 260.2 | 0 | [0, 0] | within noise |
| km/h Stare Miasto (info) | 357.3 | 357.3 | 0 | [0, 0] | within noise |
| km/h Rataje (info) | 342 | 342 | 0 | [0, 0] | within noise |
| km/h Wilda (info) | 324.2 | 324.2 | 0 | [0, 0] | within noise |

On the three target seeds the paired walker overlaps are 5 → 3 (113), 6 → 5 (149) and 6 → 5 (157); passes under 0.5 m
are 14 → 15, 22 → 22 and 16 → 15. Seed 113 gains one hold over 120 s (0 → 1); no new deadlock pattern appears in three
or more working seeds. The other metrics are unchanged because the narrow pass only touches one connector, unlike the
general pass.

No browser check was performed. The rendered turning car and walker, and the furnished world's exact connectors,
remain unverified in the scene.
