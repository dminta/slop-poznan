# Rendered walker reservations: Centrum 5958 and Jeżyce 5001 — 2026-12-03

At `7847b0f`, a headless Chrome pass verifies in the rendered production scene the two fixes left as "browser
verification" in the backlog: the articulated-bus trailer reservation at Centrum node 5958 (edge 9270 → 430), and the
Jeżyce right-turn reservation at 5001 → 4697 → 4703. The pass is scripted-state, not a natural-play replay: the real
`trafficSystem` was stepped at a fixed 50 ms cadence with one scripted bus or van and one walker, and every other
vehicle was parked. No `js/`, `tools/`, `tests/` or `css/` file was changed.

The matching headless records are the
[Centrum furnished replay](centrum-furnished-crosswalk-2026-12-03.md#trailer-based-reservation) and the
[Jeżyce turn record](jezyce-turn-reservation-2026-12-03.md).

## Environment and method

- **Browser:** headless Chrome 158 (`--headless=new --enable-unsafe-webgpu --use-angle=metal`), 1280 × 720 CSS viewport,
  DPR 1, remote debugging on port 9920, `--user-data-dir=/private/tmp/oc-walker-browser-chrome`.
- **Server:** `python3 -m http.server 8720` from this worktree.
- **Modes:** WebGPU high (`/?quality=high`) and WebGL2 low (`/?backend=webgl&quality=low`), both at midday. The HUD and
  loading overlay were hidden for the captures; `body.dataset.quality` and `renderer.backend.isWebGPUBackend` confirmed
  the tier and backend on every load.
- **Driving:** a CDP `Fetch` response rewrite added, in memory only, `window.__slop` with `trafficSystem`,
  `tramSystem`, `cameraSystem`, `renderer`, `lightingSystem`, `elapsed` and a fixed-step `step(dt)`. `js/main.js` on
  disk is untouched. `renderer.setAnimationLoop` was paused and the page stepped at exactly 0.05 s. Two
  `requestAnimationFrame` turns preceded each screenshot so WebGL2 captured the latest frame, not the previous one.
- **Isolation:** `setPopulation({ pedestrians: 1, vehicleDensity: 0, minVehicles: 0 })`; all cars and buses except the
  scripted one had `edge = null`; the player was excluded by `activeMode = 'helicopter'`. The `waiting` flag is the
  walker's own flag, set from `mayCross` at the curb (`js/traffic.js:3166`); `mayCross` is not exported, so the
  `node.crossing[side]` counters were logged alongside it.
- **Console:** every page load logged only the normal `[quality]` and `[init]` info lines. **0 errors, 0 warnings** on
  all eight boots. Chrome's own stderr (`chrome.log`) contains `CVDisplayLinkCreateWithCGDisplay failed` ERROR lines
  from its macOS display-link code; those are Chrome-native, not page console output.

## Centrum 5958 → 473: articulated trailer over the side-0 zebra

The production network matches the record: crosswalk 5211 is side 0 at node 5958, endpoints
(−936.602, 304.007) and (−935.979, 309.824), matching the task. Edge 9270 (5958 → 473) is 9.539 m long with one lane;
its `busTailCrossing` is `{ side: 0, limit: −961.659 }` and the zebra band projects from −965.659 to −961.659. The
walking track is 9.85 m long; the scripted walker stood at the south curb, station 1.6 m.

State: a production articulated bus (`buses[0]`, `half = 9`, Urbino 18) on edge 9270 lane 0, straight move to edge 430,
`s = −15`, `speed = 6.0`. At `s = −15` the ordinary tail rule already raises `crossing[0]`, so the walker waits from the
first frame. At `s + half ≥ 9.539` the bus enters the connector and `enter()` sets `_busTailCrossing`; the trailer check
then keeps the counter up.

View: a high, near-top-down view from the south-west over the node, camera (−942, 45, 314) looking at (−940, 0, 306).
The frames show the white articulated bus across the zebra on the grey junction; the walker at the south curb is a
few-pixel speck and not identifiable at this zoom. The walker-position evidence is the logged station data, not the
images.

| Frame | Step | Bus | Trailer rear projection / limit | `crossing[0]` | Walker station / `waiting` |
|---|---:|---|---:|---:|---|
| Bus approaching the paint | 21 | `s = −7.84` | — | 1 | 1.60 / true |
| Bus over the paint, trailer entering the band | 148 | `conn`, `cs = 0.40` | −963.65 / −961.66 | 1 | 1.60 / true |
| Last pose before the rear corners clear | 158 | `conn`, `cs = 1.36` | −962.67 / −961.66 (1.01 m short) | 1 | 1.60 / true |
| Last held frame (one step behind the pose) | 159 | on edge 430, `s = 0.11` | −961.30 / −961.66 (0.36 m past) | 1 | 1.60 / true |
| Reservation drops; walker starts | 160 | on edge 430, `s = 0.22` | — | 0 | 1.60 / false |
| Walker at the far curb | 276 | `conn`, `s = 5.94` | — | 0 | 8.59 / false |

The walker's station stayed exactly 1.60 m from step 1 through step 160, then rose to 8.59 m (the far curb) by step 276.
The smallest distance from the walker's centre to the simulated 6.8 × 2.55 m trailer rectangle while the walker was
held was **2.89 m**. Both WebGPU high and WebGL2 low produced the same steps and the same numbers; the screenshots
differ only in the tier's shading and resolution.

## Jeżyce 5001 → 4697 → 4703: right turn over the side-1 zebra

The production network matches the record: crosswalk 3861 is side 1 at node 4697, endpoints (−2036.795, −543.877) and
(−2027.942, −531.393). The incoming arm is edge 6906 from node 5001 (−2053.4, −517.2); the right-turn move goes to edge
6304 (−2009.8, −530.3). The connector is 23.343 m long and its `crosswalkEnd` is **14.95 m**. The scripted car was a
production `van` (`half = 2.8`, `halfWidth = 0.982`; the fix's body sweep uses the 2.8 m half length and the widest
1.01 m half width), the widest car class covered by the fix.

The van was placed directly at the post-`enter()` state: `edge = 6906`, `conn = network.connector(arm, 0, move.to, 0)`,
`cs = 0`, `speed = 8.0`; `claim()` then raises the side-1 reservation. The walker was placed at the **far** curb
(track station `19.305 − 1.6 = 17.705`, `dir = −1`), the side from which the recorded seed-113 walker stepped off, and
also at the near curb in a second run. View: a high view from the north, camera (−2032.4, 30, −530) looking at
(−2032.4, 0, −540). The frames show the yellow van at the curve beside the diagonal zebra; the far-curb walker is a
few-pixel speck and not resolvable at this zoom, so the walker-position evidence is the logged data, not the images.

| Frame (far curb) | Step | Van `cs` | `crossing[1]` | Walker `waiting` | Body-to-walker gap | Body-to-walking-line gap |
|---|---:|---:|---:|---|---:|---:|
| Turning, walker waiting | 9 | 4.25 | 1 | true | 7.19 m | +6.70 m |
| Closest approach | 31 | 14.74 | 1 | true | **0.36 m** | −0.96 m |
| Last held frame | 38 | 17.87 | 1 | true | 0.69 m | +0.61 m |
| Reservation drops; walker starts | 39 | 18.29 | 0 | false | 1.01 m | +1.00 m |
| Walker crossing | 59 | on edge 6304 | 0 | false | — | — |

The release threshold is `half + crosswalkEnd = 2.8 + 14.95 = 17.75 m`; the counter dropped on the first occupancy
rebuild after the pre-step `cs` passed it, so the step-38 sample (17.87 m after that step's move) still held and the
step-39 sample (18.29 m after its move) released. The body was already 0.61 m clear of the walking line at the last held
sample and 1.00 m clear at release; the minimum line gap while held was **−0.98 m** (the body did sweep the walking
line). The far-curb walker was never released onto the zebra during that sweep: its smallest centre-to-body rectangle
gap was **0.36 m** (0.06 m beyond the fix's 0.3 m walker allowance). The near-curb runs waited through the release with
a 13.1 m minimum gap. The two far-curb runs gave the same release step and numbers (step 39, `cs = 18.29`). The
near-curb WebGPU high run released later, at step 43, `cs = 18.40`, from a slightly different scripted start state
(start `cs` 0.4015 vs 0.4045 m); the near-curb low run matched the far-curb 39 / 18.29.

A point 2.42 m from the far curb (track station 16.88 m, the projection of the audit's (−2028.8, −531.3) contact on the
19.305 m track) is still inside the turning body by 0.42 m at closest approach. It lies 0.82 m beyond the 17.705 m hold
line on the roadway side, so a walker held at the curb never stands there while the reservation holds; the point is
only reachable after release, when the body is already clear of the walking line (+1.0 m). The fix guarantees the curb
hold and the delayed release, not clearance of every point behind the paint; the other point below shows the same
limitation.

### The waiting pedestrian at (−2039.9, −596.5)

The point is on the side-2 zebra of node 1055 (−2037.8, −590.3), track 0 (10.5 m long). The recorded station 1.47 m is
0.13 m short of the 1.6 m curb-hold line and, per the record, 1.43 m before the paint. The connector from the side-2 arm
(edge 2252, from (−2030.6, −619.3)) into the side-1 outgoing edge is 12.100 m long and has **no `crosswalkEnd`**, so the
narrow pass keeps the nominal 6.05 m release.

A scripted van was placed on that connector (`cs = 0`, speed 8.0) and a pedestrian pinned at the recorded 1.47 m station
with `waiting: false`, `speed: 0`, as a non-waiting probe rather than a walker that arrived and waited. At `cs = 5.48`
the body covered the 1.47 m point by **0.75 m** (and the 1.6 m hold line by **0.85 m**) while `crossing[2] = 1` and the
pedestrian's `roomCause` was `'curb'`. "Held, not released" here refers only to `crossing[2]` and `roomCause`, not to a
walker that waited. The reservation dropped at `cs = 9.13` (nominal 6.05 + `half` 2.8 = 8.85 plus the step),
after the body had passed. This confirms the record's reading: the event is a turning body sweeping over a
waiting-pedestrian position **behind the paint**, not a reservation release. The same numbers appeared on WebGPU high
and WebGL2 low. View: a high view over the side-2 zebra, camera (−2039.9, 34, −588) looking at (−2039.9, 0, −598); the
yellow van crosses the zebra and the waiting spot is under its left flank.

## What was not checked

- No natural-play encounter: the seeds 151, 113, 149 and 157 were not replayed in the browser, and the full five-minute
  seeded runs were not repeated there. The walkers and the selected bus/van were scripted states.
- The preceding natural history of each vehicle (route choice, lane changes, signals, the connector before the edge) was
  not reconstructed. The Centrum bus starts at `s = −15` with its lane extrapolated, as in the furnished replay.
- One pedestrian, no queues, no other traffic and no trams: priority, queuing, tram holds and player interactions were
  not exercised.
- `mayCross` is not exported. The browser read the walker's `waiting` flag (set from `mayCross` at the curb) and the
  `crossing[side]` counters, not the function's return value directly.
- The Jeżyce far-curb walker's 0.36 m is a centre-to-body-rectangle distance; with the fix's 0.3 m walker allowance the
  clearance is 0.06 m, close enough that a different walker line or car width could change the visual. The 16.88 m audit
  point is 2.42 m from the far curb and 0.82 m beyond the 17.705 m hold line on the roadway side; it is still swept at
  closest approach (0.42 m inside the body), but a walker held at the curb never stands there while the reservation
  holds.
- Only midday, one camera per scene, and only WebGPU high / WebGL2 low were checked. Other times of day, quality tiers,
  GPUs, resolutions and audio were not.
- The one-frame occupancy lag is visible in the logs: the counter drops one 50 ms step after the pose clears. It is
  reported above and was not treated as a defect.

## Reproduction

The scratch harness is untracked under `.agent-task/` (`run-centrum.mjs`, `run-jezyce.mjs`, `run-other.mjs`, with the
CDP helper and screenshots). It serves the worktree at 8720 and starts headless Chrome with the flags above. The only
non-stock page change is the in-memory `js/main.js` response rewrite that exposes `window.__slop`; the repository file
is not modified. The actor setup is the field assignment quoted in each section; the step loop is
`trafficSystem.update(0.05, elapsed, cameraPos, null, 'helicopter', camera)` followed by the normal scene render.
