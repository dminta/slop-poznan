# Roadway vehicle–walker overlaps at the current head — 2026-12-03

The [2026-12-01 residual record](walker-clearance-residual-2026-12-01.md) and the three fixes that followed
(Kaponiera 155 → 3729 turn ownership, Centrum 5958 → 473 trailer reservation, Jeżyce 5001 → 4697 → 4703 right
turn) left four roadway-only vehicle–walker encounters and no mixed encounters in the 20-seed acceptance census. This
record measures the current head, lists every remaining roadway encounter, and traces the three deepest by decision
replay.
It changes no game code. The audit measures a walker's centre against rigid oriented vehicle boxes; it is not a
rendered-body or collision proof, and the benchmark omits parts of the furnished scene.

## Census method

The fixture is the one used by the 2026-12-02 tables: `BENCH_FURNISHED=0`, the default benchmark world, 15 fps, five
minutes, the 20 s warmup, eight focus districts and seed `61` reset before each district. Each seed is run from the
worktree root, two seeds at a time:

```sh
for seed in 61 67 71 73 79 83 89 97 101 103 107 109 113 127 131 137 139 149 151 157
do
  BENCH_FURNISHED=0 nice -n 15 node tools/audit-walker-clearance.mjs --classify-overlaps --seed "$seed" --json \
    > ".agent-task/census-$seed.json"
done
```

The stock JSON records the vehicle class and id, time, minimum clearance, speed at the minimum and the walker's point
for every encounter below 0.5 m, plus the surface tally. It does not carry a walker id or a junction id. The four
roadway slices below were re-run with a **scratch copy of the audit** in `/private/tmp/oc-walker-survey-replay` (not
committed) that adds the walker's `benchId` (its index in `traffic.peds`), the owning node and side, and the node's
in/out edge ids. The copy changes no simulation inputs; it reproduced the stock times, minima and encounter counts for
those four districts. The stock command printed at each trace below is the reproducible check; the copy is described
under "Limits and reproduction".

## Current tables

The current fixture has **120 road-vehicle overlap encounters**: **4 roadway-only, 0 mixed, 116 curb-extension-only**.
The 2026-12-02 record had 133: 11 roadway-only, 3 mixed, 119 curb-extension-only. The difference is 13 encounters
(7 roadway-only, 3 mixed, 3 curb-extension-only); the three fixes removed the roadway and mixed rows, while the curb
row can also move with the re-timed trajectories.

| Focus | Roadway only | Curb extension only | Mixed | Total | 2026-12-02 total |
|---|---:|---:|---:|---:|---:|
| Jeżyce | 0 | 14 | 0 | 14 | 16 |
| Łazarz | 0 | 4 | 0 | 4 | 4 |
| Centrum | 0 | 2 | 0 | 2 | 4 |
| Kaponiera | 1 | 3 | 0 | 4 | 13 |
| Stare Miasto | 1 | 73 | 0 | 74 | 74 |
| Rataje | 0 | 9 | 0 | 9 | 9 |
| Wilda | 1 | 11 | 0 | 12 | 12 |
| Poznań Główny | 1 | 0 | 0 | 1 | 1 |
| **Road vehicles** | **4** | **116** | **0** | **120** | **133** |

| Vehicle | Roadway only | Curb extension only | Mixed | Total | 2026-12-02 total |
|---|---:|---:|---:|---:|---:|
| Car | 2 | 103 | 0 | 105 | 115 |
| 12 m bus | 0 | 1 | 0 | 1 | 2 |
| 18 m bus | 2 | 12 | 0 | 14 | 16 |
| Tram (outside the acceptance gate) | 66 | 0 | 0 | 66 | 66 |

Seeds 61–157 contribute 2–11 road-vehicle encounters each; the roadway rows are the four in the next table. The tram
roadway count is unchanged from the record. The 66 tram rows lie outside the acceptance gate and are excluded from the
cluster list below; they appear in the vehicle table only for completeness.

## Every roadway-only and mixed encounter

The four rows are singleton clusters: no two points are within 4 m of each other, so every group has one encounter.
None is within 4 m of the three already-fixed points (−1688, 58), (−935.5, 307.7) and (−2028.8, −531.3).

| Seed | District | Vehicle | Walker | Time | Minimum | Speed at minimum | Point (x, z) | Walker node / side | Vehicle move |
|---:|---|---:|---:|---:|---:|---:|---|---|---|
| 73 | Poznań Główny | 18 m bus 207 | 151 | 161.4 s | −1.27 m | 0.95 m/s | (−1575.2, 563.5) | 161 / 3 | edge 6486 → 4751, left → 9061 |
| 79 | Wilda | 18 m bus 201 | 261 | 149.9 s | −0.21 m | 2.77 m/s | (−153.2, 1995.8) | 3457 / 1 | edge 8591 → 3171, left → 4319 |
| 131 | Stare Miasto | car 21 | 290 | 27.0 s | −0.16 m | 10.19 m/s | (−50.5, −290.2) | 1270 / 0 | edge 3238 → 1270, straight → 4513 |
| 151 | Kaponiera | car 6 | 68 | 174.1 s | −0.05 m | 7.51 m/s | (−1504.9, 219.2) | 314 / 1 | edge 2373 → 314, straight → 8452 |

The walker's node is the crosswalk owner, not necessarily the node of the vehicle's move. The node in/out edges are:
161 → in 3331, 6400, 7017 and out 6435, 6486, 6503; 3457 → in 4335, 8592 and out 4336, 8591; 1270 → in 2551, 3238
and out 4513, 9189; 314 → in 280, 2373, 7689 and out 7215, 8451, 8452. The depths rank the groups; with one
encounter each, the three deepest are seed 73 (−1.27 m), seed 79 (−0.21 m) and seed 131 (−0.16 m). Seed 151
(−0.05 m) is listed but not traced.

## Decision trace: seed 73, Dworzec, bus 207 / walker 151

Stock reproduction:

```sh
BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only dworzec --seed 73 --log -1575.2,563.5
```

The walker's crossing is node 161 side 3, group 0: a 31.13 m track over a 27.13 m curb-to-curb zebra from
(−1579.80, 560.27) to (−1559.91, 578.71). The vehicle is an 18 m bus (`half = 9 m`, `halfWidth` as the bus body)
that enters node 161 from edge 7017, leaves onto the 10 m link 6486 (161 → 4751), and turns left at 4751 from 6486 to
9061.

| Time | Recorded decisions |
|---|---|
| 150.07 s | The bus is inside the 161 connector (`cs = 3.13 m` of 19.57 m) and held `pedestrian`: the side-3 pedestrian window is predicted at 0.7–6.8 s, computed for the moving bus. It claims 161 at 151.00 s (`crossing[0,0,0,1,1,1]`) and resumes at 151.13 s. |
| 155.93–157.40 s | The centre enters edge 6486 at `s = 0.21 m`; the previous-crossing tail test (0.21 < 9) reserves node 161 side 3. At 155.93 s its front reaches the 4751 stop line and `mayEnter` refuses `room`; it stops at `s = 1 m` and waits `room` until 157.40 s. Its body spans edge stations −8 m to 10 m, so the rear is 8 m behind the edge start, over the side-3 zebra. |
| 157.47–160.60 s | The hold becomes `crossing`: a walker is on node 4751 side 0 (not a car), and it stays there until 160.60 s. The bus remains at 0 m/s with its rear on the 27.13 m zebra. |
| 158.20–160.40 s | Walker 151 is on the roadway part of the side-3 crossing, walking toward the near curb at 1.38 m/s; its clearance to the stopped bus falls from 2.92 m to −0.11 m while the bus is at 0 m/s. A second walker at 1.64 m/s passes the stopped rear from 158.73 s (−0.11 m) and reaches −1.29 m at 159.47 s, as deep as the counted −1.27 m. The audit counts neither: the vehicle speed is 0 m/s. |
| 160.60 s | The walker on node 4751 side 0 has left (`pedOn` is empty) and `mayEnter(v, 0)` commits the bus to node 4751: `d = 0`, speed 0, `stoppable = false`. `claim` reserves node 4751 side 1 (inSide) and `cross` side 2 (outSide). |
| 160.67 s | The bus is in the 4751 connector (`cs = −9.00 m` of 20.50 m). `buildOccupancy` takes the connector branch, which skips the `e.from.crossing[e.outSide]` tail test; edge 6486 has no `crosswalkTails` entry. Node 161 side 3 is released; the bus accelerates at 1.10 m/s². |
| 161.00 s onward | The bus passes 0.5 m/s and counting starts: 161.00 s (−0.72 m), minimum 161.40 s (−1.27 m) at 0.95 m/s, 21 roadway frames. Walker 151 is at 7.58 m of 31.13 m (5.57 m along the roadway span). |

The counted encounter is a consequence of a bus stored across an occupied zebra, not of the release. The pedestrian
window predicted at 150.07 s (0.7–6.8 s) assumed a bus that would keep moving; the signal held it, then `room` and
`crossing` held it at the 4751 line with its rear over the paint, so walkers already on the paint kept walking through the stationary rear;
walkers already on the paint do not yield to a stationary body. Walker 151 never called `mayCross` between 150 and
166 s and was well past the curb before the bus stopped: at 150.07 s it was already about 23 m along the 31.13 m track,
21 m into the 27.13 m roadway span. The **160.67 s** release therefore admitted nobody and did not start the overlap:
walker 151's clearance was already −0.02 m at 160.33 s and −0.11 m at 160.40 s, both at 0 m/s, and the release only
turns those uncounted stationary frames into counted moving ones. What the counted encounter proves is that the 18 m
bus on the 10 m link cannot clear the 27.13 m zebra before its front reaches the 4751 stop line; what it does not
prove is that the missing 161/3 reservation caused the walker to enter. The reservation did cover 161/3 through
160.60 s (first from `cross` inside the 161 connector, then from the tail rule on edge 6486), so curb waiters were
held; retaining it past 160.67 s would only hold later waiters, not this walker.

## Decision trace: seed 79, Wilda, bus 201 / walker 261

Stock reproduction:

```sh
BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only wilda --seed 79 --log -153.2,1995.8
```

The walker's crossing is node 3457 side 1, group 0: an 11.75 m track over a 7.75 m curb-to-curb zebra from
(−154.17, 1996.66) to (−152.31, 1989.14). The 18 m bus enters node 3457 from edge 4335 (inSide 0) and leaves onto
the 8.83 m link 8591 (outSide 1), then turns left at 3171 from 8591 to 4319.

| Time | Recorded decisions |
|---|---|
| 146.00–148.27 s | Walker 261 waits at the curb; `walkOn` is false until 146.67 s. From 146.67 s it is on the WALK but `crossing[1,1]` holds it (side 1 is reserved by the bus's `cross` on the way out of the 3457 connector, side 0 by its `claim`). The bus is inside that 17.32 m connector. Side 0 drops to 0 at 148.00 s, leaving `[0,1]`. |
| 148.27 s | The bus's centre enters edge 8591 at `s = 0.30 m`. Because it is not yet in a connector, `buildOccupancy` runs the tail test: 0.30 < 9, so node 3457 side 1 is reserved again. In the same frame `mayEnter` commits it to node 3171 (front already at `d = −0.46 m` from the line). |
| 148.33 s | `buildOccupancy` takes the connector branch (`cs = −8.01 m` of the 13.61 m connector) and skips the 3457/1 tail reservation; edge 8591 has no `crosswalkTails`. Node 3457's crossing array becomes `[0,0]`. `mayCross(p261)` returns true in this frame: the approach-1 lead (car 31 at `s = 6 m`) can still stop, so only the crossing counters were holding the walker, and it steps off at 0.09 m/s. |
| 149.80–149.93 s | Three counted roadway frames. At the minimum (149.87 s) the bus is at `cs = −1.58 m`, speed 2.77 m/s, and the walker is at 3.09 m of the 11.75 m track, 1.07 m along the 7.75 m roadway span. Clearance −0.21 m. |

The walker's crossing belongs to node 3457 side 1; the bus's reservation covered node 3457 sides 0 (inSide, from
`claim`) and 1 (outSide, from `cross`), then side 1 alone through the tail rule, and node 3171 sides 1 and 0 after the
commit. The 3457/1 record is released at the **148.33 s** connector branch, while the bus body still spans from 8.18 m
before node 3457 to 9.82 m past it; the zebra line lies 2.47 m past the node. This is the release that the
Centrum 5958 → 473 trailer reservation addressed: an 18 m bus commits to the next connector while its body still
covers the previous crossing, and the generic tail test is inside the `!v.conn` branch. The difference is that here a
curb waiter is directly admitted by the release, so the overlap is a consequence of the missing record rather than of a
walker already on the paint.

## Decision trace: seed 131, Stare Miasto, car 21 / walker 290

Stock reproduction:

```sh
BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only stare --seed 131 --log -50.5,-290.2
```

The walker's crossing is node 1270 side 0, group 2: a 14.05 m track over a 10.05 m curb-to-curb zebra from
(−57.59, −296.28) to (−50.49, −289.17), with a second track in the same group. Node 1270 is an unsignalised skew
four-arm node. The car goes straight from edge 3238 (inSide 1) to edge 4513 (outSide 2); its connector is 18.18 m long.

| Time | Recorded decisions |
|---|---|
| 25.27 s | `mayEnter(v, 7.48)` commits the car (`d = 7.48 m`, speed 7.34 m/s, `stoppable = false`). It calls `turnCrossingOccupied` (no `move.crossing`), `pedestrianOn(1270, 1, …)` and `pedestrianOn(1270, 2, …)`, both false; `zebraBeyond` is false. `claim` reserves node 1270 side 1 and `cross` side 2, leaving the crossing array `[0,1,1,0]`. |
| 25.27–26.20 s | The car crosses the 10 m edge 3238 and enters the 18.18 m connector. As it commits, the walker is on side 0 at `coord −243.1`, about 4.9 m of its 14.05 m track left (t ≈ 9.2 m), moving at 1.24 m/s. Every `pedestrianOn` call for node 1270 names side 1 or side 2; the walker list contains only walker 290 on side 0, so all return false. |
| 27.00–27.13 s | Three counted roadway frames. At the minimum (27.00 s) the car is at `cs = 6.41 m` of the connector, speed 10.19 m/s; the walker is at 11.31 m of 14.05 m, 9.31 m along the 10.05 m roadway span, near the far curb. Clearance −0.16 m. |
| later | The car exits onto 4513; no pedestrian check ever consulted side 0. |

The crossing belongs to node 1270 side 0; the car's reservation covers only node 1270 side 1 (inSide) and side 2
(outSide). There is no release: the **25.27 s commitment** is the frame where the record is missing, because
`mayEnter` asks only the in/out sides and `configureCompoundCrossings` links peer sides of shared crossings, not a
third arm whose paint the connector's body reaches. The side-0 zebra lies diagonally across the straight 3238 → 4513
connector at this skewed crossing, and its curb-to-curb span is geometrically inside the car's swept path; the walker
is on the far half of it and is never visible to the driver's entry test.

## Candidate fixes (no code)

### Short-link tail reservation (seed 79)

The smallest geometric change is a build-time `crosswalkTails` entry on edge 8591 (3457 → 3171, 8.83 m).
`js/traffic.js` `buildOccupancy` already runs that test in both branches: `const s = v.conn ? e.len + v.cs : v.s` is
outside the `if (!v.conn)` block, and `s < v.half + tail.end` touches the crossing. At 148.33 s the value is
8.83 + (−8.01) = 0.82 m < 9, so an entry for node 3457 side 1 would retain the reservation through the connector with
no runtime change; the trace prints `connBranch … noTailReserve no-tails` only because edge 8591 has no entry. In
`js/road-network.js`, after `configureCrosswalks` has the crossing records, add the crossing on an outgoing edge's
`outSide` to `edge.crosswalkTails` when an 18 m bus can leave onto that edge before its rear clears the paint, with
`end` computed by sweeping the crossing's tracks against the lane (`configureCompoundCrossings` already performs that
sweep for compound crossings, and `configureKaponieraTurnCrossing` is the one-off precedent). The alternative is to
move the generic `v.s < v.half - e.setbackFrom` rule out of the `!v.conn` branch and use `e.len + v.cs`, which would
retain every crossing on the edge's `outSide` rather than the swept ones. Geometrically, the bus leaves the 8.83 m
link with its rear still over the 7.75 m zebra and commits to 3171 at 148.33 s; the release is what admits walker 261
at the curb. The change does not alter bus accelerations, but a retained record can hold other approach vehicles
through `pedestrianOn`, so it must be judged with `node tools/accept-traffic.mjs --base HEAD`. It applies to every
short outgoing edge with an unretained source zebra; the scratch static scan counts those in the benchmark world but
not by bus route, so any single number from it is an upper bound, not the affected set. It does **not** fix seed 73:
there the bus was already stored over the zebra and the walker was already on the paint; a retained 161/3 record would
only keep later curb waiters off, which is worth having but does not remove the counted overlap.

### Seed 73: no retained candidate

The vehicle-side condition that would prevent the stored bus is an admission guard that refuses to enter a link shorter
than `2 * v.half` when its far stop line can queue. That is the family the backlog already rejects: the 4660 trial's
geometry-selected instantaneous downstream-room/box guard is on the Do-not-revive list (holds > 120 s 28 → 118,
maximum wait 109.75 → 172.00 s); the backlog also rules out one-person minimum short-link capacity and bus-only
reservations, and `reservationRefused` (kept 2026-11-16) covers one-body-on-link storage only for tram-swept links, not
a bus behind a queue. The geometry here is not different in kind from 4660: the guard would move the wait to the node
161 stop line, from where the bus would queue back into the signalised junction, and it would still need the same
downstream-room prediction. No candidate is proposed for this cluster. A different approach would have to predict
storage before the stop line, which is the same admission decision; the tail entry above is the only cheap
improvement, and it addresses only the post-release curb state.

### Connector sweep against third-arm zebras (seed 131)

The geometrically general fix is a build-time sweep in `js/road-network.js`, next to `configureCompoundCrossings`:
for every movement, sample its connector with the widest car body plus a 0.3 m walker margin, and test every crossing
track at the movement's source node, not only the `sides` peer of a shared crossing. When the body reaches a track
whose side is neither `e.inSide` nor `m.to.outSide`, set `move.crossing = { node, side }` and add a `crosswalkTails`
entry on the target edge. This is justified at node 1270: the side-0 zebra's curb-to-curb line
(−57.59, −296.28) → (−50.49, −289.17) crosses the straight 3238 → 4513 connector's 18.18 m curve, and the
sampled body reaches it, while the current checks only name sides 1 and 2. `move.crossing` makes
`turnCrossingOccupied` hold the car at entry while a walker is on the paint, and the tail entry keeps the reservation
after entry. The same sweep reaches 130 movement/crossing pairs in the static benchmark scan (all currently without
`move.crossing`), so it is broader than one junction; that count comes from one world built with seed 61's random
stream only, not from every seed or the furnished world. The rejected Jeżyce experiment (the same body sweep applied to
every non-straight move lengthened 718 connectors with no acceptance gain) is the reason to scope it to crossings
outside the movement's own two sides, or to straight moves at skew nodes, and to measure it with
`node tools/accept-traffic.mjs --base HEAD`. Unlike the tail-only change, this one alters vehicle entry decisions and
will re-time traffic.

## Limits and reproduction

The counts are the audit's rigid boxes at 15 fps over five minutes per district. The benchmark omits the furnished
scene's landmarks, bridges and street furniture, so it cannot by itself establish a rendered collision; the 2026-12-02
record's furnished replays and the browser checks in the backlog remain the visual evidence. Walker ids come from the
`traffic.peds` index and can be reused after a respawn; they identify the slot at the minimum, not necessarily one
continuous person between encounters. The static sweep is a sampled diagnostic, not a proof: it uses the widest car
(2.8 m half length, 1.01 m half width) plus 0.3 m, 0.25 m samples, and curb-to-curb crossing lines only.

Only the stock audit commands printed at the three traces reproduce from a clean checkout. They re-run the same world,
seed, district and focus point and print the same times, minima and speeds. The decision traces themselves do not: they
need scratch instrumentation that is not in the repository.

- A copy of the tree at `/private/tmp/oc-walker-survey-replay`.
- Logging added inside `js/traffic.js` `mayCross`, `mayEnter`, `refuse`, `claim`, `pedestrianOn`, `zebraBeyond` and
  `buildOccupancy` (including the connector branch and the `crosswalkTails` test); the functions are otherwise
  unchanged.
- `benchId` assigned from the `traffic.peds` index, and the audit's negative-clearance callback extended to log the
  walker's `benchId`, node, side, group, track station and speed with the vehicle's edge, station, connector station,
  half length and wait reason.

The copy changes no simulation input and reproduced the stock minima and counts. The `BENCH_TRACE`, `TRACE_CAR`,
`TRACE_WALK`, `TRACE_NODE`, `TRACE_NODE2`, `TRACE_T0` and `TRACE_T1` variables exist only in that copy, not in the
repository. The census wrapper that adds the walker id and node/edge ids to the stock JSON is also scratch. The table
analysis and static counts come from `.agent-task/analyze-census.mjs`, `dump-crossings.mjs` and `scan-sweeps.mjs`
(untracked). The commands below document that scratch setup; only the stock commands at the traces are rerunnable.

```sh
node .agent-task/analyze-census.mjs
BENCH_FURNISHED=0 node .agent-task/scan-sweeps.mjs
cd /private/tmp/oc-walker-survey-replay
BENCH_TRACE=1 TRACE_CAR=207 TRACE_WALK=151 TRACE_NODE=161 TRACE_NODE2=4751 \
  TRACE_T0=150 TRACE_T1=166 BENCH_FURNISHED=0 \
  node tools/audit-walker-clearance.mjs --only dworzec --seed 73 --json
BENCH_TRACE=1 TRACE_CAR=201 TRACE_WALK=261 TRACE_NODE=3457 TRACE_NODE2=3171 \
  TRACE_T0=144 TRACE_T1=156 BENCH_FURNISHED=0 \
  node tools/audit-walker-clearance.mjs --only wilda --seed 79 --json
BENCH_TRACE=1 TRACE_CAR=21 TRACE_WALK=290 TRACE_NODE=1270 TRACE_NODE2=1270 \
  TRACE_T0=22 TRACE_T1=30 BENCH_FURNISHED=0 \
  node tools/audit-walker-clearance.mjs --only stare --seed 131 --json
```

## Outcome

The tail reservation is now kept inside the next connector: `js/traffic.js` `buildOccupancy` hoists the centre
station `s = v.conn ? e.len + v.cs : v.s` and applies the generic `s < v.half - e.setbackFrom` rule after both
branches, so bus 201 keeps node 3457 side 1 while its centre is in the 8591 → 3171 connector. The single-seed
Wilda check changes from 2 18 m bus near passes and 1 overlap (−0.21 m at 149.9 s) to 0 and 0; the walker at the
curb waits until the bus leaves the 8.83 m link at about 150.9 s, and the curb walkers on that track keep ≥ 1.64
m from the bus body.

In the 20-seed acceptance run (`node tools/accept-traffic.mjs --base HEAD --jobs 4`, HEAD b513f54, 5 min, 15
fps), walker overlaps are 120 → 120 (mean diff 0, 95 % CI [−0.5, +0.45]), walker passes < 0.5 m 428 → 423
(−0.25, [−1.4, +1.05]), 18 m bus near passes 33 → 24 (−0.45, [−1, +0.1]), holds > 120 s 22 → 20, deadlocks 1 →
1, max wait 2196 → 2183 s and overall km/h 304.4 → 303.5 (−0.05, [−0.14, +0.05]). Every row is within noise, no
new deadlock pattern appears, and the run exits 0. Seed 79's 18 m bus near passes over the eight audit districts
fall 3 → 0 while its per-seed overlap row moves 7 → 8 (cars and trams, within noise); seed 73 is unchanged at 23
passes and 10 overlaps.
