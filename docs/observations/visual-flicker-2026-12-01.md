# Visible flicker, shimmer and pop-in — 2026-12-01

Branch `cc-visual-flicker` on `a4ad187`. Four exactly-coplanar layer pairs fixed (each with a test that fails on the old code);
the rest is ranked below and in the backlog. No traffic or pedestrian behaviour changed, no draw call, mesh or program added.

## Depth precision first (what can fight)

A probe added to the live scene (pairs of 40 × 40 m planes, one with 1 × 1 and one with 3 × 5 segments, 0.2 / 0.1 / 0.05 / 0 mm
apart, camera 300 m straight above, then 1,500 m) shows the reversed float32 depth buffer separates **0.2 mm and up** on both
WebGPU high and WebGL2 low (`renderer.reversedDepthBuffer` true, `EXT_clip_control` present, so the fallback keeps the float
precision). 0.1 mm gave rare stripes, 0.05 mm and 0 mm striped across the whole plane. So the "1 cm apart" layers of the
backlog (granite bed 0.40 / lawn 0.41, plaza 0.24 / sidewalk 0.22, lawn 0.26 / path 0.2384…0.2392 at 0.4 mm steps) are **not** a flicker
risk at the origin-near coordinates the city uses; only faces at the *same* height are. That turned the task into finding exact ties.

## Method

1. **Headless layer ladder** (`.agent-task/layers/`, scratch): the real `city-grid.js` run with the three stub, every
   `createExtrudedPolygonMesh` / `createFlatPolygonMesh` call recorded with its top height and material factory. Ladder: road deck 0.00, curbs
   0.18 / 0.20 / 0.22, sidewalks 0.22, plaza paving 0.24, park paving and sidewalk lawn 0.26, paths 0.238–0.2392, granite beds 0.40, bed lawn 0.41.
   Visible-conflict pass (top layer vs next layer below it within 3 cm) ranked by area: bed lawn over granite (1 cm, whole parks), plaza paving over
   sidewalk (2 cm, 76 k m² of sample cells), then the exact ties below.
2. **Live census** (`.agent-task/census.mjs`, scratch): in the running page every non-instanced, visible, colour-writing mesh (shadow proxies
   excluded) is walked in world space; every up-facing triangle with y under 3 m (a second run under 14 m) is bucketed by height and 16 m cell, and triangles of
   different meshes within **0.3 mm** of one height that overlap in plan (centroid / inner-point containment) are grouped by material pair.
   First run 954 k horizontal triangles with both facings, then 541 k up-facing only (down faces are culled, so they cannot fight).
3. Browser (headless Chrome 158, Apple M5 Pro, `--use-angle=metal`, 1280 × 720): WebGPU high on 9920, `?quality=low&backend=webgl` on 9921, `scene` and a free
   camera exposed by an in-memory patch of `main.js` in a scratch static server. Console empty (0 errors / warnings) on both backends after the fixes.

## Ranked findings

| # | Where | Pair | Gap | Seen | Status |
|---|---|---|---|---|---|
| 1 | Overpass balustrade arches: Bolesława Krzywoustego (783 triangle pairs), Wiadukt Dolna Wilda, Panny Marii, Prymasa Augusta Hlonda, Bukowska, Most Dworcowy / Uniwersytecki, Słowiańska, Wiadukt Ganowicza, "Bridge" (~1,500 pairs) | arch opening floor (deck material) × grid sidewalk | **0** (both 0.22) | pale sliver along the floor of each arch | **fixed** |
| 2 | Zamek park (418, 92) and the other partial-park lawns | sidewalk lawn top × park paving | **0** (both 0.26), 32 pairs | lawn won every frame here, nothing seen | **fixed** (1 cm) |
| 3 | Ławica apron, (-6350, -1093) | yellow × white airport paint | **0** (both 0.055), 7 pairs | not looked at | **fixed** (5 mm) |
| 3b | Ławica runway, ~10,540 m² at (-8710, -1801), (-8128, -1617), (-7123, -1319) | runway concrete × taxiway / apron / helipad tarmac | **0** (both 0.035) | ragged dark tarmac edge across the runway's right side from 70 m (`F4-airport-before.png`) | **fixed** (tarmac 5 mm lower) |
| 4 | West outskirts (-7777…-7757, 485…601), 553 pairs | 0.22 park curb under a non-park block's 0.22 sidewalk | 0 | reproduced with the upper layers hidden in the diagnostic view | **fixed** (park curb 1 cm lower) |
| 5 | Landmarks at y 9.76 (1042, 471) 38; y 6.5 (-1695, 566) 16; y 11.36 (945, 640) 8; y 6.65 (-69, 21) 6; y 9–11.8 along x 6–10, z 20–66 | landmark slab × landmark slab | 0 | probably inside buildings, not confirmed | backlog |
| 6 | Parks everywhere | granite bed 0.40 × lawn 0.41; plaza 0.24 × sidewalk 0.22; park paths 0.4 mm steps (-706, 20) | 1 cm, 2 cm, 0.4 mm | nothing (screenshots at street eye and 30 m) | left: above the 0.2 mm measured limit |
| 7 | Ground layers of two LandUse lawn tiles, bed pieces | adjacent tiles at 0.262 | 0 | 1–3 triangles each on tile seams, same material | left (same material, same colour) |

## Fixes

- **`js/bridges.js`**: `ARCH_SILL = 0.27` for the balustrade panel's arch opening (was `0.22`, the sidewalk top `SW_TOP`). The census pair count under 3 m fell from 1,530
  (every row with a bridge or viaduct member) to 0; the arches lose 5 cm of opening height. Test `overpass balustrade arch sills stay clear of the 0.22 m sidewalk top`.
- **`js/city-grid.js`**: `SIDEWALK_LAWN_H = 0.07` (top 0.27) for the four sidewalk / partial-park lawn sites, was `0.06` (top 0.26 = `PARK_Y`). The source-sliced tests
  `partial-park-road-clearance`, `partial-service-road-clearance`, `milczanska-park-clearance`, `teatr-polska-surroundings`, `park-paving` and
  `tools/audit-park-lamps-trees.mjs` follow the new text / height. Test `sidewalk and partial-park lawns sit 1 cm above the 0.26 m park walks`.
- **`js/airport.js`**: `YELLOW_LIFT = 0.005` added to every yellow vertex before the mesh is built. Test `airport yellow paint lies above the white paint it crosses`.
- **`js/airport.js`**: `TARMAC_Y = SURFACE_Y - 0.005` (0.030) for taxiway, apron and helipad tarmac, so the runway concrete (0.035) wins where the rings overlap; still above the y = 0 land deck and 25 mm under the paint. Test `airport taxiway tarmac lies below the runway concrete it overlaps` (fails on the old equal heights).

## Views in words

- **Fix 1, WebGPU high and WebGL2 low** (camera 1.5 m over the Krzywoustego sidewalk at (1999.2, 1949.6), looking down at an arch): before, the arch floor was the
  sidewalk paving with a pale thin band along the sill edge; after, a clean 5 cm grey step across the arch, floor paving unchanged, no band, identical on both backends.
  A street-level view of the same overpass looks unchanged apart from the sill step.
- **Fix 2:** Zamek park (413, 80) from a path and from 0.55 m above the grass: the lawn meets the path at the same edge as before. The fix is judged by the census
  (the 32 triangle pairs are gone); no stripe was ever visible here, ties resolved in the lawn's favour.
- **Fix 3:** the airport markings after the fix show the same paint; census pair gone.
- **Fix 3b, WebGPU high** (drone 70 m up at (-8710, 70, -1760) looking at (-8710, 0, -1801), `F4-airport-before.png` / `F4-airport-after.png`): before, a dark tarmac wedge with a jagged, sawtooth edge cut into the grey runway concrete beside the threshold bars; after, the runway is one clean grey surface and the tarmac meets it in a straight edge. Console clean.
- **Scenic cameras** (nine presets contact sheet, WebGL2 low, golden hour): Rynek (Ratusz and Domki), Katedra, Zamek, Cytadela, Malta, Bulwary, Bałtyk, Dworzec
  and the drone view show nothing floating, sunk or clipped by a generic building or tree at that size. WebGPU high was not swept.

## Balcony LOD (code analysis only, no change)

`balconies.js` splits stacks at `NEAR_DISTANCE` 90 m from the *stream focus*, which `buildings.js` moves only after 18 m of travel, so the near/far boundary a viewer
meets is anywhere between 72 and 108 m; a stack is rebuilt only on that 18 m step, so it cannot oscillate frame to frame. Near and far use the same
stone/iron colours and picket pitch; the far box has no console brackets or ring/scroll/lattice band and its rail sits 3 cm outboard (`f = FRONT - 0.03` in the near
model). At 72 m a 0.4 m band is under 3 px at 1280 px with 56° fov, so by this arithmetic no hysteresis is needed. This is code analysis only: no walk-past, frame pair or pop-in measurement was made in the browser, so a visible jump is neither confirmed nor ruled out. Left as is.

## Panel-material shimmer (code analysis only)

The fine-pattern materials in `tsl-materials.js` already filter every stripe with `fwidth` (`lineAA`, `gridLine`, `filteredPulse`, drape/pleat fade, window glow at mean
level under one pixel). No new aliasing was looked for in motion; a frame-pair method was tried (four 0–1.2 cm camera nudges) and dropped: moving procedural textures gave 4–40 % pixel
change from the animation (traffic, wind, sky) alone, so the metric could not tell shimmer from motion.

## Census blind spot and the big-triangle pass

The first census skipped triangles spanning more than 400 cells of 16 m (large sidewalk, park paving and lawn pieces, 7,168 of 541 k), which is how the runway/tarmac tie was missed.
The pass was extended (`.agent-task/census.mjs`, scratch): each big triangle is probed on a grid (4 m, at most 900 points) against every small triangle in the cell hash and every
other big triangle within 3 mm of its height, and a probe is counted *visible* when no up-facing triangle higher than the pair covers the point. 1.05 M probes, ten pairs found, none visible:

| Pair | Gap | Sampled area | Visible | Example |
|---|---|---|---|---|
| 0.22 curb (`5cc4`) × 0.22 sidewalk (`9302`), west outskirts | **0** | 199,487 m² | 0 | (-8125.8, 543.4) |
| 0.26 park paving × LandUse lawn / ground at 0.262 (Lawn-16,1; -17,2; -17,1; -16,0; -16,2; -9,-5; 8,-4; Ground 7,-3) | 2 mm | 102,783 + 21,204 + 17,285 + 12,204 + 8,397 + 5,686 + 4,760 + 1,764 + 464 m² | 0 | (-8139.1, 570.3), (-8655.7, 1184.7), (3756.1, -1046.9) |

The 0.22 tie lies under the 0.26 paving and the 0.40 / 0.41 beds at every probe. The 2 mm pairs are above the measured
0.2 mm limit and covered by the park beds. The 10 cm rim needed a finer pass.

### West outskirts curb follow-up

A 10 cm grid over x −7850…−7700 and z 410…670 plus 5 cm steps along the park outline found that the higher walk,
granite bed and lawn cover every sampled curb/sidewalk overlap in that window. In the regular WebGPU high view at
(−7800, 506.2) the lawn covers the overlap. Hiding those upper layers and colouring the curb magenta and sidewalk
green reproduced z-fighting on WebGPU high. At 1.65 m eye height, four 4 mm sideways camera steps flipped up to
120,600 pixels within a 180 × 670 px crop inside the sidewalk. After lowering the park curb from 0.22 to 0.21 m,
all 120,600 pixels in that crop were green in every frame on WebGPU high and WebGL2 low. Both runs had a clean
browser console. The sidewalk at 0.22 m wins wherever the surfaces overlap. The curb keeps its 10 cm plan width and
the park walk stays at 0.26 m. The park-paving regression test checks the gap on emitted triangles at
(−8125.8, 543.4), where both surfaces overlap.

## Not covered

- Vertical offsets under 2 cm (facade panels, shop signs, glass): the vertical (facade / sign / glass) scan was **not done**.
- Balcony LOD pop-in and panel-material shimmer: code analysis only, nothing measured or compared in the browser.
- Scenic cameras: swept on WebGL2 low only, not WebGPU high. **Open item:** the Bałtyk tile of the contact sheet has a dark band about 1/8 of the frame wide down its left edge
  (maybe a nearby wall clipping the camera); look at it in a WebGPU high sweep.
- Instanced meshes, building roofs above 14 m, moiré in motion. See the backlog.
