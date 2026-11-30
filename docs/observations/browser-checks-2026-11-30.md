# Browser checks of demand crossings, Św. Marcin green wave, crossing ticks and Dworzec — 2026-11-30

Rendered checks of the "Signals, traffic and audio" items in [backlog.md](../backlog.md#browser-checks-still-outstanding) on
`6edc6b3` (branch `cc-browser-checks`). **No production file changed**; findings that would need a change in signal plans,
traffic rules or pedestrian behaviour are listed in section 5 and in the backlog.

**Results in one paragraph.** (1) Twelve demand-crossing runs (nodes `2654`, `3292`, `3457`, `3171`, `139`, `2739`, `2420`, `5123`,
`1629` on WebGPU high; `2654`, `3292`, `139` on WebGL2 low) show a pedestrian request, then the road heads amber → red,
WALK, flashing WALK, WALK off, red+amber and road green, at the plan's offsets to within one frame; the displayed heads
matched the logic in every sampled frame (0 wrong colours in 748 pedestrian-head frames). (2) The Św. Marcin corridor in this
build is **two plans** (`160`, `248`, 65 s cycles); their group-0 green onsets are exactly `offset + 65 k`, and the camera flown
at 40 km/h eastbound passes both heads on green, westbound it meets 248 red. The 2026-11-15 `+12 s` shift puts plan 248's onset
**10.22 s after** plan 160's instead of 1.78 s before it: documented, left unchanged. (3) The audio module's scheduled
signal ticks matched the displayed head at all 1490 sampled emissions (0 mismatches) and followed head changes within 84 ms
(40 transitions, both backends). (4) Dworzec on WebGL2 low and WebGPU high: natural 12 m and 18 m buses crossed the shared zebra
with walkers on the refuge route, waiting walkers and left-turn holds; no walker ended inside a bus hull, except **one
near-contact** (a pedestrian 4 cm outside the front corner of an 18 m bus at 9.3 m/s on the 12.3 m crossing west of the junction),
seen in two loads. No console error or warning in any run.

## Environment and method

- Chrome 158.0.8127.89 headless (`--headless=new --enable-unsafe-webgpu --enable-features=WebGPU --use-angle=metal
  --autoplay-policy=no-user-gesture-required`), 1280 × 720, DPR 1, midday, Apple M5 Pro; up to three Chrome instances at once
  (CDP 9920 WebGPU high, 9921 and 9922 `?quality=low&backend=webgl`), each at 47–60 fps (simulation time = wall time; the
  three-instance WebGL run dipped to 47–50 fps once, still real-time-ish: `dt` is capped at 0.05 s).
- Harness in the untracked `.agent-task/`: `server.mjs` (static server on 8720 that patches `js/main.js` and
  `js/street-details.js` **in memory** to expose `scene`, `streetDetails`, `trafficSystem`, `audioSystem`, the elapsed clock and a
  per-frame hook, plus the signal-state texture and `vehicleHeadSites`), `cdp.mjs`/`lib.mjs` (CDP driver), `page.js`/`page2.js`
  (in-page loggers), `check1`–`check4` drivers and analysers. Captures are in `.agent-task/shots/` (not committed).
- Natural run, unseeded `Math.random`; a helicopter-mode player 100 m from the node keeps the traffic and pedestrian focus there (the
  pedestrian spawn ring is 60–280 m), the camera is pinned separately in front of the heads. Logged per frame: the resolved plan's
  `phase0/1`, `displayWalk0/1`, `start`, the CPU copy of the signal-state texture that the lens shaders read, node curb/walker
  counts; the audio system's `emit('signal', …)` and `removeEvent` calls (headless Chrome's `AudioContext` runs, so the real
  scheduling code executes); bus and pedestrian state.
- Rendered head colour: each frame was captured, the head projected to the screen and a window scanned for lit lens pixels (red,
  amber, green) or the lit WALK/DON'T WALK figure; this is a colour count, not an image comparison.

## 1. Demand crossings (WebGPU high ×9, WebGL2 low ×3)

The browser has **26** demand-crossing nodes (`n.signalTiming.pedestrian`, not disabled): `139, 194, 569, 1015, 1566, 1617, 1629,
1667, 1831, 2310, 2420, 2654, 2739, 3171, 3179, 3292, 3303, 3457, 4178, 5123, 5311, 5350, 5478, 7047, 7261, 7575`. The headless
audit's 23 are the same sites with ids a few lower (`2634` ↔ `2654`, `3271` ↔ `3292` …) except that `194`, `1629`, `2310` and `4178`
have no audit counterpart and the audit's node at (1980, 2612) is not in the browser list. `1629` (673, 2743), one of the four, was
sampled.

For each node the driver waited for two complete pedestrian phases (about 80–100 s each at 60 fps). Logic timeline of
every phase, seconds from the plan's `start`: amber 0.01–0.02, red 3.01–3.02, WALK 5.01–5.02, flashing WALK 12.01–12.02, WALK off
15.01–15.02, red+amber `duration − 2` (to 0.01 s), road green `duration` (to 0.01 s), identical on both backends. Requests:
the first one after boot waits 20 s from the (zero) last green; a request after a green is held until `lastGreen + 20`
(delay 16–20 s observed, 19.98–19.99 s where the 20 s rule decides); a request with nothing recent starts 2.00 s later. No
phase started earlier than the 2 s delay or 20 s spacing.

| Node | x, z | tracks / ped heads | duration (s) | Backend |
|---|---|---|---|---|
| 2654 | 415.5, 523 | 1 / 5 | 26.6 | WebGPU, WebGL2 |
| 3292 | −1244.5, 652.5 | 1 / 4 | 23.35 | WebGPU, WebGL2 |
| 3457 | −155.6, 1992 | 1 / 3 | 20.55 | WebGPU |
| 3171 | −138.4, 1996.2 | 1 / 3 | 22.85 | WebGPU |
| 139 | 1060.7, 1452.8 | 1 / 3 | 28.1 | WebGPU, WebGL2 |
| 2739 | 1054.7, −2541.6 | 2 / 2 | 26.35 | WebGPU |
| 2420 | 1169.4, −2431.9 | 4 / 5 | 22.85 | WebGPU |
| 5123 | 2024.6, 1666.8 | 1 / 11 | 26.37 | WebGPU |
| 1629 | 673, 2742.9 | 1 / 1 | 25.4 | WebGPU |

**Displayed heads vs logic.** The texture the lens shaders read equalled the logic phase and WALK display state in every logged
change (0 mismatching rows, every run). Rendered pedestrian-head frames (a head facing the camera, one per pole per change):

| Logic display state | WebGPU high | WebGL2 low |
|---|---|---|
| red (DON'T WALK) | 402 frames: 320 red lit, 0 green, 82 dark (head turned away, occluded or off axis) | 146: 133 red, 0 green, 13 dark |
| steady WALK | 84: 62 green, 0 red, 22 dark | 24: 22 green, 0 red, 2 dark |
| flashing WALK | 68: 26 green, 0 red, 42 dark (the off half of the flash) | 24: 12 green, 0 red, 12 dark |

No frame showed the wrong colour. Road (vehicle) heads at the demand nodes were checked on the logged texture and in selected
frames (amber, red, then green again at the documented times); the pixel sampling of vehicle heads is in section 2.

## 2. Św. Marcin corridor

`SIGNAL_CORRIDORS` assigns a junction to the first listed name among its arms, so only the Św. Marcin × aleja Niepodległości
complex counts as Św. Marcin: **two plans, `160` (node `1875`, corridor distance 218.91 m, offset 19.70 s, green 21 s,
start1 26) and `248` (node `1873`, 199.16 m, offset 29.92 s = 17.92 + 12 s override, green 18 s, start1 23)**, both cycle 65 s.
Their poles are interleaved at the junction (a pole near the crossing can belong to either plan).

Logic over four cycles (260 s): group-0 green onsets (`phase0` → green) of plan 248 at 29.93, 94.93, 159.93, 224.93 s and of
plan 160 at 19.72, 84.71, 149.71, 214.71 s, i.e. `(t − offset) mod 65` = 0.00–0.02 s for both; the amber/red/red+amber/green
chain per plan is 3 s amber, 2 s red+amber exactly as documented. Plan 160's onset is 10.22 s before plan 248's (design
distance term 19.75 m / 11.11 m/s = +1.78 s, minus the 12 s shift). Camera flights at 40 km/h (11.11 m/s, 1.5 m eye, 150 m run-up,
timed from the logic, no traffic involved):

| Flight | At the first stop line | At the second stop line |
|---|---|---|
| East, reaching plan 248's line at its green onset | 29.92: 248 red+amber (green 0.01 s later) | 31.65: 160 green (11.9 s into its 21 s green) — no stop |
| East, reaching it at its last second of green + 1 s | 113.90: 248 amber | 115.66: 160 red — stop |
| West, reaching plan 160's line 1.7 s before its onset (misaligned by my timing) | 212.99: 160 red+amber | 214.73: 248 red, 10.2 s from green |

So an eastbound platoon released at plan 248's onset still crosses 160 inside its green; a westbound platoon released at plan
160's onset reaches 248 1.78 s later with 8.4 s of its red left. This is the documented trade of the +12 s Kaponiera
capacity shift, not a rendering defect.

Rendered vehicle heads: the eight static vehicle heads of the two plans (`vehicleHeadSites`), the camera 15 m out along the arm
at 2.4 m eye height, one frame per ~1.2 s for 56 s per head. Lit-lens colour against the logged phase of the head's group:
heads 0–5 (both backends) lit red in every red frame (23–36 per head), green in every green frame (8–30), amber in amber
and red+amber frames (red and amber lamps both lit); no frame had a lamp lit that the phase did not call for, bar one stray red
pixel group in a green frame of head 3 (a red object behind it). Heads 6 and 7 (the unnamed 9.8 m arm, whose outward direction
runs into a glass facade 15 m away) were repeated at 6 m and 10 m: green and amber confirmed on both backends, red confirmed for
head 7; head 6's red lamp was not captured (the camera was against the facade), it shares the group channel with the others.
Frames from the 40 km/h flights show the corridor with the heads green or red as logged; they are not a continuous video.

## 3. Crossing ticks vs displayed heads

The audio source list holds the two nearest signal poles within 35 m, so the listener (camera) stood at the crossing and the
audio system's `emit('signal')` calls were logged with the pole's displayed state read from the same texture at the same frame:
nodes `2654` (WebGPU, WebGL2), `3292`, `139`, `1873`, `1875` (WebGPU), `1873` (WebGL2), 100 s each, both demand and
regular two-group plans.

- Every one of the **1490** scheduled emissions carried the walk flag the displayed head had at that moment (0 mismatches).
- **Reaction**: from the logged head change to the first emission with the new flag, 40 transitions, 0–84 ms (demand nodes
  33–84 ms, regular plans 0–34 ms on WebGL2, 0–34 ms on WebGPU); the removal of the pending red ticks happens in the same update.
- **Cadence**: WALK emits one 0.5 s click buffer back to back (gaps 0.500 s, 40 of 41 per phase; the remaining gap is the
  phase change), DON'T WALK one tick every 1.25 s (gaps 1.250 s). Flashing WALK keeps the click rattle, as documented, and the rattle
  stops at WALK off.
- A moving listener drops poles out of the two-source list and out of the 35 m range, so a first, moving-camera pass
  showed 0.4–1.5 s "lags" that are only silence; that is by design and was discarded.

The sound itself was not heard (headless); the check covers what the module schedules, not its waveform.

## 4. Dworzec (node 161 at −1567.2, 560.2) with natural buses

WebGL2 low, 275 s of simulation, then WebGPU high, 172 s, the traffic focus at (−1558, 579.5) so buses spawn naturally; a fixed
elevated view 20 m from the shared zebra; a frame every 0.35 s while a bus is within 30 m of any zebra of the complex (221 and
112 frames). Per 0.1 s: every bus within 45 m, its rigid hull (`half` 9 m for the 18 m bus, 6 m for the 12 m bus, 1.3 m half-width) against all
zebra bands, and every pedestrian within 8 m of a hull.

Connected refuge route: the 31.1 m shared crossing (side 3) was walked end to end by NPCs,
including standing at the refuge (t ≈ 15.3 m) while the second carriageway was held, then continuing on the next WALK. Heads cycle
red/green with the logic (vehicle phase `red/green`, WALK on its group), and the crossing-reservation counters of the node
(`n.crossing`) rise exactly while a vehicle is on, or still has its tail over, a zebra.

| Bus (backend) | What happened |
|---|---|
| 18 m, WebGL2, 28–56 s | Left turn held 34–42 s, 11 m short of the zebra (`turn`), three walkers on the zebra at 3–16 m (≥ 1.9 m from the hull); released at 44 s with walkers still on the far half of the zebra (≥ 2.9 m from the hull); body on the zebra 44–48 s. |
| 18 m, WebGL2, 212–246 s | Held 219–233 s for a walker standing at the refuge and the walkers crossing; body on the zebra 235.5–239.4 s; a walker waiting at the near kerb (`waiting`) stayed put through the whole overlap, then crossed on the next WALK 1.5–2 s after the body cleared (WALK back at 241.5 s). |
| 12 m, WebGPU, 143–163 s | Left turn held 150–152 s while three walkers crossed; body on the zebra 153.7–155.3 s with walkers 2.7–5.5 m from the hull on the far half; released only after they were past. |
| 18 m, WebGPU, 7–18 s | Straight through at 9.6–10.1 m/s, body on the zebra 11–13 s, one walker waiting at the kerb for it (3.1 m), no one on the roadway. |

Over the two runs the closest walker–hull clearance was 1.86 m (WebGL2, excluding the contact below) and 0.83 m (WebGPU). **No pedestrian
stepped onto the roadway part of the zebra while a bus hull overlapped it.**

## 5. Defects and findings (nothing fixed here)

1. **Bus–pedestrian near-contact at the 12.3 m crossing of node 4751, west of the Dworzec junction (−1589, 561).** The 18 m
   bus (pool index 1) comes through the junction connector at 9.1–9.3 m/s (`held = 'pedestrian'` is set but the speed barely
   dips, 10.0 → 9.2 → 9.4 m/s) while a pedestrian walks on that crossing (not waiting, 1.49 m/s, mid-road): the pedestrian's
   centre is 0.07, 0.04, 0.19, 0.33 and 0.48 m outside the hull's side at its front corner over 0.4 s (127.46–127.86 s); the frame at
   127.46 s shows the bus's nose at the zebra with the walker on it right ahead, and the frame at 128.36 s the bus on the zebra with
   the walker already past its side. The same bus and crossing gave a walker inside the hull inflated by 0.2 m in the first load (9.2–9.43 s), so it recurs. The hull is the rigid 18 m
   box of `traffic.js` (the rendered trailer is not simulated), so the figure is the sim's, not a rendered-geometry measurement. This is traffic
   or pedestrian behaviour (the yield decision, `PED_COURTESY`/the 2.6 m margin of the crossing-interval test), so it is **not changed
   here**; it is a backlog item with the numbers above for a user decision.
2. Św. Marcin: with the `+12 s` shift plan 248's onset follows plan 160's by 10.22 s; eastbound traffic still passes both heads on green,
   westbound meets 248's red. Not a defect (documented trade); revisit only if a westbound wave is wanted.
3. The browser has 26 demand-crossing nodes, the headless audit covers 23 (ids offset, four with no counterpart, one audit node with none
   in the browser); `tools/audit-demand-crossings.mjs` could be pointed at the browser's list.

## 6. Not covered

17 of the 26 demand-crossing nodes were not rendered; vehicle heads at the demand nodes were not pixel-sampled (only the Św. Marcin
heads were); audio was checked as scheduled events, not heard; the Dworzec bus runs are two natural samples (seven bus passes, four with
walkers near), not a statistical audit.
