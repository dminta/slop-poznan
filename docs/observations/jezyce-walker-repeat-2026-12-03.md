# Repeated Jeżyce vehicle–walker overlaps — 2026-12-03

At `e4ebb167276ece5127d999e7d20787fef8dde381`, rerun the previous 20 acceptance seeds in the default reduced
benchmark, restricted to Jeżyce (focus −2056, −391), five minutes at 15 fps, 20 s warmup, with tram → traffic →
sample update order:

```sh
for seed in 61 67 71 73 79 83 89 97 101 103 107 109 113 127 131 137 139 149 151 157
do
  BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only jezyce --classify-overlaps --seed "$seed" --json
done
```

The road-vehicle total remains 16 encounters: 13 curb-extension-only, one roadway-only and two mixed. The three
roadway-involved encounters all have minima within 0.4 m of (−2028.8, −531.3), as in the
[earlier classification](walker-clearance-residual-2026-12-01.md#surface-classification-across-the-acceptance-seeds-2026-12-02).
The counts below refer to negative-clearance frames with the vehicle above 0.5 m/s, not independent collisions.

| Seed | Vehicle / pedestrian slot | Minimum time, clearance, vehicle speed | Roadway / extension frames |
|---|---|---|---|
| 113 | car 22 / 227 | 138.27 s, −0.326 m, 9.09 m/s | 5 / 1 |
| 149 | car 10 / 215 | 239.40 s, −0.376 m, 8.11 m/s | 6 / 0 |
| 157 | car 30 / 267 | 260.33 s, −0.15 m, 8.14 m/s | 4 / 1 |

## Decision replay

For each seed the stock per-frame trace can be independently reproduced with:

```sh
BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only jezyce --seed 113 --log -2028.8,-531.3
BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only jezyce --seed 149 --log -2028.8,-531.3
BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only jezyce --seed 157 --log -2028.8,-531.3
```

For the decision replay, use a scratch copy of the tree and assign `benchId` by index to `traffic.peds` beside the
vehicle ID assignment in the audit. Expose the quiet console in `tools/bench-world.mjs`. Wrap `mayCross`, `mayEnter`
and `pedestrianOn` to log their results along with `clock`, actor ID, node, side and crossing counts where applicable.
In `claim`, after `e` and `f` are assigned, log this input from the occupancy rebuild:

```js
if (e.to.id === 4697 && v.conn && [22, 10, 30].includes(v.benchId)) {
  console.log('CLAIM', { clock, id: v.benchId, cs: v.cs, half: v.half, setback: e.setbackTo,
    crosswalkEnd: v.conn.crosswalkEnd, limit: v.half + (v.conn.crosswalkEnd ?? e.setbackTo + CROSSWALK),
    inSide: e.inSide, outSide: f.outSide });
}
```

In the audit's per-frame log, add the pedestrian ID, track position, waiting state and `roomCause`, and the vehicle's
edge, move and connector station. Keep the decision logs in frame order ahead of these post-update pose samples.
The logging-only replays reproduce the stock minima. Seed 113's decision trace used `--minutes 2.4`.

All three cars take the same right turn, 5001 → 4697 → 4703, on lane 0. Each pedestrian approaches side 1 of node
4697, on the same 19.305 m track, moving toward decreasing `t`. The cars have already committed and are in the
23.343 m connector when the pedestrians approach. `mayCross` initially returns false with side 1 reserved. The
following table shows the first call returning true, and the same frame's `claim` input:

| Seed | Time | Connector `cs`; incoming-side release threshold | `crossing` by side | Pedestrian `t` / 19.305 m |
|---|---:|---:|---|---:|
| 113 | 137.60 s | 9.188 m; 8.85 m | [0, 0, 1] | 17.918 m |
| 149 | 238.47 s | 8.440 m; 8.28 m | [0, 0, 1] | 18.005 m |
| 157 | 259.47 s | 9.232 m; 8.85 m | [0, 0, 1] | 17.705 m |

`claim` keeps the incoming side only while `cs < half + (conn.crosswalkEnd ?? edge.setbackTo + CROSSWALK)`.
Here `conn.crosswalkEnd` is absent, `setbackTo` is 1.75 m, and the fallback is 6.05 m before adding vehicle half-length
(2.8, 2.23 and 2.8 m). On each frame in the table, the occupancy rebuild drops side 1 while retaining outgoing side 2.
Later in that frame `mayCross` checks side 1, finds its reservation gone and returns true. Subsequent sampled poses
show them walking onto the roadway as the turning boxes still sweep across their centres. For seed 113 the first
negative sample is 138.00 s, the last 138.33 s; at the minimum the pedestrian is `t = 16.922 m`, moving at 1.50 m/s,
`waiting = false`, with empty `roomCause`. The car is `cs = 16.312 m`, still in the connector. Seed 149's negative
samples run 239.07–239.40 s, seed 157's 260.13–260.40 s; all three have the same side and movement.

This is evidence of a release threshold too short for this turn's swept box in the reduced fixture. It differs from
Centrum, where an 18 m bus entered a *subsequent* connector and the ordinary-edge tail reservation was lost, and from
Kaponiera, where the original turn checked a different junction from the zebra owner before commitment. Here the
vehicle and pedestrian use the same node and the reservation exists initially. The audit's stored `held` is `room`
for seed 113 and `pedestrian` for the other two. All three have an empty `waitReason` at the minimum. The decision
log catches earlier `pedestrian` refusals in seeds 149 and 157. Its filtered window omits the original `room` refusal
in seed 113; successful `mayEnter` calls preserve the stored label.

The audit projects the walker's centre along the owning zebra's curb-to-curb span, and tests it against a rigid
oriented vehicle rectangle. It does not test rendered meshes or articulated bodies. The first and last crossing-track
extensions and a nearby corner make the surface classification a modeled curb boundary, not a furnished-scene visual
collision test. The negative roadway samples establish overlap in this model, not visible mesh contact. The reduced
fixture omits some scene colliders and furnishing, so its repeated seed frequency cannot be generalized to the
production scene. The controlled furnished check below addresses geometry and decisions for one recorded sequence.
A future fix needs a regression for the incoming-side swept path and paired traffic acceptance.

## Furnished geometry and controlled pose replay

A clean `git archive e4ebb16` copy was used; the replay did not use the other working-tree changes. Stock
`buildWorld({ furnished: true })` with its default runtime signal heads retains this movement and crossing. Compared
with `buildWorld({ furnished: false })`, the same 5001 → 4697 → 4703 lane-0 right turn has the same connector
control points and 23.343128 m length, incoming setback 1.75 m, sides 1 → 2, `out[0] = 0`, and no
`conn.crosswalkEnd` or additional `move.crossing`. Edge IDs differ (6898/6296 reduced, 6906/6304 furnished), so the
node endpoints, not edge IDs, identify the movement. Both worlds have the same side-1 zebra curb endpoints
(−2036.794809, −543.876628) and (−2027.941536, −531.392519), and the same 19.304685 m crossing track starting at
(−2038.563524, −545.074187). These are headless furnished geometry checks, not a rendered-world inspection.

For seed 113, a logging-only reduced audit saved car 22 and walker 227's **post-update** poses every 1/15 s from
137.47 to 138.60 s, including `cs`, x/z, yaw and yaw offset, box half sizes, and the walker's x/z, `t`, speed and
waiting state. In each stock-built world, a scratch-only diagnostic exposed the original `buildOccupancy` and
`mayCross` functions. With all other vehicles initially unplaced, it assigned car 22 the world-local incoming edge,
movement, lane 0 and connector, and walker 227 the world-local node, side 1, group and crossing track. At each saved
pose it rebuilt occupancy, called `mayCross`, and calculated the audit's signed point-to-oriented-rectangle clearance.
The saved poses were injected independently: the replay does **not** simulate the reaction to an alternative decision.
It also does not establish that the same random-seed encounter naturally occurs in furnished traffic.

| Post-update sample (s) | `cs` (m) | Side counts after rebuild | `mayCross` | Walker `t` (m) | Box clearance (m) |
|---:|---:|---|---|---:|---:|
| 137.467 | 8.515 | [0, 1, 1] | false | 17.981 | 3.178 |
| 137.533 | 9.188 | [0, 0, 1] | true | 17.918 | 2.510 |
| 138.000 | 13.826 | [0, 0, 1] | true | 17.321 | −0.002 |
| 138.267 | 16.312 | [0, 0, 1] | true | 16.922 | −0.326 |
| 138.333 | 16.907 | [0, 0, 1] | true | 16.822 | −0.138 |
| 138.400 | 17.489 | [0, 0, 1] | true | 16.722 | 0.469 |

Both worlds produced identical values in every sampled row. The replay calls the decision functions on post-update
poses, so its first true is labeled 137.533 s; the original simulation uses that pose in the next frame's occupancy
rebuild, explaining the earlier decision trace's 137.600 s. Calling `mayCross` after the walker has already stepped off
is a counterfactual probe of the same counters, not a claim that the simulation actually asks it on every listed row.
The fallback release is `2.8 + 1.75 + 4.3 = 8.85 m`. For this recorded pose sequence alone, a strict `cs < limit`
reservation must exceed the last negative sample's `cs` (approximately 16.907 m). This sampled lower bound leaves
the continuous clearance endpoint unresolved, and holding longer would itself alter walker motion. This shows why
just checking the incoming lane's ordinary zebra band is insufficient for this turning box; it does not establish a
universal offset or a complete fix. A general criterion would need to account for the actual swept footprint against
the protected crossing, vehicle dimensions, later connector/edge tails, sampling gaps and resulting traffic behavior.

To reproduce, archive the base into a scratch directory, then add a logging-only block immediately after the
`traffic.update` call in `tools/audit-walker-clearance.mjs` and run the command below. Serialize the listed
fields from `traffic.cars[22]` and `traffic.peds[227]` for `137.4 < time < 138.6`. In the scratch
`tools/bench-world.mjs`, replace `let trafficSource = js('traffic.js');` with a source replacement that adds
`debug: { buildOccupancy, mayCross },` immediately before the returned `group, update` fields. Build each world and
select `e`, `f`, `move`, and `conn` by the endpoint IDs and lane as above; use this per-pose core (with `q` a saved
frame and `p.route` set to the side-1 crossing track):

```js
Object.assign(v, { edge: e, move, lane: 0, out: move.out[0], conn, yielding: false, waitReason: '', pedWait: 0 });
Object.assign(p, { node: e.to, side: 1, group: zebra.group, route: zebra.tracks[0] });
Object.assign(v, q.v);
Object.assign(p, q.p);
traffic.debug.buildOccupancy();
const counts = [...e.to.crossing];
const allowed = traffic.debug.mayCross(p);
// Apply boxClearance from the audit to p.x/p.z and v.x/v.z/yaw + yawOffset/half/halfWidth.
```

```sh
BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only jezyce --seed 113 --minutes 2.32
```

The furnished fixture includes city-grid sidewalks and furnishing but uses inert rendering stand-ins and omits some
browser-scene colliders. Rigid box versus walker centre is not a mesh or physical-contact test. No browser check or
traffic acceptance run was performed; neither the replay nor its sampled bound is an acceptance result.
