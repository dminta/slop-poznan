# Landmark doubled-face check, batch A — 2026-11-30

Branch `cc-zfight-a` (based on `poznan` `fea7348`). Six landmarks from the "doubled-face candidates" backlog item: Ratusz
(`landmarks-rynek.js`), Kościół Bernardynów, Zbawiciel, Nowa Synagoga, Biblioteka Raczyńskich and Kościół Najświętszej
Marii Panny (the screen's "NMP"; Fara is a different landmark and was fixed on 2026-11-28), all in `landmarks-historic.js`.

## Shared check

`doubledPairs` in `tests/landmark-heights.test.cjs` now also serves the three older church tests (Wszystkich Świętych,
MB Bolesna, Termy; `minDot: 0.999`, 1 cm, same-facing and back-to-back, results unchanged). `landmarkTriangles` extracts
every rasterised triangle: kit boxes and `profileSlab` extrusions from their parameters (the vm stub has no vertex data
for them; outlines are ear-clipped so non-convex ones are exact), partsGeometry and pitched roofs from vertex data.
`landmarkDoubledFaces` splits the pairs into same-facing (z-fight if both are drawn) and back-to-back (FrontSide
materials, never drawn together). Down-facing faces on y = 0 are ignored (underground).

## Findings (triangle pairs, 2 cm, > 1e-3 m²; before → after)

| Landmark | same-facing | back-to-back | triangles | height / colliders |
|---|---|---|---|---|
| Ratusz | 472 → 26 | 546 → 534 | 2874 → 2874 | 61.0 m / unchanged |
| Kościół Bernardynów | 361 → 0 | 292 → 336 | 3238 → 3286 (+1.5 %) | 44.7 m / unchanged |
| Zbawiciel | 662 → 10 | 242 → 121 | 2605 → 2581 (−0.9 %) | 62.6 m / unchanged |
| Nowa Synagoga | 84 → 24 | 66 → 83 | 1390 → 1390 | 32.7 m / unchanged |
| Biblioteka Raczyńskich | 744 → 0 | 239 → 215 | 2812 → 2788 (−0.9 %) | 18.6 m / unchanged |
| Kościół NMP | 598 → 0 | 58 → 14 | 885 → 859 (−2.9 %) | 28.8 m / unchanged |

A pair counts as visible when one of 48 exterior cameras (16 azimuths at 2, 12 and 40 m, 25 m outside the footprint)
sees the pair's plane within 2 cm. Every visible same-facing pair is fixed; the remaining same-facing pairs are hidden
(listed in the test comments). Back-to-back counts rose on three landmarks because abutting boxes now share a plane
instead of overlapping; none is drawn.

## Fixes (geometry only; inset or outset 3–6 cm, or a face removed)

- **NMP:** west-gable, long-wall niche and portal panels pulled 5–6 cm off their backing; pinnacle boxes drop their
  bottom face (they stand on the gable steps).
- **Raczyńskich:** plinth window panes and the door 9 cm off the wall (joints stand 3 cm, window option `glassOff`);
  balustrade top rail 6 cm under the pedestal tops; back parapet butts the flank parapets; pedestal and rail bottoms
  dropped.
- **Bernardynów:** the west front keeps its plane at x -37.6 (flush with the towers, so the ornaments anchored there
  stay on the wall); its lower box is split into the centre between the towers and the two outer strips so no wall
  face is coplanar with a tower front, the upper tier is 10.2 m wide so the towers' string-course ends stop at its
  edge, and the nave box starts at the front's back face;
  tower flank courses stop at the front plane, corner pilasters sit 5 cm inside the band ends and on the lower band;
  the pediment panels, oculus glass and upper box were offset; the helm cross bars are thicker than the shaft.
- **Zbawiciel:** clinker backings 4 cm and lancet panes 9 cm off the brick (flank, front, gables, oculi); tower bands
  no longer overlap at the corners; sacristy plinth and sills clear of the buttress; crosses, portal bars and clock
  hands offset; `ringPanes` default offset 5 cm.
- **Synagoga:** wall boxes stop 5 cm inside the gable triangles' planes (or the triangles start at the box top);
  pavilion and vestibule boxes end on the hall wall; corner projections butt the east wall; door leaves 7 cm proud.
- **Ratusz:** loggia back/side walls and floor stand 5 cm in from the pier slabs' end/front planes, the attic screen
  and its returns, the coping (5 cm higher), the turret tops, pilasters, clock hands and the eagle's wings are
  offset by 5 cm. The ochre friezes end 5 cm under the pier-slab joints, so the open loggia sills have no coplanar
  strip.

## Tests

One test per landmark (end of `tests/landmark-heights.test.cjs`): same-facing budget 0 for Bernardynów, Raczyńskich
and NMP; Ratusz 26, Zbawiciel 10 and Synagoga 24 hidden pairs pinned with their causes; back-to-back counts pinned
(Ratusz 534, Bernardynów 336, Zbawiciel 121, Synagoga 83, Raczyńskich 215, NMP 14). No existing budget changed.
`node --test tests/`: 742 tests, 742 pass, 0 fail.

## Browser views (not committed; `.agent-task/shots/`)

Served this worktree and a `git archive` of `fea7348` side by side, headless Chrome 158, 1280×720, camera pinned by
patching `CameraSystem.update`; one 2×2 montage per landmark (WebGPU high and WebGL2 low, before | after):
NMP west gable from 35 m (white ogival blendes on a red gable); Raczyńskich plinth windows and colonnade from 24 m;
Bernardynów west front with the twin towers from 35 m; Zbawiciel's lancet-windowed flank in a narrow street; Synagoga
east gable (camera ended up close to a brick wall, so it shows the gable only partly); Ratusz loggia from 25 m. In
still frames the before shots show no visible flicker (most pairs are same-material, same-colour planes or 1–2 cm
apart), and the after shots are indistinguishable apart from the intended offsets: silhouettes, colours and
lighting match on both backends, and no console warnings or errors appeared (one transient `ERR_CONNECTION_RESET` on a
resource load was gone on retry). Flicker was not reproduced on a moving camera, so the fixes are depth-precision
hardening verified by geometry, not by a seen defect.

## FIX-1 (review round 1)

The review found that two pairs pinned as hidden were visible and that the Bernardynów recess detached the front's
ornaments (all anchored at x -37.6).

- **Ratusz:** the frieze boxes shared their top plane with the lower pier slabs' tops, leaving a 4 cm strip in each
  open sill (y = 5.6 and 11). Friezes now end 5 cm under the joint: same-facing 66 → 27, all hidden (main block top,
  tower top, y = 16 tops under the cornice, screen against turrets, x = 13.3 floor edge); back-to-back 561 → 534;
  2874 triangles unchanged.
- **Zbawiciel:** the central east gable slab sits 5 cm lower (apex still 31.5 m), so the side slabs' overhanging
  bottoms no longer share a plane: 14 → 10 hidden (tower/buttress tops at y = 34, buttress caps at y = 16.45);
  back-to-back 123 → 121; 2581 triangles unchanged.
- **Bernardynów:** both front boxes are back at x -37.6. The lower one is three boxes (centre z ±5.4, outer strips
  z ±11.6..13) so nothing is coplanar with the tower fronts; the upper tier is 10.2 wide because the tower string
  courses' ends (z ±5.1..5.4) otherwise overlapped its front (9 pairs of 0.004–0.04 m²). Same-facing stays 0;
  back-to-back 318 → 330; triangles 3238 → 3262 (+0.7 %). Collider untouched.
- Nits: stale Bernardynów comments and the `kitTriangles` header corrected; `doubledPairs` keeps only the fields
  the tests read (`area`, `n`, `c`, `dot`).
- The Synagoga WebGL2-low "before" frame showing plain walls where the east-gable windows are lit later is the
  lit-pane state at shot time, not a fix.
- Browser (WebGPU high, headless Chrome, no console messages): the Ratusz loggia from 15.5 m above the sills in
  the east, steady white sills and ochre friezes without strips; the Bernardynów west front from its usual view, flush
  pilasters, bands and niches on the wall, no slots at the tower flanks. Shots in `.agent-task/shots/fix1-*`.
- `node --test tests/`: tests 742, pass 742, fail 0.

## FIX-2

- **Ratusz:** the crowning cornice's east end stood on the loggia back wall's top (x 12.95..13.0 strip, `plasterWhite`
  against `plasterCream`, open to the sky in the attic pit). It is now 30.25 wide, centre -2.375, so it ends 5 cm
  inside the wall; same-facing 27 → 26 (all hidden), back-to-back 534, 2874 triangles unchanged.
- **Bernardynów:** a 5 cm slit (z ZC ±5.1..5.2, y 19.45..26) between the upper tier and the towers' corner pilasters is
  closed by two filler boxes (1.42 × 6.6 × 0.2 m at z ZC ±5.15, x -37.52..-36.1, y 19.4..26) that overlap the box and the
  pilasters, stand 3 cm behind the pilaster fronts and start 5 cm below their feet. Same-facing stays 0;
  back-to-back 330 → 336; triangles 3262 → 3286 (+24, +0.7 %).
- Test pins: Ratusz 26 same-facing (comment now names the cornice's east end under the roof eave), Bernardynów 336
  back-to-back and exactly 3286 triangles.
