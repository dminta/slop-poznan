# Centrum: controlled furnished crosswalk replay — 2026-12-03

At `e4ebb16`, a controlled headless replay confirms that the Centrum seed 151 reservation mechanism also exists in the
furnished benchmark geometry. This is a scripted state, not a naturally occurring furnished seed 151 encounter. The
furnished seed's five-minute run did not reproduce the original overlap; this replay asks whether the same road and
crossing still permit the underlying release. No rendered scene or mesh collision was tested.

`buildWorld({ furnished: true })` builds the city grid, sidewalks, street furniture and building colliders with the
original benchmark loader. As documented in that loader, landmark, bridge and outskirts colliders and the rendered
city are omitted. The corresponding straight edge is **9270**, from node 5958 to 473, length 9.53915 m, with one lane,
`setbackFrom = 0`, `outSide = 0`, and no `crosswalkTails`. Its straight move leads to edge 430 through a 1.36725 m
connector. Side 0 of node 5958 is unsignalised, has no incoming `approach`, and its zebra endpoints are
(−936.60235, 304.00707) and (−935.97914, 309.82378), matching the bare trace. The bare edge was 9261 and its next
edge 429; IDs alone are not stable across these world variants.

All other cars and buses were removed from the occupancy calculation. An 18 m bus (`half = 9`) was put on lane 0 of
edge 9270 with the straight move selected; a waiting pedestrian query used the actual zebra's node, side and group.
The bus was advanced continuously along the edge in 0.02 m steps from `s = −15` to 0.67 m. At every step the original
`locate` and `updateBusTrailer` computed its body and articulated trailer pose. This straight-line approach is a
controlled initialization, not the actual history of the seeded bus; it starts before the edge and extrapolates its
lane, so it does not reconstruct the preceding connector. The following states use the original `buildOccupancy` and
`mayCross`, exposed only in the scratch copy:

| State | Previous-edge coordinate | `crossing[0]` | `mayCross` | Trailer clearance to recorded walker point |
|---|---:|---:|---|---:|
| Ordinary-edge control at release coordinate | `s = 0.67 m` | 1 | false | +3.13 m |
| In next connector, same pose | `cs = −8.86915 m`, so `len + cs = 0.67 m` | 0 | true | +3.13 m |
| Continued to bare trace minimum | `cs = −3.56 m` | 0 | true | −1.27 m |

The transition changes only the logical connector state and leaves the pose unchanged. The ordinary-edge condition
`v.s < v.half - e.setbackFrom` holds (0.67 < 9 m); once `v.conn` is set that branch no longer runs, and there is no
tail entry for this crossing. The next connector's own claim concerns node 473, not node 5958. `mayCross` consequently
returns true. At release the bus still straddles the zebra: its centre is (−933.394, 307.485), heading approximately
(0.9943, −0.1065), and the rear of the 18 m envelope extends well behind the zebra. The articulated trailer itself
has not yet reached the recorded walker point at that moment; the body of the front section spans the crossing. As the
bus continues, the *simulated trailer pose* reaches the recorded point (−935.45, 307.71): at `cs = −3.56` its centre
is (−936.666, 307.835), yaw 1.67825 rad, and the signed point distance to the 6.8 × 2.55 m oriented rear rectangle is
−1.27 m. At this scripted pose the rear envelope covers the bare trace's walker point while `mayCross` still permits
entry. The probe holds the query at the crossing and uses the bare trace's point only for the clearance measurement.

## Reproduction

Make an independent copy of the `e4ebb16` tree in `/private/tmp/centrum-furnished-replay`. In its `js/traffic.js`,
add `buildOccupancy, mayCross, locate, updateBusTrailer,` to the returned object of `createTrafficSystem`; do not
change those functions. Run the following as `replay.mjs` in that copy with Node 22+:

```js
import { buildWorld } from './tools/bench-world.mjs';
const { traffic, network } = buildWorld({ furnished: true });
const e = network.edges[9270], v = traffic.buses[0];
const walk = traffic.crosswalks.find(c => c.node === e.from && c.side === 0);
const p = { node: e.from, side: 0, group: walk.group };
for (const a of [...traffic.cars, ...traffic.buses]) a.edge = null;
Object.assign(v, { edge: e, lane: 0, move: e.moves[0], out: 0, conn: null, trail: null,
  commit: null, claimed: false, dl: 0, dlv: 0, speed: 1.82, trailer: null });
const conn = network.connector(e, 0, v.move.to, 0), point = { x: -935.45, z: 307.71 };
function pose() {
  traffic.locate(v);
  traffic.updateBusTrailer(v, Math.atan2(v.tx, v.tz));
}
function signed(t) {
  const dx = point.x - t.x, dz = point.z - t.z, s = Math.sin(t.yaw), c = Math.cos(t.yaw);
  const a = Math.abs(dx * c - dz * s) - 1.275, b = Math.abs(dx * s + dz * c) - 3.4;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0);
}
function show(label) {
  traffic.buildOccupancy();
  console.log(label, { s: v.s, cs: v.cs, count: e.from.crossing[0], mayCross: traffic.mayCross(p),
    x: v.x, z: v.z, tx: v.tx, tz: v.tz, trailer: v.trailer, clearance: signed(v.trailer) });
}
for (let s = -15; s < 0.67; s += 0.02) { v.s = s; pose(); }
v.s = 0.67; pose(); show('edge');
v.cs = v.s - e.len; v.conn = conn; pose(); show('connector');
for (let cs = v.cs + 0.02; cs < -3.56; cs += 0.02) { v.cs = cs; pose(); }
v.cs = -3.56; pose(); show('later');
console.log({ len: e.len, tails: e.crosswalkTails, to: v.move.to.id, connLen: conn.len,
  zebra: [walk.ax, walk.az, walk.bx, walk.bz], approach: e.from.approach[0] });
```

## Trailer-based reservation

Extending the ordinary reservation through the next connector with the nominal 9 m vehicle half-length removed
the two seed 151 events, but the controlled furnished check still reopened the zebra at the 9 m threshold. The
recorded walker point was 1.246 m inside the articulated trailer rectangle at that position, and the trailer
still intersected the walking track. The nominal threshold was discarded for this fix.

A separate nominal geometry scan found 22 legal lane movements in each benchmark world with a zebra behind the
incoming edge and `edge.len + connector.len < 9 - edge.setbackFrom`. For example, on the furnished unsignalised
transition from edge 49 to edge 50 at approximately (2613.7, 1687.6), a controlled `leave()` dropped the reservation with
0.480 m remaining to its threshold. That probe did not reproduce a naturally occurring encounter. It shows where
a wider reservation change would need to follow the vehicle onto the next edge.

The crossing builder marks the 5958 → 473 edge by junction coordinates and zebra side. When an articulated bus
enters the next connector from that edge, it preserves the reservation through `leave()`. The occupancy rebuild
projects the simulated 6.8 × 2.55 m trailer rectangle and the zebra band onto the original edge direction. The
reservation ends once the whole trailer lies beyond the band in that projection. Reusing the bus slot clears the
reservation in `place()`. Ordinary vehicles and other crossings keep their existing rules.

The controlled furnished replay used the original `enter()` and `leave()` with the same bus pose progression as
above. The counter held at 1 on entry and just before `leave()` and fell to 0 once the trailer cleared the band.
In the sampled straight trajectory the trailer's projection still extended 1.012 m into the band 1 mm before
`leave()` and was clear of it by 0.307 m 1 mm after. The test in `tests/traffic.test.cjs` also keeps the claim
across handoff when the trailer pose still overlaps the band. These measurements use the simulated trailer pose
and a rectangular envelope. Browser verification remains open.

The reduced five-minute Centrum seed 151 audit now produces zero roadway overlaps. It reports one separate
curb-extension overlap at (−862.2, 481.1). The two original roadway overlaps remain reproducible on `e4ebb16`.

```sh
BENCH_FURNISHED=0 node tools/audit-walker-clearance.mjs --only centrum --seed 151 --classify-overlaps --json
```

Paired traffic acceptance against `e4ebb16` on the 20 default fresh seeds returned exit code 0. Road-vehicle
overlaps with walkers fell from 124 to 122 and passes within 0.5 m from 431 to 429 (both −0.10 per seed,
95% CI [−0.30, 0.00]). The changes in these counts came from seed 151. Car–tram pairs stayed at 56, holds
over 120 s at 21 and deadlocks at 1, with no new deadlock pattern. In seed 151, Centrum's reported mean
speed was 13.5 → 13.6 km/h. The results show no statistically clear regression on the acceptance gates.

```sh
node tools/accept-traffic.mjs --base e4ebb16 --jobs 10
node --test --test-concurrency=6 tests/
```

All 785 tests passed. The new reservation test fails on `e4ebb16` because the counter is zero while the
trailer still overlaps the zebra. The tested traffic tree hash is `76d64d219f0d116fe75c135872d7336cf2841e30`.
