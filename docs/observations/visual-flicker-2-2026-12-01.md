# Visible flicker, round 2: facades, balconies, Bałtyk camera — 2026-12-01

Branch `cc-visual-flicker-2` on `761ad2d`. Follows [round 1](visual-flicker-2026-12-01.md) (depth precision: reversed float depth
separates 0.2 mm and up, so the rules below use 5–10 mm). Browser: headless Chrome 158, Apple M5 Pro, `--use-angle=metal`,
1280 × 720, WebGPU high and (where stated) `?quality=low&backend=webgl`. Console empty after every fix. No traffic or pedestrian change;
no draw call, mesh or program added; the new box pass runs once at build (51,619 boxes, ~50 pulled).

## Method

- **Vertical census** (scratch, in the live page): every vertical triangle of the visible `CityBlocks` meshes (instances expanded, 856 k) in world
  space, bucketed by normal and plane offset; triangles of different instances with the same facing within 1 cm and overlapping in
  the plane (> 0.05 m in both directions) are pairs, grouped by mesh kind. A pair is "outside" when horizontal rays from 3 cm in front
  of the face cross an even number of closed solids (not hidden inside a neighbour). Outskirts, Canopies and Bridges run the same way.
- **Browser confirmation:** the roofs / cornices of a site made emissive magenta so a tie between roof (or stone) and wall shows as
  flipping pixels, then 6 camera nudges of 3 mm; count pixels that flip between frame 0 and frame i.
- **Headless:** the real `buildCityBlocks` with `createFacadeBoxes` and `roofs.js` recorded.

## Findings and fixes

| Pair | Gap | Triangle pairs | Seen | Status |
|---|---|---|---|---|
| Gable roof end × wall below it (eave-drop strip, 8–26 cm tall) | 0 | 29,792 | dotted line / ragged edge along the top of gable walls; magenta test: 655–928 pixels flip per nudge in a 400 × 40 px band | **fixed**: gable ends 5 mm proud (`GABLE_PROUD`); 0–6 flips per nudge after |
| Cornice × wall (`corniceReach` 0 beside a part that covers only part of the side) | 0 | 1,920 | cornice band appears / vanishes between frames (3 mm nudges) | **fixed**: reach 0.01; band stable in all 6 frames |
| Facade box × facade box (overlapping parts, coplanar front or side) | 0 – 0.5 mm | 312 (75 box pairs, 13,867 m²) | not found in a clean browser view (see below) | **fixed** by `separateCoplanarWalls` (shorter wall pulled 1 cm behind); the headless count 75 → 0 |
| Roof × roof (prism / gambrel gable ends on a party wall) | 0 | ~500 | small, same-colour most of the time | [Reviewed in both renderers](#party-wall-gable-follow-up) |
| Dormer × roof, other 8.8 mm pairs | ≥ 2 mm | ~60 | — | left: above the 0.2 mm limit |
| Outskirts (46,753 buildings), canopies, bridges | — | 0 new | — | clean (bridge piers pairs at y −0.34 are same-mesh, underwater) |

Shop signs and awnings (0.15 m proud of the wall, streamed near the player) and balcony slabs did not appear in the census as ties.

Tests (`tests/facade-ties.test.cjs`, each fails on the old code: gable ridge equal to its wall, 75 tied box pairs, 19,971 cornice walls in a wall's plane).
The cornice change moves the cornice records in `allBlocks`, so five pinned digests were re-pinned (`buildings-density`, `landmark-heights`); footprints and colliders are unchanged
(checked: identical with the cornice lists stripped).

**Box × box, browser-confirmed in review** (WebGPU high): at (2475, −2244), NE industrial, a yellow brick hall lies inside a red one with coplanar
south walls (18 × 7.4 m). Before: diagonal z-fight edges across the wall, 33k–92k px flip per 4 mm camera nudge; after: one solid red wall,
1.1k–3.3k px (edge aliasing). Headless census: 75 → 0 tied pairs. (The implementer's own site, -536, -2281, was roof-only from the poses tried.)

## Balcony LOD (browser)

Same camera 25 / 50 / 75 / 100 / 130 m in front of the stack at (-1007, 3.9, 169) with `NEAR_DISTANCE` 90 (near model) and 0 (far box), pixel diff in a window around
the balcony (>30/765 levels): 4,240 of 127 k px at 25 m, 589 of 32 k at 50 m, 264 of 14 k at 75 m, **0 at 100 m and 130 m**. The stream focus moves in 18 m steps, so the switch a viewer meets is at 72–108 m: the worst case (72 m) differs by about 2 % of a 170 × 85 px window, mean 1.5 levels;
at 100 m and beyond the two models render identically. WebGPU high only. No hysteresis, no distance change: a switch needs a stream rebuild, which cannot oscillate.

## Panel-material shimmer (browser)

A brick facade at 50 / 100 / 150 / 200 m, four 2 cm sideways steps, mean absolute difference of the central 300 × 180 px at full resolution against the same after 4× box downsampling
(shimmer would show as a high full-resolution difference and a low downsampled one): ratios 1.5 / 2.3 / 1.6 / 1.6 on WebGPU high, 1.3 / 1.8 / 1.1 / 1.3 on WebGL2 low, full-resolution means
0.4–1.5 levels (the 100 m row, 8.5 and 6.7, is content moving in the window). No shimmer found; no mip or LOD change.

## Bałtyk scenic camera

The dark band (left ~290 px, a black prism and a tan wall in the lower left, WebGPU high, confirmed: it was there too) was Bałtyk's own geometry: the eye stood 3 m from the riser of the next terrace
(the `[16, …]` / `[17, …]` parts), which fills the left of an 85° horizontal view. A scan of eye positions on the terrace (down-ray at 1.4–1.9 m, 9 × 5 rays over the frame, 12 m threshold) found a
corner 1.5 m east and 0.5 m south that has no landmark surface within 12 m in the frame at all five pan phases (0 of 45 rays vs 44 % of the left band before).
`baltyk` eye: `onSite('Bałtyk', …, 10, -9.5)` → `(11.5, -9.3)`. After: the band and the wall are gone (`s-baltyk-gpu-after.png`). The nine presets were swept on WebGPU high (contact sheet): no band or clipped wall in the others.

## (a) landmark slab ties

Down-rays from 150 m at nine points around each listed site (y 9.76, 6.5, 11.36, 6.65 and the Rynek block): the highest surface is 0.05–4 m above the tied slab everywhere (roofs or the next slab),
so none of the ties can be seen from above and they face up only. Nothing moved.

## (d) instanced meshes

Vertical: `Outskirts` + `Canopies` + `Bridges` (435 k vertical triangles) have no visible tie. Horizontal faces of the 12.9 M-triangle `StreetDetails` and 3.5 M `TramInfrastructure` instances were **not** scanned
(no practical in-page method at that size). The [horizontal follow-up](#horizontal-instance-follow-up) scans those
instances outside the page.

The [building tops follow-up](#overlapping-building-tops-follow-up) traced the nested volumes and fixed the roof flicker.

## Horizontal instance follow-up

A scratch Chrome DevTools capture exported geometry and matrices from the live high-tier build before scene culling.
The offline scan transformed 5,726,188 triangles in 149,641 static `StreetDetails` instances and 3,143,182 in
238,315 `TramInfrastructure` instances. It checked the 1,253,278 upward-facing horizontal triangles against
one another and 343,954 horizontal triangles from the main `CityGrid` batches. An 8 m grid and 0.3 mm height tolerance
narrowed candidates before exact triangle intersection in plan. The scan required a height spread of at most 0.15 mm
across each triangle and an intersection of at least 1 mm². The areas below sum triangle pairs, so a region with three
or more surfaces can count more than once.

| Pair | Before | Browser findings |
|---|---:|---|
| Mainline ballast × ballast | 28,970 pairs, 4,961.27 m² | Near Łazarz at (−1686.76, 1339.69) and (−1774.06, 1648.67), different sleeper phases broke edges into thin changing stripes in the 5 m overhead WebGPU views. |
| Rail concrete abutment × steel girder | 9 pairs, 0.134 m² | At (−1555.19, 629.74), deck and ballast at 6.35 and 6.65 m cover the 6.00 m tie. No stripes showed in the eye-height or overhead views above the tracks. |
| Tree-pit grate × grate | 478 pairs, 5.76 m² | At (−4847.67, 1138.04), the soil and surround above the two grates cover the overlap. In the overhead view, moving leaves also obscure the pit. |
| Platform slabs and tactile strips | 5,714 and 5,725 pairs, 253.43 and 39.23 m² | The larger joint at (753.28, 2554.68) showed a stable curb and tactile strip from above and at pedestrian height. Both use a shared material within each layer. |

The other 12 groups include overlapping segments with shared materials, such as rail heads, grooves, wires, viaduct
decks and tree-pit soil. The 9 abutment/girder pairs were the only different-material candidates. The comparison sampled
the largest representative overlaps. It excludes shader-displaced geometry, transparent surfaces, smaller non-instanced
CityGrid batches and other scene roots.

Ballast now assigns neighbouring track footprints separate 4 mm height layers once at build time. A track keeps
one layer through its approach pieces and viaduct, and the rail heads preserve their previous elevations. The bed
tops move by −16 to +28 mm in the browser fixture. At the two Łazarz sites, the formerly tied beds now differ by
16 and 12 mm. The affected sleeper edges are stable in the sampled WebGPU high and WebGL2 low frames at 4 mm camera
steps. The rescan leaves 27,384 ballast pairs and 850.73 m², with no individual intersection larger than 0.52 m²
(15.01 m² before). The largest remaining pairs are joins between consecutive pieces. The regression in
`tests/tram-infra.test.cjs` uses emitted mesh matrices at the first Łazarz site and fails at the old 0.308 m tie.

The WebGL2 review and a fresh WebGPU boot had clean consoles. WebGPU reported a transient `reading 'center'` error
when the capture harness reused a tab, both before and after the ballast change.

## Party-wall gable follow-up

A live-scene export of `Roof-prism` and `Roof-gambrel` before culling supplied 88,606 vertical end triangles.
The offline scan indexed them in an 8 m grid and clipped their intersections in the wall plane to at least 1 mm².
For faces pointing the same way, it found 374 pairs within 0.3 mm (298.75 m²) and 55 more within 10 mm (2.73 m²).
The areas sum triangle pairs. The front-sided roof material culls one face from either side of an exact
opposite-facing pair.

Six sites were checked in Chrome 158 at 1280 × 720, WebGPU high and WebGL2 low, using the normal materials at golden
hour. Each site was viewed head-on, from 1.65 m above ground, and from above the roofline. Centre rays checked
occlusion by city blocks, landmarks and outskirts buildings. Each head-on view had three 4 mm sideways camera steps.

| Location (x, y, z) | Triangle overlap | What the camera saw |
|---|---:|---|
| NW halls (−5800.82, 11.95, −2714.99) | 34.36 m² | Both prism ends at the target in all three views. The central 80 × 40 pixels varied by at most 1 of 255 per colour channel. |
| NE halls (2474.55, 8.21, −2243.96) | 24.97 m² | The target lies on both prism ends. The head-on crop varied by at most 1 of 255 per channel. |
| Reverse side of the NE halls (2501.85, 8.21, −2384.34) | 24.97 m² | The two ends are exposed from above. A wall covers the ground-level view of the target. |
| Łazarz gambrel pair (−1742.82, 19.22, 1394.01) | 0.22 m² | A mansard slope or a wall covers the target in all three views. |
| Stary Rynek prism pair (48.65, 14.92, 3.17) | 0.12 m² | The thin vertical seam moves across the frame with the camera. Differences follow the two edges of the seam. |
| Mixed prism/gambrel pair (−2587.04, 14.70, 1052.01) | 0.12 m² | Roof slopes and walls cover the target in all three views. |

`createRoofMaterial` uses the same world-position render colour, roughness and normal response for vertical gables,
including on roofs with different coverings. The exposed samples showed no reproducible flicker. This review covers the
two roof-piece families and the sampled viewpoints at one time of day. Both browser consoles were clean, and the 14
roof and facade-tie tests passed. The review required no geometry or material change.

## Overlapping building tops follow-up

The two boxes in the original example, 20064 and 20078, come from separate industrial anchors in
Krzyżowniki-Smochowice (block 1443). Their source entries in `GEO.blockAnchors` are already overlapping world-axis
envelopes of two mapped halls. `populateAnchor` encloses each rotated envelope in the same frontage frame, then clips it
to the block's lot rectangles. In that frame the smaller emitted box lies inside the larger one for most of its
footprint. The horizontal tops share 1,061.71 m² at y = 11.4 m. Two pitched roofs cover the sampled overlap in the
overhead and oblique views. The large overlap in block 78 (Główna) is also covered by pitched roofs at the surveyed point.

A headless pass recorded the 51,619 facade boxes that reach `createFacadeBoxes`. It clipped the rotated plans in xz,
requiring at least 0.01 m² of intersection and a height gap of no more than 0.3 mm. It found 89 pairs with 18,232 m²
of pairwise overlap, including 30 pairs with no pitched roof assigned to either source part (3,580 m²). The 53
different-finish pairs include exposed flat roofs and box tops beneath pitches. The source overlaps include anchors,
mapped objects, fallback lots and ordinary lots. A flat pair of the same finish at (−4546.04, 1931.10) showed stable
colour in the browser.

Two exposed flat pairs of different finishes flickered in normal WebGPU high rendering. The camera looked down from
12 m above the affected top and moved sideways in three 4 mm increments. The table counts the largest number of
pixels outside the original 5 × 5 neighbourhood's colour range by more than 12 of 255 per channel, reducing the
effect of ordinary edge motion.

| Sample (x, z) | Coplanar overlap | Changing pixels before → after |
|---|---:|---:|
| Winogrady (−565.25, −2318.88) | 466.34 m² | 20,881 → 50 |
| Grunwald (−4547.58, 1900.92) | 343.53 m² | 47,544 → 1 |
| Fallback roof in Warszawskie-Pomet-Maltańskie (3779.75, −792.67) | 17.64 m² in the headless layout | 19,932 → 19 |

`separateCoplanarTops` gives the larger facade boxes precedence and lowers competing tops by 1 cm. The pass uses
the rotated plans and runs once, after the footprint, collider and roof-accessory records exist. In the headless
scene it adjusted 44 tops and left 35 same-finish pairs. The post-fix scan found no same-height different-finish
pairs over its area threshold. In WebGPU high and WebGL2 low the sampled different-finish roofs kept stable colour,
and both browser consoles were clean.
`tests/facade-ties.test.cjs` checks the emitted heights of both anchor examples and finds both at 7.6 m on the old code.
The source building envelopes still overlap in plan. Their layout and a possible survey-based remodelling are separate
from the rendered depth conflict.
