# Remaining demand-crossing views — 2026-12-01

On `de5f564`, all 17 demand nodes left unsampled by the [2026-11-30 pass](browser-checks-2026-11-30.md)
were framed in Chrome 158 headless, WebGPU high, midday, 1280 × 720, DPR 1. The browser reported WebGPU;
there were no page-console warnings, errors or exceptions during the capture. A scratch local server exposed
runtime scene objects in memory, without changing production files. Camera and plan states were manipulated for
these views; they are not recordings of naturally arriving walkers. Captures and the scratch scripts are in
`.agent-task/` (untracked).

| Node | x, z (m) | Plan | Pedestrian head | Road head |
|---|---|---|---|---|
| 194 | −2344.0, −2149.2 | 75 | red and green readable | green and red readable |
| 569 | 2848.1, −1512.5 | 81 | red and green readable | green and red readable |
| 1015 | −3525.1, 2208.1 | 103 | red and green readable | green and red readable |
| 1566 | 3224.2, 2319.8 | 125 | red and green readable | green and red readable |
| 1617 | 2441.5, 2655.2 | 132 | red and green readable | green and red readable |
| 1667 | −944.9, −2366.2 | 140 | red and green readable | green and red readable |
| 1831 | 1029.0, −2524.7 | 153 | red and green readable | green and red readable |
| 2310 | 2888.5, −1998.3 | 194 | red and green readable | green and red readable |
| 3179 | −791.8, −1199.5 | 363 | red and green readable | green and red readable |
| 3303 | 1583.8, −639.5 | 281 | red and green readable | green and red readable |
| 4178 | 3926.2, −127.6 | 347 | red and green readable | green and red readable |
| 5311 | 3067.2, −2357.8 | 415 | red and green readable | green and red readable |
| 5350 | 3455.2, −1978.9 | 416 | red and green readable | green and red readable |
| 5478 | 1876.6, −2466.6 | 419 | red and green readable | green and red readable |
| 7047 | −8553.0, −2582.4 | 473 | red and green readable | green and red readable |
| 7261 | −8541.3, −2643.2 | 477 | red and green readable | green and red readable |
| 7575 | −7965.9, −537.6 | 483 | red and green readable | green and red readable |

One pedestrian head per plan was framed front-on at 7 m, 2 m eye height. One road head per plan was framed from
20 m along its facing direction, with a 2 m lateral offset and 1.3 m eye height. The latter is a fixed sightline,
not a driven approach or a check of every lane; some camera positions fall on the sidewalk. Each pair of images was
visually inspected. At 7261 a walker blocked the road-head view, so it was repeated with the traffic/pedestrian
group hidden; the other views retained actors. The selected heads displayed the expected colours. The texture read
by the shaders was `[1,1,0,0]` for road green / pedestrian red and `[3,3,1,1]` for road red / WALK in all 17 pairs.
The plan start was set to infinity or six seconds in the past for those static views, so these captures establish
readability at the sampled viewpoints, not timing or full-approach coverage.

For an independent sequence check, `requestWalkSignal` was called at the same simulation time for nodes 194, 569,
2310 and 4178 after resetting their prior request state. This is a scripted request through the real plan function,
not a naturally waiting pedestrian. With 100 ms polling, all four scheduled amber 2 s later, followed by road red at
3 s, WALK at 5 s, flashing WALK at 12 s, WALK off at 15 s, red+amber two seconds before the end and road green at
the end. Durations were 19.8 s for 194, 569 and 4178 and 26.8 s for 2310. Logged texture values followed the plan at
each sampled transition. The prior pass remains the evidence for natural walker requests and per-frame rendered
phase comparisons; this pass did not reproduce those observations at all 17 sites, test WebGL2, flashing pixels or
sound, or inspect all heads and approaches.
