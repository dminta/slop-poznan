# Tram braking cap causes (≤ −8.5 m/s²), 2026-12-04

Measurement of remaining cap episodes (`t.acc <= -8.5 m/s²`) on `--seed 4242` across all seven districts (5 min, 20 fps, 20 s warmup excluded). No game code was modified.

## Commands

```sh
node tools/audit-tram-braking.mjs --seed 4242 --trace-summary
node tools/audit-tram-braking.mjs --seed 4242 --trace --trace-out /tmp/tram-braking-trace-4242.jsonl > /tmp/audit-4242-out.jsonl
```

`--trace-summary` reported 26 episodes at `<= -8.5 m/s²` (all hitting the `-9.00 m/s²` cap), with 18 marked `unresolved` in the summary; `--trace --trace-out` was run to inspect the preceding 0.5 s of gate history for those episodes.

## Summary by cause class

| Cause class | Episodes | Tracer `reason` / `binding.kind` breakdown |
| --- | ---: | --- |
| car/road gate | 8 | `road` (7: 3 `complex + unresolved`, 2 `complex`, 2 `unresolved`), `farRoad` (1 `unresolved`) |
| switch/complex room | 5 | `farConflict` room (3 `unresolved`), `farConflict` switch (1 `unresolved`), `nodeRoom` (1 `changed occupancy`) |
| signal red | 4 | `signal` (2 `red` `unresolved`, 2 `amber` `signal`) |
| tram-tram | 1 | `tramLeader` (1 `unresolved`) |
| other | 8 | `pedestrian` (5 `unresolved`, all `pedestrian:171`), `stop` (2 `unresolved`, spawn frames), `block` (1 `unresolved`) |
| **Total** | **26** | |

## All ≤ −8.5 m/s² episodes (seed 4242)

Speed `v` is the pre-step speed at onset (`diagnosis.v`, m/s); `d` is the distance to the binding gate (`diagnosis.d`, m; negative values indicate the effective gate is behind the tram's front).

| # | District | Time (s) | Tram | Cause class | Tracer detail (`reason` / `kind` / `class`) | `v` (m/s) | `d` (m) | Location `(x, z)` |
| ---: | --- | ---: | ---: | --- | --- | ---: | ---: | --- |
| 1 | jezyce | 89.45 | 20 | car/road gate | `car` / `farRoad` / `unresolved` | 13.02 | 14.42 | (-2095, -291) |
| 2 | jezyce | 135.80 | 8 | switch/complex room | `switch` / `farConflict` / `unresolved` | 2.81 | -0.00 | (-1514, 81) |
| 3 | jezyce | 139.95 | 4 | other | `stop` / `stop` / `unresolved` | 7.64 | 0.03 | (-1382, -271) |
| 4 | lazarz | 46.30 | 3 | signal red | `signal` / `signal` (red, sigDist 1.15) / `unresolved` | 4.11 | -16.59 | (-2580, 1866) |
| 5 | lazarz | 50.70 | 18 | other | `stop` / `stop` / `unresolved` | 7.25 | 2.60 | (-1701, 756) |
| 6 | centrum | 35.00 | 21 | car/road gate | `car` / `road` (`rawD` 3.89) / `complex + unresolved` | 5.71 | 2.05 | (-1155, 128) |
| 7 | centrum | 47.85 | 19 | switch/complex room | `room` / `nodeRoom` / `changed occupancy` | 11.13 | 12.93 | (-1470, 115) |
| 8 | centrum | 66.45 | 17 | car/road gate | `car` / `road` (`rawD` 4.69) / `complex + unresolved` | 7.72 | 2.22 | (-1162, 295) |
| 9 | centrum | 170.40 | 18 | signal red | `signal` / `signal` (amber, sigDist 26.32) / `signal` | 5.43 | -29.41 | (-1420, -224) |
| 10 | kaponiera | 29.90 | 10 | signal red | `signal` / `signal` (red, sigDist 39.14) / `unresolved` | 6.91 | -40.21 | (-1207, 646) |
| 11 | kaponiera | 33.70 | 1 | car/road gate | `car` / `road` / `unresolved` | 3.66 | 0.03 | (-1392, -231) |
| 12 | kaponiera | 67.00 | 10 | signal red | `signal` / `signal` (amber, sigDist 5.39) / `signal` | 4.57 | -38.63 | (-1188, 621) |
| 13 | kaponiera | 164.70 | 15 | car/road gate | `car` / `road` / `unresolved` | 3.68 | 0.12 | (-1133, 157) |
| 14 | kaponiera | 166.10 | 15 | car/road gate | `car` / `road` (`rawD` 0.97) / `complex + unresolved` | 3.18 | -0.19 | (-1130, 155) |
| 15 | stare | 103.15 | 18 | other | `pedestrian` / `pedestrian:171` / `unresolved` | 6.08 | 8.60 | (-271, -165) |
| 16 | stare | 103.55 | 18 | other | `pedestrian` / `pedestrian:171` / `unresolved` | 5.39 | 6.46 | (-269, -164) |
| 17 | stare | 103.95 | 18 | other | `pedestrian` / `pedestrian:171` / `unresolved` | 5.20 | 4.43 | (-267, -164) |
| 18 | stare | 104.35 | 18 | other | `pedestrian` / `pedestrian:171` / `unresolved` | 5.01 | 2.48 | (-265, -163) |
| 19 | stare | 104.75 | 18 | other | `pedestrian` / `pedestrian:171` / `unresolved` | 4.81 | 0.61 | (-264, -162) |
| 20 | stare | 147.45 | 1 | car/road gate | `car` / `road` (prior `farRoad` 7.52) / `complex` | 3.83 | 1.18 | (309, -249) |
| 21 | stare | 178.90 | 23 | car/road gate | `car` / `road` (prior `farRoad` 7.63) / `complex` | 3.77 | 1.87 | (-220, -172) |
| 22 | rataje | 203.10 | 14 | tram-tram | `tram` / `tramLeader` (`tram:17`) / `unresolved` | 13.54 | 22.51 | (479, 1175) |
| 23 | rataje | 252.05 | 8 | other | `block` / `block:11` (`tram:21`) / `unresolved` | 2.27 | -1.89 | (1304, 1046) |
| 24 | rataje | 252.05 | 21 | switch/complex room | `room` / `farConflict` / `unresolved` | 6.30 | 1.11 | (1220, 1009) |
| 25 | wilda | 76.65 | 17 | switch/complex room | `room` / `farConflict` / `unresolved` | 7.49 | 4.60 | (-920, 1933) |
| 26 | wilda | 94.90 | 2 | switch/complex room | `room` / `farConflict` / `unresolved` | 4.43 | 1.14 | (-940, 1854) |

## Top 5 locations by episode count

All 26 rounded `(x, z)` coordinates appear once each; clustering by spatial proximity (within 35 m in the same district, sharing the same blocker) gives the top 5 locations below. Only three of the top 5 are real clusters (the 5-episode `pedestrian:171` cluster and two 2-episode ones); the remaining two entries are single episodes:

| Rank | District & cluster | Episodes | Blocker / pattern |
| ---: | --- | ---: | --- |
| 1 | `stare` (-271, -165) to (-264, -162) | 5 | Tram 18 repeatedly hitting `pedestrian:171` every 0.40 s (`t=103.15..104.75`) as detection drops out between bursts |
| 2 | `kaponiera` (-1133, 157) to (-1130, 155) | 2 | Tram 15 hitting `road:-1117.13,132.17` (`t=164.70` at `d=0.12 m`, `t=166.10` at `d=-0.19 m` with `complex`) |
| 3 | `kaponiera` (-1207, 646) to (-1188, 621) | 2 | Tram 10 hitting `signal:-1191.53,583.17:0` (`t=29.90` on `red` spawn at `d=-40.21 m`; `t=67.00` on `amber` at `d=-38.63 m`) |
| 4 | `jezyce` (-2095, -291) | 1 | Tram 20 hitting `farRoad` `road:-2085.2,-325.5:978.13` at `v=13.02 m/s`, `d=14.42 m` |
| 5 | `rataje` (479, 1175) | 1 | Tram 14 hitting `tramLeader` `tram:17` at `v=13.54 m/s`, `d=22.51 m` |

## Worst 3 single episodes

1. **`rataje` tram 14 at `t=203.10 s`, `(479, 1175)` (highest onset speed: `13.54 m/s`, `d=22.51 m`, `requiredDecel=4.07 m/s²`, `minAcc=-9.00 m/s²`):**
   Stopped by `tramLeader` `tram:17` (`reason=tram`, `class=unresolved`). The trace shows `bind=[none]` at `13.54 m/s` through `t=203.05`; `tram:17` first appears at `d=22.51 m` (`requiredDecel=4.07 m/s²`) at `t=203.10`, driving IDM braking to `-9.00 m/s²`, and the next frame is `13.09 m/s`. The trace does not show why the leader appeared only at `22.5 m`.

2. **`jezyce` tram 20 at `t=89.45 s`, `(-2095, -291)` (highest-speed car/road episode: `13.02 m/s`, `d=14.42 m`, `requiredDecel=5.88 m/s²`, `minAcc=-9.00 m/s²`):**
   Stopped by `farRoad` `road:-2085.2,-325.5:978.13` (`reason=car`, `entry=14.92 m`, `class=unresolved`). On all preceding frames (`t=88.95..89.40`), the trace records `bind=[none]` at `13.01–13.02 m/s` (inference: no car met the committed-car criteria earlier); when the car entered commitment on `t=89.45` at `14.42 m`, IDM `wall(14.42)` saturated at `-9.00 m/s²`.

3. **`centrum` tram 17 at `t=66.45 s`, `(-1162, 295)` (`requiredDecel=13.41 m/s²`, `v=7.72 m/s`, `d=2.22 m`, `rawD=4.69 m`, `minAcc=-9.00 m/s²`):**
   Stopped by `road:-1165.2,319.1:199.03` (`reason=car`, `class=complex + unresolved`). On `t=65.95..66.40`, the tram accelerated (`7.21 → 7.67 m/s`) bound only by `stop:Poznań Główny` at `260.66 m` (inference: no committed car was detected earlier); at `t=66.45`, the car gate appeared at `rawD=4.69 m` (inside the `8 m` gate) and `holdBeforeComplex` pulled the effective stop point upstream to `2.22 m`.

## Conclusion

**`car/road gate` is the largest named cause class**, accounting for 8 of the 26 cap episodes (31%), while `other` (`pedestrian`, `stop`, `block`) also accounts for 8 (31%). Within `car/road gate`, 5 of the 8 episodes show the `complexStopGate` upstream pull—episodes 6, 8 and 14 (`complex + unresolved`, where `rawD` is pulled to a smaller `d`: `3.89 → 2.05 m`, `4.69 → 2.22 m`, `0.97 → -0.19 m`) as well as episodes 20 and 21 (`complex`, where `farRoad` was already tracking the car: `7.52 → 1.18 m`, `7.63 → 1.87 m`)—and the remaining 3 are `unresolved` late commitments without `complex`. In scope, 26 episodes on seed 4242 equal `2.05` per tram-hour (`12.699` tram-hours), matching the baseline in `docs/observations/tram-overrun-audit-2026-11-19.md`, while the backlog's 156 car-bound of 452 episodes (`1.78/h`) covers 20 fresh seeds and 254 tram-hours; the car/road shares (`8/26 = 31%` and `156/452 = 35%`) agree. An untested single-function change in `drive()` (`js/trams.js`) could address the complex-pull episodes (up to 5 of 26, about 19%): pass the distant road-car braking wall (`entry > ROAD_GATE_REACH`) through `complexStopGate(path, u + entry - 0.5, t.length, u) - u` (matching `farConflict`) so the comfortable road scan already targets the complex-entry stop point instead of pulling the gate backward when `entry` crosses `8 m`. Any trial must pass `node tools/accept-traffic.mjs` on 20 seeds and must not repeat the rejected "skip the behind-front pull in `complexStopGate`" change (which increased occupied-switch overruns from `0` to `161`; see `docs/observations/tram-overrun-audit-2026-11-19.md`).
