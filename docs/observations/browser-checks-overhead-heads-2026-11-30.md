# Browser checks of the overhead signal heads — 2026-11-30

Inspection of `dc53e16` on `cc-overhead-heads`. Follow-up to
[browser-checks-signals-2026-11-17.md](browser-checks-signals-2026-11-17.md) (method, head numbering) and
[signal-stopline-2026-11-17.md](signal-stopline-2026-11-17.md) (the sign fix that moved every overhead head 10.7–15 m
*past* its stop line). One small code change: a cantilever whose mast hid its own head is re-sited
(`mastOnSightline`, `js/street-details.js`).

**Results in one paragraph.** (1) The browser build has **115** overhead heads (83 cantilever, 31 span, 1 viaduct
bracket after the head 94 fix; 84 / 30 before it). 115 is the full-collider fixture with the real tram and railway
supports and equals the browser to 1 cm. 113 is the `tools/audit-signal-heads.mjs` fixture pinned in
`tests/signal-audit.test.cjs`; the two heads that differ were not identified. The 2026-11-17 record's 114 was the
browser count before the stop-line sign fix moved the heads. (2) After the sign fix the earlier frames show a head 20–30 m away from where it hangs now, so
**none of the 115 had a valid visual check except 12 lead-car frames, 2 rear-queue frames and 2 aerials** recorded on
2026-11-17; all 115 were re-captured here. (3) Every head is visible from the lead car (eye 1.2 m, 1 m behind the line;
14.4–19.3° elevation, always inside a 50° frame pitched +5°) and from a rear queue position (1.2 m eye, 20 m behind the
line in the lane), with traffic hidden. (4) **One defect: head 94** — its arm ran straight down the approach and its mast
stood 1.9 m in front of the lens, 0.08 m off the sightline, hiding about half of the head from the lead car and the
queue. Fixed in two steps: first by a mast-on-sightline rule, then (FIX-1) by a height-aware rule for static signal poles,
because the first re-siting left the old 4.2 m pole covering the right third of the housing from the exact lead eye. Head
94 now hangs on a span at the 10.7 m minimum. (5) No stay or arm passes through a building, tram wire or rail portal; no head floats.
(6) 20 heads (every defect and flagged head) were repeated on WebGL2 low: same results. (7) Observations that are not
defects: four span heads hang 2–3.5 m off their lane's centre; leaves overlap seven heads in the queue frame.

## Environment

- Headless Chrome (`--headless=new --enable-unsafe-webgpu --use-angle=metal`), 1280 × 720, DPR 1, midday
  (`selectTime('midday')`), `Math.random` LCG seed 4242 at navigation, cache disabled. WebGPU **high**
  (`WebGPUBackend`) and `?quality=low&backend=webgl` (**WebGL2 low**, console `[quality] low — url:low`). Ports 8720 /
  9920 (WebGPU) and 9921 (WebGL2); both and the profile directories were removed at the end.
- Harness in the worktree's untracked `.agent-task/` (not committed): `server.mjs` (static server; patches `js/main.js`
  **in memory only** to expose `scene`, `streetDetails`, `trafficSystem`, `tramSystem` and pin the camera),
  `dump-heads.mjs` (headless enumeration and geometry triage), `capture.mjs` (CDP capture), `sheets.py` (contact sheets).
  Screenshots stay in `.agent-task/shots/` and are not committed; this record describes frames in words.
- Browser head positions equal the headless fixture's for all 115 heads (0 mismatches at 1 cm).
- Console: **0 errors and 0 warnings** in every capture run (10 info/log entries each), both backends.
- For the verdict frames the traffic and tram groups were hidden (`trafficSystem.group.visible = false`); the first
  pass with natural traffic had 12 queue or lead frames blocked by a bus, a tram or a pedestrian in the lane (listed in
  the table), which says nothing about the heads.

## 1. Enumeration and earlier coverage

`streetDetails.runtimeHeads.filter((h) => h.overhead)`: 115 heads, along the stop line 10.7–15.0 m (every head),
arm length ≤ 11.9 m, span stays ≤ 54.6 m, span angle ≥ 12.1°, 82 existing / 33 new supports. Indices are the
2026-11-17 numbering (index continuity holds: head 5, 9, 10, 16, 19, 30, 31, 39, 51 are at the earlier records'
coordinates plus the 20–30 m move). Earlier coverage per head is in the last-but-one column; "pre-move frames" show
the same approach with the head 20–30 m away, so they are not counted as a check of today's head.

## 2. Geometry triage (headless, `.agent-task/dump-heads.mjs`)

Full-collider fixture (68,582 colliders, 118,132 tree sites), the real tram and rail layouts. For every head:

| Check | Result |
|---|---|
| Rear-queue sightline (eye 1.2 m in the lane, 15 / 20 / 25 / 30 m behind the line) against building colliders (AABB and OBB, y range) | 0 blocked, 0 eyes inside a building; 20 m used for all 115 |
| Same against tree crowns (ellipsoid from `SPECIES` trunk height and `SPECIES_CROWN_R`, scale) | 0 heads with ≥ 1.5 m of crown on the line (the in-engine ray found one leaf card, head 41) |
| Lead-car sightline (eye 1 m behind the line) against buildings and crowns | 0; elevation 14.4–19.3° |
| Cantilever arm (5.55 m) and mast against buildings | 0 |
| Span stays (at `topY`), drop and masts against buildings | 0 |
| Stays, drops and arms against tram span wires (6.75 m), arms (6.6 m), rail portal beams (elev. + 8.9 m), interior crossings | 0 (the 11 stay segments that touch a tram span wire end at their own traction pole, the documented head 19 case) |
| Existing feet and anchors within 0.6 m of a pole, mast or collider | all 82 |
| Own mast on the lane sightline (plan offset to the eye–head line < 0.5 m) | **1: head 94** (0.08 m, both views) |
| Head over a lane (lateral vs the nearest lane centre) | cantilevers 0 m off; 4 span heads 2.0–3.5 m off (9, 19, 32 at −3.5 m, 50 at +2.0 m), 18 more spans 1.5 m off |
| Head inside the carriageway | 114 of 115; head 113 sits on its edge (lane centre 5.4 m beyond `half` 4.9 m) |

| Other poles (small colliders, tram poles, rail masts, ground-head poles, overhead masts) within r + 0.3 m of the lead or queue sightline (`.agent-task/review-pole-occlusion.mjs`) | 3 heads: **94** (a static 4.2 m signal pole, see section 4) and 49 and 107, where an 8.7 m traction pole stands 0.21 m off the line beside the head's own short-arm mast; in both lead frames it touches the housing edge and leaves every lens clear, so not a defect |

The in-engine check is a single `Raycaster` ray at the head's centre over the visible scene, so it is weaker than the
plan-offset rows above: it found a blocker in exactly one traffic-hidden queue or lead frame (head 41, a maple leaf card
12.7 m away, y 2.7 m; the head stays visible above it) and nothing for head 94 (`total 0` for queue and lead before the
fix, although the mast covered half the housing: the ray goes through the centre and the mast was 0.08 m off it, about
its radius). Head 94 was found by the plan-offset check (`.agent-task/mast-occlusion.mjs`), not by the ray.

## 3. Visual checks

Contact sheets: per head a 100 × 63 px crop (3×) around the projected head for the queue and lead frames, and the
whole frame for the support view; every sheet was opened and read.

- **Rear queue** (1.2 m eye, 20 m behind the line; the geometry found no reason to move the eye for any head): all 115 heads show
  the housing with a lit lens at ≈ 10 px width. Foliage overlaps the head or arm for heads 0, 34, 40, 41, 52, 60, 95
  and 110 (leaf cards; the lens is visible in all). Head 40 (head partly inside a lime's leaves) and head 52 (arm and a
  neighbouring ground head among branches) are the most covered, still readable. Heads 51, 52, 64, 83 and 84 share
  the frame with another head and both read.
- **Lead car**: all 115 frames show the whole housing 3–6 × larger than in the queue; no head is cut off by a building,
  tree, arm or wire. Head 94 was the only one with its own mast in front (see below).
- **Support**: every cantilever frame shows the mast rising from the sidewalk or median, the arm and the head at the
  arm tip; every span frame shows both masts or traction poles and both stays meeting above the head with the drop
  to the housing; head 10 shows the bracket under the viaduct deck; no head floats. The overview frames are 11–25 m
  from the support, so they prove presence and connection, not clearances (those are the geometry rows above and the
  [span audit](signal-spans-2026-11-17.md)). A closer second pass (all 31 span and bridge heads plus ten cantilevers
  with short arms or flagged, 4–11 m from the support, seven sheets) shows each stay leaving its mast top or traction
  pole top, the stays meeting above the head with the drop to the housing, and no stay touching a facade, balcony or
  wire; stays of heads 22, 26, 75 and 77 cross in front of a facade at 10 m without contact (the colliders agree). Short-arm
  cantilevers (96, 99, 106, 107, 112; arm ≈ 1 m) hang the head at the mast top beside it; they read as a head on a pole
  and are visible from both eyes.
- **Head 113**: existing signal pole against a facade corner; a 1 m arm puts the head beside the pole top; a pedestrian
  head sits under it. Visible from both eyes.
- **Head 10** (bridge): the head hangs from the viaduct deck's fascia; both queue and lead frames show it against the
  dark underside, lens lit.

## 4. Defect found and fixed — head 94

- **What:** edge 8527 at (2203.3, −2131.7): cantilever on an existing pole at (2201.9, −2130.3); the arm runs along the
  travel direction, so the mast stands 1.9 m before the head on the lane's centre line. From the lead eye the mast
  covers about half of the housing and the lower lenses; from the 20 m queue eye it is 0.08 m off the sightline (both
  views, `lead-94`, `queue-94` and the close view).
- **Fix 1** (`js/street-details.js`, `findOverhead`): a candidate foot is rejected when it lies within 0.45 m (mast
  radius 0.1 m + head half-width 0.15 m + margin) of the target lane's centre line between 30 m upstream of the stop line
  and 0.5 m short of the head (`mastOnSightline`). Applied to the existing-pole and the new-foot search. The head moved
  to (2205.0, −2133.3) on a new mast at (2204.2, −2134.1) with a 1.1 m arm, 13 m past its line. The old pole stayed
  as a static 4.2 m ground pole 8.75 m past the line and 0.08 m off the lane line. From the exact lead eye (1 m behind
  the line) its top projects to 1.2 + 3.1 × 14 / 9.75 = 5.65 m at the head's distance, above the housing bottom
  (4.85 m): in `webgpu-clear-lead-94` it covered roughly the right third of the housing, part of the amber and green
  lenses (the first draft of this record said it only "grazed ≈ 0.1 m"; that was wrong). It was clear 1 m to either
  side and from the 20 m queue eye (projection 4.6 m). At 10.7 m the same pole would have projected to 4.92 m, so the
  first re-siting even chose a worse distance than the original one.
- **Fix 2 (FIX-1)**: `poleOnSightline` in `findOverhead` also rejects a target when a static signal pole from
  `signalArmPoles` (4.3 m with its cap; the candidate's own foot excluded) stands within 0.3 m of the plan line from
  the lead eye to the target, between the eye and 0.5 m short of the head, and its top projected to the head's distance
  rises above the housing bottom (`OVERHEAD_Y − 0.45`). Applied to the existing-pole and the new-foot search. Head
  dumps (`.agent-task/dump-heads.mjs`, 115 heads: position, type, foot, anchors) before (`dc53e16`, and the Fix 1
  state) and after differ in **head 94 only**; the audit fixture's placements differ in that one head too. Head 94 is
  now a span head at the 10.7 m minimum, (2202.9, −2132.0), 0.5 m off its lane centre, on two 10 m masts: a new one at
  (2203.7, −2133.9) and the former static pole (2201.9, −2130.3), now an anchor, so nothing 4 m high stands in the
  sightline any more; stays 2 m each at 172.6°, lead elevation 19.3°. No stop line, signal plan, timing or traffic code
  is touched (the traffic acceptance run is not needed). Audit pins: runtime poles 99, reused 90, overhead poles 30 /
  reused 83, span heads 28, span poles 20, span reused 31, span new heads 14, cantilever poles 16, new placements hash.
- **After** (WebGPU high, traffic hidden, `fix1-webgpu-*-94` and `fix1-webgl2-*-94`): from the lead eye the whole
  housing hangs from a thin drop between two masts, red/amber/green lens positions clear against sky, with no pole or
  arm over it (the near-side pedestrian head and the pole beside it stand left and right of it); the rear-queue frame
  shows the head under the span with both masts and the wire; the close frame shows both masts, the stays and the
  drop; WebGL2 low lead frame is identical in layout. Console 0 errors / warnings on both backends.
- **Tests:** `tests/overhead-sightline.test.mjs` builds the full-collider world (the `signal-placement` fixture does
  not place head 94) with the real tram and railway supports and checks, for every overhead head, that none of its own
  masts stands within 0.45 m of the lane line before the head and that no static signal pole within 0.3 m of the line
  projects above the housing bottom. It fails on the Fix 1 state with "the pole at 2201.9, −2130.3 covers the head at
  2205.0, −2133.3 (its top projects to 5.65 m ...)" and passes now. `tests/signal-placement.test.cjs` keeps the Fix 1
  test "no overhead head hides behind its own mast from the lane it serves" (fails on `dc53e16` for head 94; it only
  checks the masts of its own fixture).

## 5. WebGL2 low sample (20 heads)

Heads 0, 4, 9, 10, 16, 19, 22, 32, 33, 34, 40, 41, 50, 52, 60, 94, 95, 107, 112, 113 (queue, lead and support, traffic hidden):
all visible with the same foliage, mast and arm relationships as on WebGPU; lens colours and housings read the same,
leaf cards are coarser (`TreeNodeMaterial` low). Head 94 was re-captured after FIX-1 (`fix1-webgl2-*-94`) and shows the span head clear of any pole. Console clean.

## 6. Table of all 115 heads

Columns: index (2026-11-17 numbering), type, edge, head x/z (world m), metres past the stop line / lateral offset from
its lane centre, queue eye distance behind the line and result, lead-car elevation and result, support view, WebGL2
low repeat, earlier coverage, result.

| # | Type | Edge | Head x, z | Past line / off lane (m) | Queue | Lead | Support | WebGL2 | Earlier | Result |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 | cantilever | 3752 | -2786.8, 1986.4 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | WebGL2 low ✓ | lead view 11-17 (post-fix) | OK; foliage overlaps the head or arm in the queue view, lens visible |
| 1 | cantilever | 6313 | -3268.9, 1705.4 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | lead view 11-17 (post-fix) | OK |
| 2 | cantilever | 6315 | -3263.5, 1702.2 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 3 | cantilever | 43 | -284.9, -339.0 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 4 | span | 4479 | 3329.5, 1385.1 | 10.7 / -1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | WebGL2 low ✓ | — | OK; stays 22.9 / 23.4 m, 15.7°, top 10 m |
| 5 | cantilever | 3991 | 3953.6, 2125.2 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | pre-move frames (head 20–30 m away) | OK |
| 6 | cantilever | 54 | 3851.2, 1651.0 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 7 | cantilever | 3568 | 2190.8, -2096.9 | 10.7 / 0 | 20 m: visible | 19.3°: visible | mast + arm seen | — | — | OK |
| 8 | cantilever | 135 | -3237.5, 1714.5 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 9 | span | 7025 | -1570.2, 561.7 | 10.7 / -3.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | WebGL2 low ✓ | lead view 11-17 (post-fix); queue 11-17 (post-fix); pre-move frames (head 20–30 m away) | OK; span head 3.5 m off its lane centre (over the other half of the road; shift search up to 3.5 m); natural-traffic queue frame blocked by a bus, tram or pedestrian; traffic-hidden frame OK; stays 22.2 / 10.1 m, 78.7°, top 7.199999999999999 m |
| 10 | bridge | 157 | -1526.8, 550.8 | 10.7 / 1.5 | 20 m: visible | 19.3°: visible | bracket seen | WebGL2 low ✓ | pre-move frames (head 20–30 m away) | OK; viaduct bracket, head under the deck |
| 11 | span | 8264 | -2068.8, 2399.1 | 10.7 / 1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | — | OK; stays 17.9 / 16 m, 117.5°, top 10 m |
| 12 | cantilever | 6300 | -1741.3, -1333.6 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 13 | cantilever | 3450 | -786.5, -1209.4 | 13.1 / 0 | 20 m: visible | 16.3°: visible | mast + arm seen | — | aerial 11-17 (post-fix) | OK |
| 14 | cantilever | 6721 | -2416.6, 2200.3 | 12.0 / 0 | 20 m: visible | 17.5°: visible | mast + arm seen | — | — | OK |
| 15 | span | 280 | -1498.2, 229.5 | 10.7 / -0.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | lead view 11-17 (post-fix); queue 11-17 (post-fix) | OK; stays 30.8 / 34.8 m, 122.8°, top 10 m |
| 16 | span | 3746 | -2727.4, 2064.3 | 10.7 / 0.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | WebGL2 low ✓ | lead view 11-17 (post-fix); pre-move frames (head 20–30 m away) | OK; stays 8.5 / 9.1 m, 19.3°, top 10 m |
| 17 | cantilever | 358 | -1019.8, -824.2 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 18 | span | 4402 | -460.2, 955.8 | 10.7 / -0.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | — | OK; stays 37.1 / 48.4 m, 18.7°, top 10 m |
| 19 | span | 7168 | -454.0, 957.9 | 14.0 / -3.5 | 20 m: visible | 15.3°: visible | masts + 2 stays seen | WebGL2 low ✓ | lead view 11-17 (post-fix); aerial 11-17 (post-fix); pre-move frames (head 20–30 m away) | OK; span head 3.5 m off its lane centre (over the other half of the road; shift search up to 3.5 m); stays 5.2 / 13 m, 177.1°, top 7.199999999999999 m |
| 20 | span | 5946 | -718.9, -1387.7 | 10.7 / 1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | — | OK; stays 13 / 16 m, 24°, top 10 m |
| 21 | cantilever | 3753 | -2811.3, 2018.3 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 22 | span | 4080 | -1182.9, 587.5 | 10.7 / -1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | WebGL2 low ✓ | lead view 11-17 (post-fix) | OK; stays 20.8 / 19.4 m, 113°, top 10 m |
| 23 | cantilever | 3564 | 389.5, -976.2 | 10.7 / 0 | 20 m: visible | 19.3°: visible | mast + arm seen | — | — | OK |
| 24 | cantilever | 4004 | -1724.9, -1425.5 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK; natural-traffic queue frame blocked by a bus, tram or pedestrian; traffic-hidden frame OK |
| 25 | cantilever | 6526 | 2176.2, -2111.2 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 26 | span | 425 | -1073.4, 309.1 | 10.7 / -1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | — | OK; stays 16.9 / 18.8 m, 80.9°, top 10 m |
| 27 | cantilever | 4247 | -2832.8, 563.5 | 14.2 / 0 | 20 m: visible | 15.1°: visible | mast + arm seen | — | lead view 11-17 (post-fix) | OK; natural-traffic queue frame blocked by a bus, tram or pedestrian; traffic-hidden frame OK |
| 28 | cantilever | 6223 | -2836.4, 569.6 | 12.2 / 0 | 20 m: visible | 17.3°: visible | mast + arm seen | — | — | OK |
| 29 | cantilever | 1944 | -3556.7, 1451.8 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 30 | span | 5039 | 1423.9, 565.5 | 10.7 / -1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | pre-move frames (head 20–30 m away) | OK; stays 14.5 / 19.8 m, 15.4°, top 10 m |
| 31 | cantilever | 5094 | 1943.8, 2557.2 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | pre-move frames (head 20–30 m away) | OK |
| 32 | span | 1622 | -752.3, -1256.8 | 10.7 / -3.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | WebGL2 low ✓ | — | OK; span head 3.5 m off its lane centre (over the other half of the road; shift search up to 3.5 m); stays 15.3 / 16.8 m, 176.4°, top 7.199999999999999 m |
| 33 | span | 5931 | -757.3, -1251.1 | 10.7 / -1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | WebGL2 low ✓ | — | OK; stays 49.9 / 54.6 m, 12.1°, top 10 m |
| 34 | span | 6495 | -762.0, -1244.1 | 10.7 / 0.1 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | WebGL2 low ✓ | — | OK; foliage overlaps the head or arm in the queue view, lens visible; stays 15.2 / 3.9 m, 179.1°, top 7.199999999999999 m |
| 35 | cantilever | 3225 | 3021.6, 2193.4 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 36 | cantilever | 4472 | 3131.6, 1808.8 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 37 | cantilever | 3217 | 3219.9, 2315.9 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 38 | cantilever | 1763 | -943.4, -2061.3 | 10.7 / 0 | 20 m: visible | 19.3°: visible | mast + arm seen | — | — | OK |
| 39 | cantilever | 1950 | -1818.4, -1120.2 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | pre-move frames (head 20–30 m away) | OK |
| 40 | cantilever | 1949 | -1783.7, -1101.0 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | WebGL2 low ✓ | — | OK; foliage overlaps the head or arm in the queue view, lens visible |
| 41 | cantilever | 8029 | -694.1, -1378.4 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | WebGL2 low ✓ | pre-move frames (head 20–30 m away) | OK; foliage overlaps the head or arm in the queue view, lens visible |
| 42 | cantilever | 4563 | -2439.8, 2230.5 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 43 | cantilever | 6960 | 134.9, -2455.9 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 44 | cantilever | 4473 | 3166.4, 1818.8 | 13.4 / 0 | 20 m: visible | 15.9°: visible | mast + arm seen | — | — | OK |
| 45 | cantilever | 5076 | -3072.6, -110.9 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 46 | cantilever | 5077 | -3110.9, -122.9 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 47 | cantilever | 2628 | -2095.1, 2425.7 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 48 | cantilever | 9035 | -2742.5, -1291.1 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK; arm 1.7 m: head hangs at its mast |
| 49 | cantilever | 2660 | -3122.2, 1221.5 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK; arm 1 m: head hangs at its mast |
| 50 | span | 3744 | -1341.6, 2628.1 | 10.7 / 2 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | WebGL2 low ✓ | — | OK; span head 2 m off its lane centre (over the other half of the road; shift search up to 3.5 m); natural-traffic queue frame blocked by a bus, tram or pedestrian; traffic-hidden frame OK; stays 22.2 / 18.1 m, 134.7°, top 7.199999999999999 m |
| 51 | cantilever | 4879 | 3153.7, -102.6 | 10.7 / 0 | 20 m: visible | 19.3°: visible | mast + arm seen | — | pre-move frames (head 20–30 m away) | OK; a neighbouring head shares the frame, both visible |
| 52 | cantilever | 4882 | 3152.9, -101.4 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | WebGL2 low ✓ | — | OK; foliage overlaps the head or arm in the queue view, lens visible; a neighbouring head shares the frame, both visible |
| 53 | cantilever | 3087 | 3149.7, -123.9 | 10.7 / 0 | 20 m: visible | 19.3°: visible | mast + arm seen | — | — | OK |
| 54 | cantilever | 3151 | -3027.9, -443.6 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 55 | cantilever | 3150 | -2990.2, -429.8 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 56 | cantilever | 4246 | -2836.4, 602.7 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 57 | cantilever | 4757 | 2537.4, 2681.8 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 58 | span | 3226 | 3052.3, 2219.5 | 15.0 / 1.5 | 20 m: visible | 14.4°: visible | masts + 2 stays seen | — | — | OK; two adjacent masts 2.1 / 3.8 m from the head with short 31.9° stays (a gallows-like span over the corner plaza), top 10 m; visible and connected |
| 59 | cantilever | 3934 | -930.9, -2109.5 | 14.7 / 0 | 20 m: visible | 14.6°: visible | mast + arm seen | — | — | OK |
| 60 | cantilever | 9034 | -2740.9, -1257.9 | 14.2 / 0 | 20 m: visible | 15.1°: visible | mast + arm seen | WebGL2 low ✓ | lead view 11-17 (post-fix) | OK; foliage overlaps the head or arm in the queue view, lens visible |
| 61 | cantilever | 3402 | 926.1, 1992.4 | 12.1 / 0 | 20 m: visible | 17.4°: visible | mast + arm seen | — | — | OK |
| 62 | cantilever | 3403 | 889.6, 1985.2 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | lead view 11-17 (post-fix); pre-move frames (head 20–30 m away) | OK |
| 63 | cantilever | 3404 | 1237.5, 1035.3 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 64 | span | 3461 | -288.6, -357.8 | 10.7 / -1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | — | OK; a neighbouring head shares the frame, both visible; stays 25.9 / 29.7 m, 34.9°, top 10 m |
| 65 | span | 3533 | -295.7, -361.1 | 10.7 / -1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | — | OK; stays 29.7 / 30.3 m, 32.9°, top 10 m |
| 66 | cantilever | 3745 | -2692.5, 2046.0 | 10.7 / 0 | 20 m: visible | 19.3°: visible | mast + arm seen | — | — | OK |
| 67 | cantilever | 3817 | -1122.0, 2738.8 | 14.0 / 0 | 20 m: visible | 15.3°: visible | mast + arm seen | — | lead view 11-17 (post-fix); pre-move frames (head 20–30 m away) | OK |
| 68 | span | 8126 | -1195.9, 634.6 | 10.7 / -1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | — | OK; stays 11.1 / 7.8 m, 57°, top 10 m |
| 69 | cantilever | 4432 | 46.5, -2007.5 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 70 | cantilever | 8286 | -963.6, 483.5 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 71 | cantilever | 7918 | 2100.4, -1627.9 | 13.4 / 0 | 20 m: visible | 15.9°: visible | mast + arm seen | — | — | OK |
| 72 | cantilever | 4128 | -1289.1, -556.8 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 73 | span | 4248 | -1154.1, 658.2 | 10.7 / -1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | pre-move frames (head 20–30 m away) | OK; stays 27.2 / 33 m, 59°, top 10 m |
| 74 | span | 7021 | -1170.3, 646.4 | 10.7 / -1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | — | OK; stays 25 / 38.5 m, 51.4°, top 10 m |
| 75 | span | 4266 | -1017.6, -415.2 | 10.7 / -1 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | lead view 11-17 (post-fix) | OK; stays 11.3 / 23.2 m, 111.9°, top 10 m |
| 76 | cantilever | 6208 | 78.3, 1068.0 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK; natural-traffic queue frame blocked by a bus, tram or pedestrian; traffic-hidden frame OK |
| 77 | span | 4510 | 271.4, -247.4 | 10.7 / 1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | pre-move frames (head 20–30 m away) | OK; stays 13.5 / 13.5 m, 12.8°, top 10 m |
| 78 | cantilever | 6259 | -3503.8, -971.1 | 10.7 / 0 | 20 m: visible | 19.3°: visible | mast + arm seen | — | pre-move frames (head 20–30 m away) | OK |
| 79 | cantilever | 6162 | 1531.7, -631.7 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 80 | cantilever | 6163 | 1570.7, -635.2 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | pre-move frames (head 20–30 m away) | OK |
| 81 | cantilever | 4983 | -3917.0, 1079.5 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 82 | cantilever | 6333 | -3935.6, 1048.9 | 13.5 / 0 | 20 m: visible | 15.8°: visible | mast + arm seen | — | — | OK |
| 83 | span | 6837 | -3215.0, 1635.6 | 10.7 / -1 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | — | OK; a neighbouring head shares the frame, both visible; stays 24.4 / 28 m, 17°, top 10 m |
| 84 | span | 6838 | -3215.3, 1636.2 | 10.7 / -1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | pre-move frames (head 20–30 m away) | OK; a neighbouring head shares the frame, both visible; stays 25.2 / 31.2 m, 115.4°, top 10 m |
| 85 | cantilever | 6346 | -3245.3, 1655.6 | 12.0 / 0 | 20 m: visible | 17.5°: visible | mast + arm seen | — | — | OK |
| 86 | span | 8743 | -2374.1, 1577.5 | 10.7 / -1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | — | OK; stays 11.1 / 22.2 m, 132°, top 10 m |
| 87 | cantilever | 5777 | -3895.8, 1064.9 | 10.7 / 0 | 20 m: visible | 19.3°: visible | mast + arm seen | — | — | OK |
| 88 | cantilever | 6330 | -3909.0, 1035.3 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 89 | cantilever | 7919 | 2069.9, -1648.4 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK; arm 1.1 m: head hangs at its mast |
| 90 | cantilever | 6014 | 1952.6, -7.9 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 91 | span | 6183 | -1139.2, 555.8 | 10.7 / 0.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | — | OK; stays 42.5 / 42.7 m, 24.6°, top 7.199999999999999 m |
| 92 | cantilever | 6236 | -1254.1, -544.6 | 12.0 / 0 | 20 m: visible | 17.5°: visible | mast + arm seen | — | — | OK; natural-traffic queue frame blocked by a bus, tram or pedestrian; traffic-hidden frame OK |
| 93 | cantilever | 8760 | -2332.8, 338.6 | 11.5 / 0 | 20 m: visible | 18.2°: visible | mast + arm seen | — | pre-move frames (head 20–30 m away) | OK; natural-traffic queue frame blocked by a bus, tram or pedestrian; traffic-hidden frame OK |
| 94 | span | 8527 | 2202.9, -2132.0 | 10.7 / 0.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | WebGL2 low ✓ | pre-move frames (head 20–30 m away) | **Defect (fixed in two rounds)**: own mast, then the old static pole, hid the head; now a span on two 10 m masts, stays 2 m, 172.6° |
| 95 | span | 6643 | 2646.3, 2579.2 | 10.7 / 1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | WebGL2 low ✓ | — | OK; foliage overlaps the head or arm in the queue view, lens visible; stays 16.8 / 16.1 m, 129.3°, top 10 m |
| 96 | cantilever | 7375 | 1606.1, -2442.5 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK; arm 1 m: head hangs at its mast |
| 97 | cantilever | 6738 | -1232.7, 910.3 | 10.7 / 0 | 20 m: visible | 19.3°: visible | mast + arm seen | — | — | OK |
| 98 | cantilever | 6959 | 174.2, -2447.1 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | pre-move frames (head 20–30 m away) | OK |
| 99 | cantilever | 7376 | 1594.0, -2406.8 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK; arm 1 m: head hangs at its mast |
| 100 | cantilever | 10347 | -4874.9, 1447.2 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 101 | cantilever | 9411 | -4851.7, 1473.8 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK; natural-traffic queue frame blocked by a bus, tram or pedestrian; traffic-hidden frame OK |
| 102 | span | 10033 | -4388.9, -393.0 | 10.7 / -1.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | — | OK; stays 13.4 / 24.6 m, 147°, top 10 m |
| 103 | cantilever | 9414 | -4372.8, -423.6 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK |
| 104 | cantilever | 9509 | -4858.5, 1432.3 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK; natural-traffic queue frame blocked by a bus, tram or pedestrian; traffic-hidden frame OK |
| 105 | span | 10461 | -4740.3, 820.6 | 10.7 / 0.5 | 20 m: visible | 19.3°: visible | masts + 2 stays seen | — | — | OK; stays 6.2 / 9.6 m, 25.6°, top 10 m |
| 106 | cantilever | 10462 | -4717.0, 843.2 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | pre-move frames (head 20–30 m away) | OK; arm 0.7 m: head hangs at its mast |
| 107 | cantilever | 11054 | -4201.7, 1193.1 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | WebGL2 low ✓ | — | OK; arm 1 m: head hangs at its mast; natural-traffic queue frame blocked by a bus, tram or pedestrian; traffic-hidden frame OK |
| 108 | cantilever | 10826 | -5439.6, 2004.0 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK; natural-traffic queue frame blocked by a bus, tram or pedestrian; traffic-hidden frame OK |
| 109 | cantilever | 10806 | -5398.8, 2053.7 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | pre-move frames (head 20–30 m away) | OK |
| 110 | cantilever | 10830 | -5485.2, 2044.7 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK; foliage overlaps the head or arm in the queue view, lens visible |
| 111 | cantilever | 12733 | -5659.0, 2169.1 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | — | — | OK; natural-traffic queue frame blocked by a bus, tram or pedestrian; traffic-hidden frame OK |
| 112 | cantilever | 12734 | -5638.8, 2203.1 | 15.0 / 0 | 20 m: visible | 14.4°: visible | mast + arm seen | WebGL2 low ✓ | — | OK; arm 1 m: head hangs at its mast |
| 113 | cantilever | 12604 | -8559.5, -2575.4 | 12.3 / 0 | 20 m: visible | 17.1°: visible | mast + arm seen | WebGL2 low ✓ | pre-move frames (head 20–30 m away) | OK; foot is an existing pole against a facade corner, lane centre 5.4 m beyond `half` 4.9 m (geometry flag only); arm 1 m: head hangs at its mast |
| 114 | cantilever | 11326 | -6411.7, 2588.7 | 10.7 / 0 | 20 m: visible | 19.3°: visible | mast + arm seen | — | pre-move frames (head 20–30 m away) | OK |

## 7. Open items

1. Head 58's span stands as two 10 m masts close to the head (gallows-like); visible and connected, not a defect class.
2. 22 span heads hang 1.5–3.5 m off their lane centre (the span search shifts the target up to ±3.5 m to find a straddling
   anchor pair). All are visible from the lead car; a stricter bound would cost spans (class C risk), not changed.
3. Balconies are not in the collider set, so the geometry triage and the in-engine ray do not model them; the frames
   show none in front of a head.
4. Leaf-card occlusion is judged on frames at midday in summer foliage only; no leaf-off or wind check.
5. The audit fixture counts 113 overhead heads, the full-collider build and the browser 115; the two heads that differ
   were not identified (the audit pins in `tests/signal-audit.test.cjs` stay the audit-fixture numbers).
6. Out of scope, seen in `webgpu-clear-lead-10`: a white arched parapet piece stands on the carriageway under the
   viaduct, about 6 m ahead of head 10's lead eye, near (−1521.6, 553.4) on edge 157 (removed, see
   [stray-parapet-2026-11-30.md](stray-parapet-2026-11-30.md)).
