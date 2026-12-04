# Jeżyce seed 61 deadlock at link 4685 (-2069, -470) — 2026-12-04

**Diagnosis only; no game, test or world change.** On `b5e2e70` a plain five-minute run of seed 61 (one of the 20
fresh acceptance seeds) reproduces the only deadlock in the cached 20-seed baselines: Jeżyce, **1 deadlock, 89 s at
t 221**. The loop is car #39 (`oncoming`) → the opposite arm's in-box left-turner #43 → bus #204 (`car`, behind tram
2's standing proxy) → tram 2 (`car`, behind #39's body) → #39. The closing edge is the opposite-approach box check in
`mayEnter`, not `reservationRefused`. No traffic rule breaks the loop: it ends at t ≈ 222, when the blocked tram's
`stuck` reaches the headless benchmark's 90 s retirement and the tram is removed. The backlog line "every deadlock is
in Kaponiera" is true only for its eight historical seeds.

## Reproduction and result

```sh
node tools/bench-traffic.mjs --seed 61 --minutes 5 --only jezyce --trace -2069,-470 --trace-min 30
node tools/bench-traffic.mjs --seed 61 --minutes 5 --only jezyce --watch -2069,-470
node tools/bench-traffic.mjs --seed 61 --minutes 5 --only jezyce --dump
```

The commands are reproducible on this tree (5 min, 15 fps, 20 s warmup). The first prints the per-second trace below;
the second samples the junction every 30 s; the third prints the worst junction at the end of the run, which is the
separate 171 s queue at (-2023, -448), not the cycle.

```
Jeżyce (Rynek Jeżycki)   50 cars   mean 11.8 km/h (moving 20.3)   stopped 41.9%   longest queue 6
  waits p50 / p90 / max 8 / 24 / 172 s   held >60 s 17   >120 s 5   deadlocks 1
  (-2069, -470)  give-way 3 arms  stopped 1410 car-s  through 11  max wait 140 s
    deadlock 59%, queue moving 28%, pedestrian 10%, tram: block 2%, none 1%, tram: stop 1%
  deadlocks (wait-for cycles, every member stopped > 30 s): 1
    3 vehicles, 89 s at t 221: #39 oncoming at (-2069, -470) (-2053, -461) S |
      #204 car in box at (-2069, -470) (-2060, -460) S | tram 2 car (-2041, -443)
  junction boxes with a car stopped inside > 20 s: (-2069, -470) 94 s
```

The benchmark's `oncoming` edge is coarse: `blocker('oncoming')` in `tools/bench-traffic.mjs` returns the oldest
waiter on the opposite approach's lane, here bus #204 (wait 93 s), while the vehicle the `boxBusy` test actually
checks is #43 (wait 92 s), one place behind #204. The cycle is four vehicles in the code and printed as three; both
descriptions close the same loop, and the geometric holder is named below.

## Geometry

The traced junction (-2069, -470) is the west end of the two 10 m links that the 2026-11-16 body-path reservation
guards. Edge **4685** runs (-2023, -448) → (-2069, -470) and carries #39; edge **4684** is the reverse and carries
#204's exit. Both lanes are `len` 10 m (#39 reads `s 7.2 / 10` at its far line in `--watch`). The junction's west approach
(-2100, -475) → (-2069, -470) has a 10 m lane too, with a 26.0 m straight connector into 4684 (bus #204) and a 32.7 m
left-turn connector to (-2062, -507) (car #43). Tram 2 approaches from the northeast behind #39; its mapped body band
covers 4684 (the proxy) and its swept corridor covers #39's body on 4685.

## Formation and release, per second

| t s | what the trace shows |
|---:|---|
| 116 | tram 2's proxy is already on 4684 at s 7.0; bus #204 is inside the junction, cs ≈ 20 / 26, waitReason `car` |
| 118 | #39 (left turn from the north arm into 4685) crosses 4685's stop line |
| 120 | #39 stops at s 7.2 / 10 on 4685, held `pedestrian`; tram 2 is at (-2050, -414), speed 6.8 m/s |
| 121 | #43 crosses the west arm's line as a left-turner; the box reads 2/0 and **#39 turns `oncoming`** |
| 127 | tram 2 reaches (-2041, -438), `car ... for #39`; the proxy on 4684 is at 8.2 m |
| 133–221 | the cycle and its queue stand: #42 `reserve` 88 s, #43 `car` 92 s, #204 `car` 93 s, #39 `oncoming` 102 s, tram 2 stuck 89 s |
| 222 | tram 2 is gone from the population; its 4684 proxy disappears and #204's waitReason clears |
| 223–226 | #204 rolls into 4684 and leaves the box; #39's wait becomes `pedestrian` |
| 237 | #39 moves at 7.5 m/s; the queue behind it starts to drain |

Verbatim excerpt (the trace lists every arm of the junction; the middle arms are empty at these frames):

```
T116 (-2069, -470) give-way box 1/0 cross 0/1/0 | (-2100, -475)->(-2069, -470) l0[#43@-25.1mw0:car/room>S #204b@30.5Sw0:car/room>S] | (-2023, -448)->(-2069, -470) l0[#39@-10.5mw0:-/reserve>L] | ... | (-2069, -470)->(-2023, -448) l0[#204b@-5.5Sw0:car/room>S #undefined@7Sw0:-] | ...
T121 (-2069, -470) give-way box 2/0 cross 1/1/1 | (-2100, -475)->(-2069, -470) l0[#43@4.8mw0:car/room>L #204b@31.1Sw3:car/room>S] | (-2023, -448)->(-2069, -470) l0[#39@7.2Sw2:oncoming/oncoming>S] | ... | tram 2@(-2047, -420) curve for #39
T127 (-2069, -470) give-way box 2/0 cross 0/1/1 | (-2100, -475)->(-2069, -470) l0[#42@-24.8mw0:car/pedestrian>S #43@17.9Sw2:car/room>L #204b@31.3mw0:-/room>S] | (-2023, -448)->(-2069, -470) l0[#undefined@2.9mw0:- #39@7.2Sw8:oncoming/oncoming>S] | ... | tram 2@(-2041, -438) car for #39
T221 (-2069, -470) give-way box 2/0 cross 0/1/1 | (-2100, -475)->(-2069, -470) l0[#42@5.2Sw88:reserve/reserve>S #43@19.6Sw92:car/room>L #204b@32.8Sw93:car/room>S] | (-2023, -448)->(-2069, -470) l0[#39@7.2Sw102:oncoming/oncoming>S] | (-2069, -470)->(-2023, -448) l0[#204b@-3.1Sw93:car/room>S #undefined@8.2Sw0:-] | tram 2@(-2041, -443) car stuck 89 for #39
T222 (-2069, -470) give-way box 2/0 cross 0/1/1 | (-2100, -475)->(-2069, -470) l0[#42@5.2Sw89:reserve/reserve>S #43@19.6Sw93:car/room>L #204b@32.9Sw94:-/room>S] | (-2023, -448)->(-2069, -470) l0[#39@7.2Sw103:oncoming/oncoming>S] | ...
T226 (-2069, -470) give-way box 1/0 cross 0/1/1 | (-2100, -475)->(-2069, -470) l0[#42@5.2Sw93:reserve/reserve>S #43@26.8mw0:-/room>L] | (-2023, -448)->(-2069, -470) l0[#39@7.2Sw107:pedestrian/pedestrian>S] | ... | (-2069, -470)->(-2023, -448) l0[#204b@0.5Sw2:crossing/crossing>S]
T237 (-2069, -470) give-way box 1/0 cross 1/1/0 | (-2100, -475)->(-2069, -470) l0[#42@5.2Sw104:reserve/reserve>S] | (-2023, -448)->(-2069, -470) l0[#39@7.5mw0:-/pedestrian>S] | (-2069, -470)->(-2100, -475) l0[#39@-28.5mw0:-/pedestrian>S] | ...
```

At T116 tram 2 is still beyond the 60 m trace radius; by T121 it is 55 m away and closing, and at T127 it is stopped
a few metres behind #39's body. Both #39 and #204 were already past their lines when the tram arrived; at their
admission it was still outside the reservation's travel-time horizon, and it caught up during their transit.

## The three waits at t 221 and the code that produces them

| vehicle | wait at t 221 | produced by |
|---|---|---|
| **#39 car** | `oncoming` | `js/traffic.js` `mayEnter` line 1409 (the `S` branch `e.opposite && boxBusy(n, e.axisIndex, v, e.opposite)`), through `boxBusy` lines 200–221 |
| **#204 bus** | `car` | `js/traffic.js` `accelerate` connector branch, line 1641 `follow(v, f.occ[v.out], vs)` and line 1642 `if (worst < 0) why = 'car'` |
| **tram 2** | `car` | `js/trams.js` `drive`, the car sweep at lines 1564–1575 (`obstacleGap(... stopped)`, `consider(idm(...), 'car')`), obstacle #39 |

**#39 (`oncoming`).** `boxBusy` with `leftOf = e.opposite` is not a test of the whole box: line 201 starts it from
`leftOf.lefts > 0`, and `lefts` counts only left-turning vehicles from the opposite approach (incremented by `cross`,
line 733). The holder is **#43**, an in-box left-turner from the west arm (`cs` 9.6 / 32.7 m, move `L`, rear 7.2 m).
Lines 206–219 keep the hold while that left-turner's body still crosses #39's connector
(`holder.cs - holder.half <= boxConflictEnd(...)`). #43 itself is stuck behind #204. The benchmark's `oncoming` edge
does not test the left turn; it returns the oldest waiter on the opposite lane (#204, 93 s), which is why the printed
cycle is #39 → #204 rather than #39 → #43.

**#204 (`car`).** The bus is already inside its 26 m connector into 4684. In the connector branch `accelerate`
follows the occupancy of its exit lane at `vs = cs - conn.len`; that list holds tram 2's standing proxy, placed by
`occupyTrams` (js/traffic.js lines 2160–2246, `occupy(list, p, p.s)` at 2246). The proxy is the tram's body band
mapped onto 4684 (lane `dir < 0`, so the entry's speed is 0), 8.2 m along the 10 m lane. The bus's rear cannot clear
it and `follow` makes it the leader; the deadlock reporter names it `#204 car in box`.

**tram 2 (`car`).** `drive` sweeps 12 m ahead of the front (`sweep`, lines 1390–1407), and `obstacleGap` with
`oncoming = false` and `stopped = true` (line 1564; the stopped-body rectangle test is at lines 1439–1449) finds #39's
body inside the swept corridor. The road-car gate (lines 1620–1669) does not claim #39: it is stopped and uncommitted,
so `entering`, `unable` and `arriving` are all false there. The binding term is the sweep at line 1575,
`t.obstacle = #39`, and tram 2 stands about 4 m behind #39's rear. Because the tram travels the same way as #39 (not
oncoming), `obstacleGap`'s facing test (`cs < -0.5`) does not exclude it.

Two more waiters complete the picture but are not in the printed cycle:

- **#43**, wait `car`, follows #204 on the west-arm lane (`accelerate` line 1641's source-lane follow at
  `e.len + cs`). It is the left-turner whose connector holds #39's `oncoming` edge.
- **#42**, wait `reserve`, is the only reservation-gated wait: `mayEnter` line 1390 calls `reservationRefused`
  (lines 2394–2438), whose mutex lines 2397–2400 count #204 because its occupancy on 4684 is still at s −3.1, so its
  rear is before the link's far line. #42 is the queue head behind #204, not a cycle member; the detector's
  `chase(#42)` enters the same cycle at #204.

## Does the cycle exist without the reservation?

Yes, structurally. `reservationRefused` is consulted only at `mayEnter` line 1390 for a car entering a marked lane
(`f._rsvRuns`, set by `setTrams` lines 2043–2055 for unsignalised links under 12 m with an opposing tram run and an
oncoming arm). All three cycle members are already past that gate: #39 is on 4685, #204 is inside its connector into
4684, and tram 2 is not a car. None of the three waits is produced by the reservation; removing it would turn #42's
`reserve` refusal into a `room`/`box` refusal but would not open any edge of the #39/#43/#204/tram loop. The cycle
therefore does not depend on the 2026-11-16 rule, although both cars were admitted to their links before the tram
arrived and the rule's mutex creates the long upstream queue. The same pair's other reservation wait is measurable:
`--dump` at t 267 shows #58 held `reserve` for **171 s** at the east junction (-2023, -448). The 148 s maximum at
(-2100, -475) sits at a junction whose stopped car-s is 68 % pedestrian, not reservation.

## Why the 20 s latched proxy release did not break it

`proxyYieldsTo` (js/traffic.js lines 1172–1177) is gated on `t.obstacle === v` (the tram must be waiting for this
very car) and `f.len - 2 * v.half >= o.s + o.half + 0.5` (the car's rear must clear the pad), and it is consulted
only by `room` (line 1206) and `alongside` (line 1274), i.e. while a car is deciding whether to enter a lane.

1. #204's blocking edge is `follow` inside an already committed connector (line 1641), not `room`. The proxy is a
   physical leader there; no release path removes it.
2. Even at admission, the room condition cannot hold for a bus on the 10 m lane: a bus is longer than the lane
   (`10 - 2 * half < 0`), so it can never leave its rear clear of a pad 8.2 m in.
3. The tram waits for #39 (`t.obstacle === #39`), not #204, so the `t.obstacle === v` gate fails for the bus.
4. #39's wait is `oncoming` from `boxBusy`, checked before `room` in `mayEnter`; it is not a lane-proxy refusal, so
   there is no pad for the release to drop on #39 either.

The latched release is therefore inapplicable, not merely late.

## How it ended

It ended through the tram population rule, not a traffic rule. In `js/trams.js` `update` step 1 (lines 2002–2018),
`(t.stuck > 90 && hidden)` retires a tram; the benchmark calls `trams.update(dt, time, focus, null, ...)`
(`tools/bench-traffic.mjs` line 214), so `hasView` stays false and `outOfView` is always true (line 1036). The
blocked tram's `stuck` reaches 90 s at t ≈ 222, it is removed, its 4684 proxy disappears, and #204's waitReason
clears in the same frame. In the game the same tram would stay until it is out of view or `stuck > 240`; the 89 s
figure is the headless benchmark's cap. A cycle that needs the population rule to retire a tram has no traffic-side
breaker.

## Candidate fix, not tried

In `mayEnter` (js/traffic.js), refuse an uncommitted entrant whose own lane leader is a non-moving vehicle already
inside this junction's box (`lead.v.conn && lead.v.edge.to === n && lead.v.speed < 0.5`), i.e. do not enter the box
behind a queue that is already standing in it; #43 would then wait at the west arm's line instead of crossing as a
left-turner behind #204, #39's `boxBusy`/`oncoming` hold would never form, and tram 2 could pass behind #39. This
names only the closing edge (#43's entry) and touches neither `reservationRefused`, the proxy release nor signalised
stubs; it is untested, and it would reduce follow-in-box throughput at give-way junctions, so it needs the 20-seed
`accept-traffic` gates before any judgement.

## What is unchanged

`git diff --stat` is docs only. No `js/`, test, `index.html`, geodata, tool or world file changed. The trace, watch,
dump and JSON files used above are untracked under `.agent-task/` and are not committed. Headless only; no browser
check was made.
