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
| Roof × roof (prism / gambrel gable ends on a party wall) | 0 | ~500 | small, same-colour most of the time | left (area 1,400 m² in total, mostly identical material) |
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
(no practical in-page method at that size); the round-1 census covers the non-instanced meshes only.

## Still open

- Horizontal ties of street furniture / tram instances (above).
- Roof × roof party-wall gable ends, round 1 finding 4 (west outskirts curb rim).
- Overlapping generic lots (one building inside another, e.g. box 20064 inside 20078, ~23 outskirts sites): `separateCoplanarWalls`
  hides their walls, but 67 same-height flat tops (16,426 m²) still tie, probably invisible (shared roof material with world-position
  noise). Root cause is in the lot generator.
