# Residual vehicle–walker overlaps — 2026-12-01

The 134 in [the bus-yield record](bus-yield-2026-12-01.md) counts **road vehicle–walker encounters**, not
walker–walker overlaps. `tools/audit-walker-clearance.mjs` measures the signed distance from a walker's centre to
a rigid oriented vehicle rectangle. It includes a placed walker with `p.node` and `!p.waiting`, including the 2 m
track extensions behind the curb, and records the minimum only while the vehicle exceeds 0.5 m/s. An encounter ends
2 s after the pair last comes within 3 m. Cars and both bus classes make up 134; tram encounters are a separate metric.
Negative distance means the centre lies inside that box, not that rendered meshes were tested.

## Seed 61: three trace replays

The working audit was rerun with default 15 fps, five minutes and seed 61 from the 20-seed acceptance set. A second
run of each named district recorded the same vehicle and walker positions around the event, using the audit's seed,
focus and update order. Chrome 158, WebGPU high, midday, 1280 × 720: the recorded oriented rectangle (red) and walker
centre (cyan) were projected onto the rendered city from directly overhead. These are annotated **headless trajectory
reconstructions**, not live browser actors: the benchmark omits parts of the furnished scene and the projected box
is the audit's rigid box, not a rendered body. Nine frames at three times per event were inspected; no page-console
warnings, errors or exceptions. Scratch data, scripts and images are in `.agent-task/` (not committed).

| District, vehicle / walker | First negative frame; minimum | What the trace and annotated scene show |
|---|---|---|
| Jeżyce, car 37 / walker 108 | 85.67 s, −0.063 m; 86.00 s, −0.413 m at 5.07 m/s | The car slows from 5.9 m/s at 81 s to 0.3 at 83 s while held for a pedestrian, then enters its turn and accelerates. The walker finishes a crossing and returns onto another track of node 2784. The overlap begins at `t = 1.40 / 7.8 m`, inside the 2 m curb extension; at the minimum `t = 1.59 m`, speed 0.32 m/s. The trace reports `held = pedestrian` while on the connector. The reconstructed point is by the junction corner; different furnished crosswalk geometry limits a direct zebra comparison. |
| Kaponiera, car 84 / walker 2 | 45.53 s, −0.153 m; 45.67 s, −0.739 m at 8.07 m/s | The walker moves at 1.44 m/s at `t = 11.93 / 16.8 m`, more than 2 m from either track end. The car is turning right in the connector of node 155, travelling to node 154, while the walker is on a crosswalk owned by node 3729. The mapped rectangle and point overlap on the painted zebra. See the [decision trace](#kaponiera-decision-trace-2026-12-02) for the crossing geometry, yield calls and source of the stored `room` label. |
| Stare Miasto, van 34 / walker 90 | 75.67 s, −0.165 m; 75.80 s, −0.451 m at 5.02 m/s | The walker enters the track at 75 s, slows to 0.31 m/s and then waits; the van is in a connector at node 1251. At the minimum the walker is `t = 6.21 / 7.8 m`, 1.59 m from the end, in its curb extension. The annotated centre lies near the corner of the painted zebra; `held` is empty. The trigger for its late stop has not been traced. |

The first and third events show that a counted overlap can occur in a curb extension, but neither proves the rendered
person is safe from the vehicle. The Kaponiera example is on the roadway and cannot be dismissed as curb-only.
The screenshots do not prove an actual rendered collision or a frequency for either mechanism.

## Independent queue traces

Two more headless traces from the same acceptance seed set show a distinct queue-state mechanism. At Centrum node
1875, seed 71, vehicle 42 (8.30 × 2.48 m) turns right past walker 87, stopped 0.98 m from the end of a 12 m track;
`roomCause = curbQueue`, `waiting = false`, speed 0. The walker centre is inside the box for five frames at
86.73–87.00 s, minimum −0.070 m at 6.29 m/s. At Kaponiera node 160, seed 67, 18 m bus 207 turns right past walker 330,
stopped 0.98 m from the end of an 11 m track with the same `curbQueue` / `waiting = false` combination; seven negative
frames, minimum −0.095 m at 226.80 s and 5.33 m/s. These are headless results, without browser reconstruction; the
bus box is rigid. The flag filter therefore admits some stationary curb-queue walkers, but the rigid vehicle box
also reaches their centres. Source traces: `.agent-task/w71detail.jsonl`, `.agent-task/w67bus.jsonl`.

## Kaponiera decision trace (2026-12-02)

The stock audit at `83bec6d` reproduces the encounter in the default benchmark world at 15 fps. It reports car 84
at 45.7 s with −0.74 m clearance and `held: "room/"`. The first negative clearance sample is at 45.53 s.

```sh
node tools/audit-walker-clearance.mjs --only kaponiera --seed 61 --log -1688,56
```

The decision replay used the same seeded world, focus (−1464, 88), time step and tram → traffic → sample order.
A scratch copy of the headless loader logged return values from `mayCross` for `traffic.peds[2]` and from
`mayEnter`, `pedestrianOn`, `zebraBeyond` and `pedsOut` during `drive` for `traffic.cars[84]`. Car decisions
read the walker lists from the preceding pedestrian update. The clearance and positions below are post-update
samples, after both actors moved.

| Time | Recorded decisions |
|---|---|
| 37.47–38.80 s | Walker 2 approaches the curb of node 3729, side 0. Every `mayCross` call returns true through 38.53 s. The node is unsignalised, the side has zero crossing reservations and `approach[0]` is empty. The only configured approach at 3729 is edge 7131, on side 1. At 38.80 s the walker passes the near curb and first enters the roadway portion of the zebra. |
| 44.27–44.33 s | Car 84 is on edge 143 (152 → 155), turning onto edge 144 (155 → 154). Both uncommitted `mayEnter` decisions query `pedestrianOn(155, …)` for sides 0 and 1 and find empty walker lists. `zebraBeyond` returns false immediately because node 154's walker list is empty. The replay evaluated the stopping predicate separately and found that the car could also stop within the available distance on the 23.67 m exit link. Entry is allowed, and the car commits at 44.33 s, 6.17 m from the line. `claim` reserves node 155's incoming and outgoing sides at commitment. |
| 45.13 s | The committed `mayEnter(v, 0)` returns true at the line and the car enters the 11.48 m connector. The car still holds node 155's incoming and outgoing reservations. The walker is already crossing at 3729, which still has zero reservations. |
| 45.67 s | `pedsOut` calls `pedestrianOn(155, 1, …)` with 2.33 m before the nominal exit zebra's braking point and returns false. `zebraBeyond` again returns false for node 154. The walker is in `3729.walkers` with no peer sides. `waitReason` is empty and the connector speed cap binds at 7.55 m/s, giving −1.20 m/s². The last `room` refusal was at node 4737 at 16.07 s, and successful entries leave `held` untouched. |

Across ten negative samples at 45.53–46.13 s, walker 2 advances from 9.74 to 10.61 m along the 12.80 m
curb-to-curb zebra band, 0.75 m off its centreline within the 2 m half-depth. At the minimum, the walker is
2.87 m from the far curb, moving at 1.44 m/s with `waiting = false` and an empty `roomCause`. The rectangle reaches
the walker on the roadway portion of the crossing. The pedestrian and vehicle checks use different node/side
records even though the car sweeps through the zebra. The pre-commit entry checks already miss that record, and
the reservations at 155 never reach 3729 in this encounter.

The replay isolates one roadway mechanism in the default headless fixture. The [furnished-world check](#kaponiera-in-the-furnished-world-2026-12-02)
follows the same turn and crossing into the production build. The other four samples remain separate diagnostic cases.

## Surface classification across the acceptance seeds (2026-12-02)

The walker's centre is projected along its active track's owning zebra, using the zebra's curb-to-curb endpoints.
That span is the modeled roadway for this audit. A centre beyond it is on the crossing track's curb extension,
which can be 1.6 m on a strip refuge or 2 m on a curb island. Each negative-clearance frame at vehicle speed
above 0.5 m/s is classified. A mixed encounter has at least one such frame in each place, even if its deepest
overlap is on a single side of the curb. The audit still tests the walker's centre against rigid vehicle boxes.

```sh
for seed in 61 67 71 73 79 83 89 97 101 103 107 109 113 127 131 137 139 149 151 157
do
  BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --classify-overlaps --seed "$seed" --json
done
```

The simulation and benchmark fixture are from `56bd595`. Each seed uses the eight focus points, five minutes,
15 fps, the 20 s warmup and the default benchmark world. The acceptance gate still counts all overlap
encounters for cars and buses.

The current fixture produced **133 road-vehicle overlaps**, compared with 134 in the original long-bus fix
record. All 20 seeds matched their existing acceptance metrics. There were 11 roadway-only encounters,
119 curb-extension-only and 3 mixed. Across those encounters, 140 overlap frames fell within the modeled
roadway span and 782 on curb extensions. Ten curb-extension-only encounters include 90 frames where the
walker was stationary with `roomCause = curbQueue`, including the two previously traced queue cases.

| Focus | Roadway only | Curb extension only | Mixed | Total |
|---|---:|---:|---:|---:|
| Jeżyce | 1 | 13 | 2 | 16 |
| Łazarz | 0 | 4 | 0 | 4 |
| Centrum | 2 | 2 | 0 | 4 |
| Kaponiera | 5 | 7 | 1 | 13 |
| Stare Miasto | 1 | 73 | 0 | 74 |
| Rataje | 0 | 9 | 0 | 9 |
| Wilda | 1 | 11 | 0 | 12 |
| Poznań Główny | 1 | 0 | 0 | 1 |
| **Road vehicles** | **11** | **119** | **3** | **133** |

| Vehicle | Roadway only | Curb extension only | Mixed | Total |
|---|---:|---:|---:|---:|
| Car | 7 | 106 | 2 | 115 |
| 12 m bus | 0 | 1 | 1 | 2 |
| 18 m bus | 4 | 12 | 0 | 16 |
| Tram (outside the acceptance gate) | 66 | 0 | 0 | 66 |

Five Kaponiera cars in seeds 61, 83, 101, 131 and 151 had their roadway minima within 1.7 m of the seed 61
trace. In Jeżyce, all three roadway-involved encounters had minima within 0.4 m of (−2028.8, −531.3), two
of them mixed. In Centrum, both roadway encounters were 18 m buses in seed 151 with minima at the same
rounded point (−935.5, 307.7). These locations identify candidates for decision replays. Only the seed 61
Kaponiera trace establishes the ownership mismatch.

## Kaponiera in the furnished world (2026-12-02)

Chrome 158 ran the production boot through tram initialization at WebGPU high with the pinned Three.js import
map. The probe then called the driver and walker decision functions with scripted actor states. It left the world
builders and their inputs intact, including landmarks, land use, buildings, canopies, bridges, street furniture,
the final road network, runtime signal heads, road paint and tram infrastructure. Both the stock and patched runs
reported zero console warnings, errors or exceptions during the probe.

The incoming link starts at (−1702.45, 67.25), turns at (−1688.10, 56.20) and exits towards (−1654.57, 47.85).
The active zebra runs from (−1695.22, 50.93) to (−1685.30, 59.03), owned on side 0 of (−1682.50, 43.10).
The production `RoadMarkings` mesh has a 4 m deep zebra strip with these same endpoints and a 1 m paint period.
No vehicle approach is registered on side 0. The turn and crossing coordinates match the reduced fixture even
though the generated approach ID on the owner's other side changes from 7131 to 7139.

The inner lane centre enters the 12.8 m curb-to-curb band 2.36 m into the connector and leaves at 6.60 m.
A 4.46 × 1.79 m rectangle sampled on connector tangents every 0.02 m reaches roadway track centres in both lanes.
The deepest sample is −0.895 m in the inner lane and −0.226 m in the outer lane, which passes beside the far end
of the zebra. The recorded walker position is 9.93 m along the roadway band and 0.75 m off its centreline.

A separate scan in the furnished benchmark checked 51 zebras with midpoints within 380 m of the Kaponiera
focus and 487 legal lane connectors whose turn nodes were within 460 m. With 0.1 m samples along the connectors and roadway
tracks and the same tangent-aligned car box, these two lanes were the only intersections with tracks owned by
a different junction. This scan excludes curb extensions and uses a single car size.

With the seed 61 walker position and car speed of 8.07 m/s, the stock driver committed in both lanes at 6.17 m
from the line, entered with the walker present and never reserved that zebra. Its exit-side and downstream zebra
checks returned false. The fix links this one movement to the existing crossing record. Both lanes now refuse
entry for the walker at 6.17 m and at the line. With the crossing clear, the same car commits and reserves the
zebra, so the walker waits. The claim stays through the turn and while the vehicle centre is less than half
its length along the exit link. A headless replay of the production car and bus poses, including the articulated
trailer, found at least 3.10 m clearance to roadway track centres at the hold line and 0.74 m from release onward
in both lanes. The regression test also checks that a driver waiting its turn still yields to someone already
crossing and that the owner's other side does not hold this turn.

The five-minute Kaponiera benchmark was rerun on seeds 61, 83, 101, 131 and 151, which previously had
roadway overlap minima within 1.7 m of the seed 61 location. After the change none of the five has an
overlap minimum within 4 m of (−1688, 58). Elsewhere in the district the same runs count one roadway
and two curb-extension road-vehicle overlaps, plus three roadway tram overlaps.

Against `5daaf6c`, the 20 paired acceptance seeds recorded 133 → 124 car and bus overlaps with walkers
(−0.45 per seed, 95% CI [−0.70, −0.20]). This aggregate includes the curb extensions. Every other gate was
within noise, including passes under 0.5 m (441 → 431), car–tram pairs (52 → 56), holds over 120 s
(34 → 21), deadlocks (1 → 1) and mean speed (+0.01 km/h). No new deadlock pattern appeared. Kaponiera
mean speed changed by +0.04 km/h and the other six districts' speeds matched in every paired run.

## Centrum seed 151 decision trace (2026-12-03)

At `1ee1aff`, the default benchmark reproduces both candidates independently:

```sh
BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only centrum --seed 151 --classify-overlaps --json
BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only centrum --seed 151 --log -935.5,307.7
```

Both runs use five minutes, 15 fps, the 20 s warmup, focus (−900, 178), seeded random stream and tram → traffic →
sample update order. The per-frame log places the minima for bus 201 at 42.47 s (−1.29 m, 1.82 m/s, 25 roadway frames)
and bus 209 at 120.13 s (−1.30 m, 1.81 m/s, 26 roadway frames); the JSON rounds the times to 42.5 and 120.1 s.
First/last negative frames are 41.73–43.33 s and
119.40–121.07 s respectively. Both involve pedestrian **slot 174**; a slot can be reused, so this does not establish
one continuous individual between the encounters.

For the decision replay, copy the tree to a scratch directory, assign `benchId` by index to all `traffic.peds` at
world creation, and instrument `mayCross`, `mayEnter` and `refuse` in `js/traffic.js`; use the same audit command and
world, exposing the loader's normally quiet console. Log arguments, return values, `clock`, node crossing counts,
approach IDs, vehicle edge/connector and `held`. In `buildOccupancy`, log `v.s` or `e.len + v.cs` and
`v.half - e.setbackFrom` for the two buses on edge 9261. Also log the post-update walker and bus poses in the audit's
negative-clearance callback. This preserves the update order: vehicle decisions see the preceding pedestrian update.
The replay was repeated with these logging-only changes and reproduced the stock minima and counts. The scratch copy
is not part of the production simulation.

The walker is on side 0 of node 5958, on a 9.85 m track crossing a 5.85 m curb-to-curb zebra from
(−936.60, 304.01) to (−935.98, 309.82). At each minimum the centre is (−935.45, 307.71), moving at 1.69 m/s,
`waiting = false`, with an empty `roomCause`; its projection is 3.80 m from the first curb. Both buses go straight
through 5438 → 5958 → 473 → 474. They enter the connector at 5958 at 36.67 / 114.13 s with `mayEnter` true
and a commitment already set. Node 5958 side 0 is reserved while each passes. At 40.40 / 118.07 s each committed
bus enters the next connector at node 473, from edge 9261 (5958 → 473, 9.54 m) towards edge 429. Both
`mayEnter(v, 0)` calls return true. At the unsignalised zebra, `mayCross` checks side 0 and still returns false on
the entry frame with `crossing[0] = 1`. At 40.47 / 118.13 s it returns true with the count at zero and no
`approach[0]`. The walker then enters the roadway while the bus's rear still covers it. At the minima the bus is
in the next connector (`cs = −3.56 / −3.84 m`).

`buildOccupancy` reserves the previous crossing on an ordinary edge while `v.s < v.half - e.setbackFrom`. At
the next occupancy rebuild after entry, `e.len + v.cs` is still just 0.67 / 0.69 m on the old edge's scale, below
the 9 m threshold. With `v.conn` set, the ordinary-edge branch is skipped, and edge 9261 has no `crosswalkTails`
entry to retain the reservation. Thus the traced release explains why `mayCross` allows the walker despite the bus tail;
it is distinct from Kaponiera's missing cross-node turn-to-zebra ownership, where the original entry checks never
consulted the walker's node. Both minima report `held = room` with an empty current `waitReason`; the last actual
`room` refusals were at 24.33 / 99.47 s on 5440 → 5441, so that stored label is not the event's cause.

The audit's rigid 18 × 2.6 m rectangle is not a rendered mesh. As a secondary pose check, the existing simulated
trailer state at each minimum puts the point 1.13 / 1.14 m inside an oriented 6.8 × 2.55 m rectangle centred on
the trailer (`BUS_18_SPEC.rear` bounds). This is still a rectangular approximation, not a rendered collision.
No browser replay was performed. `BENCH_FURNISHED=1` with the first command produces no roadway overlaps for this
seed and district; the furnished world changes trajectories and spawns, so that result does not establish that the
mechanism is absent there. A subsequent [controlled furnished replay](centrum-furnished-crosswalk-2026-12-03.md)
reproduced the reservation release with a scripted bus state in the furnished benchmark geometry.
