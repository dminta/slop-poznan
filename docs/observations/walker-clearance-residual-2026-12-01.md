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
| Kaponiera, car 84 / walker 2 | 45.53 s, −0.153 m; 45.67 s, −0.739 m at 8.07 m/s | The walker moves at 1.44 m/s at `t = 11.93 / 16.8 m`, more than 2 m from either track end. The car is turning right in the connector of node 155, travelling to node 154, while the walker is on a crosswalk owned by node 3729. The mapped rectangle and point overlap on the painted zebra. At the minimum, the moving car's stored `held` field reads `room`. That label alone does not establish what the driver evaluated on this frame. Node 155 is at (−1688.1, 56.2), node 3729 at (−1682.5, 43.1); the latter crossing spans (−1695.2, 50.9) to (−1685.3, 59.0). `pedsOut` examines the connector's own node and `zebraBeyond` the following edge's destination; this different-node crossing is a plausible missing conflict, requiring a targeted trace of the decision before proposing a rule. |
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

No traffic rule was changed. A complete audit should separate roadway from curb-extension encounters, then trace
connector crossings owned by nearby nodes and the queue state before considering a behavioural change. Five examples
are diagnostic samples and cannot explain all 134 encounters.
