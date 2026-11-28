# Landmark light leak and z-fighting review — 2026-11-28

Branch `oc-landmark-zfight` (worktree `slop-poznan/oc-landmark-zfight`, based on `poznan` `01fe840`). Three defects
seen in the browser, fixed without changing any height, collider or drawable count; mesh/triangle deltas are listed at
the end.

## 1. Kościół św. Jana Jerozolimskiego (Komandoria) — sunlight through the shell

**Symptom.** With the low sun on the ul. Warszawska side (world azimuth ≈ 100–160°, i.e. the east/south-east
side where the chancel faces the street) light patches appeared inside the nave and on the ground behind the south
wall.

**Causes found by ray-casting the built `partsGeometry` from a grid of interior points toward the sun (533 interior
samples × 72 directions, two-sided ray/triangle tests):**

1. **South-east notch.** The plan steps back twice on the chancel/chapel side: the nave is `u = −10.15..4.55`,
   `w = −4.50..4.65`, the chancel `u = 4.55..12.40`, `w = −4.50..2.45`, and the Baroque chapel `u = −2.75..5.35`,
   `w = 4.65..12.40`. Neither the nave's east flank (`u = 4.55`, `w = 2.45..4.65`) nor the chapel's north return
   (`w = 4.65`, `u = 4.55..5.35`) was drawn, so the two open rectangles between the masses let the sun straight into
   the nave. Closed with a brick face at `u = 4.55` and a cream-plaster return at `w = 4.65`.
2. **West gable.** The west gable triangle used the 9.50 m south eave height on its **north** base as well
   (`w = −4.50`), but the north roof slope reaches `yAtTower = 12.51 m` there. A triangular hole between the gable
   rake and the north roof slope let the high north-west sun into the nave. The gable is now a quad from
   `(−4.50, 9.50)` to `(−4.50, 12.51)` and up to the 16.90 m apex (inner face and raking verges follow it).
3. **North aisle east end.** Above the 4.50 m sacristy wall and below the dividing gable's bottom edge
   (`6.00 m` at `w = −10.85`, `7.43 m` at `w = −4.50`) the aisle east plane was open; the 5 cm step from the aisle's
   north wall (`−10.85`) to the sacristy's (`−10.80`) added a second slot. Closed with a trapezoid between
   `y = 4.50` and the gable's bottom line, plus the 5 cm north-return strip.
4. **Eave overhang slots.** Every roof slope started 0.12 m outside its wall plane at the wall-top height, leaving a
   horizontal/vertical slot above the wall that a grazing sun could pass through. The four eaves (nave south, north
   aisle, chancel south, sacristy north) now start flush with the wall planes at the wall tops, and the NW tower shaft
   is capped at 9.80 m. No silhouette change beyond the 0.12 m eave overhang, which disappeared.

**Verification.** A new `test(...)` block (`watertight to sunlight from every azimuth and the Warszawska side`) casts
rays from eight compass azimuths plus the low Warszawska azimuths 75/90/105° at 8/15/20/40° elevation through 18
interior points of the nave, chancel, aisle and chapel and asserts the outer shell is hit before the interior point.
It also probes the two new return faces directly. Before the fix the same test fails on the nave/chapel notch and the
aisle step; after it passes all 720 rays.

## 2. Fara — upper facade flicker

**Cause.** Two front faces of the north facade were exactly coplanar and same-facing: the filled pediment slab
(`profileSlab` at `z = fz − 0.2`, front `z = −28.40`) and the pink tympanum triangle (`profileSlab` at
`z = fz − 0.6`, front `z = −28.40`), a 31.5 m² overlap at `y ≈ 33.5..37.0`. The tympanum now sits 5 cm in front
(`z = fz − 0.65`), so the white pediment reads as the border behind it. The four lower-tier niches had the white
aedicule arch 5 mm proud of the wall and the dark glass arch only 10 mm behind the white (both inside depth precision
at street distance); the white aedicule is now 8 cm proud of the wall and the dark arch 15 cm proud (7 cm in front
of the white), with 3–7 cm between all front planes. The front-gable cross had 1–2 cm coplanar gold/dark-metal faces
at the bar/shaft/knob crossings; the bar is 3 cm deeper and the gold boss/knobs 5–8 cm deeper than the shaft.

**Verification.** A new `test(...)` block scans every **box** triangle in Fara for same-facing faces within 2 cm whose
plane is reachable from one of eight street-level cameras (visibility uses the first front-face hit within 2 cm of the
pair centroid). It also casts north-to-south rays at the tympanum and the four niches and asserts the first two front
planes are at least 3 cm apart. The box scan reports 0 visible pairs after the fix (hidden box contacts and the
back-to-back wall strips are culled by `FrontSide` and are not rasterised together).

## 3. Wielkopolskie Muzeum Wojskowe — window flicker

**Causes.**

1. The south ground-floor glass pane was placed with `off = −0.30` from the main south wall (`z = 29.45`), i.e. at
   `z = 29.15` — exactly the plane of the recessed ground-floor `stoneGrey` core. A same-facing `stoneGrey`/`glassLit`
   pair 10.7 m² in area. The pane is now at `z = 29.185`, 3.5 cm proud of the core.
2. The north notch's concrete floor/top bands overlapped the main body's bands by 1–2 cm, doubling their coplanar top
   faces (0.168 m² each) and the wing bands by 13 cm (0.97/1.16 m²). The north bands now butt the main band faces at
   `z = −26.27`/`−26.29`, and the south-west wing bands stop 1 cm short of the main band at `u = −3.42`.
3. The window transoms/sills/heads and mullions shared front planes on the west elevation (0–15 mm), including the
   door-transom ends against the jamb sides. The horizontal bars now project 5.5 cm and the ground-floor bars 5 cm
   proud of the mullions; the door transom ends 4.5 cm inside the jamb side.

**Verification.** A new `test(...)` block runs the same-facing check over all `partsGeometry` triangles with a 2 cm
gap and a **0 pair budget** (0 after the fix; 11 before, of which the largest was the 10.7 m² pane/core pair). It also
probes the south pane and a west window crossing, asserting the first two surfaces are at least 3 cm apart.

## 4. Screen of all other landmarks (report only, not fixed)

The same extractor + camera-visibility screen was run over every root emitted by `landmarks-historic.js`,
`landmarks-heritage.js`, `landmarks-rynek.js`, `landmarks-towers.js` and `landmarks-stadium.js` (boxes, `partsGeometry`
meshes and the convex `profileSlab` extrusions; non-convex volute caps are excluded because the offline fan
triangulation is not reliable there). The results, with landmark, material and world coordinates, are listed in
`.agent-task/REPORT.md`. They are a screening list: exact same-facing pair overlaps above 1e-3 m² within 2 cm that at
least one of 16 exterior cameras can reach; not every line was confirmed as a visible flicker in the browser.

## 5. Deltas and cost

| Landmark | Meshes | Triangles (before → after) | Height | Colliders |
|---|---:|---|---|---|
| Komandoria | 11 → 11 | 841 → 853 (+12, +1.4 %) | 18.2 m unchanged | unchanged |
| Fara | 211 → 211 | 3834 → 3834 | 40.0 m unchanged | unchanged |
| Muzeum Wojskowe | 7 → 7 | 762 → 762 | 8.9 m unchanged | unchanged |

`node --test tests/` passes (725 tests, 0 failed). The new tests add about 12 s; the landmark-heights file runs in
about 21 s (was 8.7 s).

## 6. Browser checks

Served the worktree at `http://127.0.0.1:8701/` and the pristine `HEAD` (`git archive`) at
`http://127.0.0.1:8700/`, headless Chrome 158 (`--headless=new --enable-unsafe-webgpu --use-angle=metal`,
`1280×720`, own `--user-data-dir` under `.agent-task/`). The camera was pinned by importing `/js/cameras.js` in the
page and overriding `CameraSystem.update`; the sun was moved to world azimuth 126°, elevation 8° (the Warszawska side)
by setting `LightingSystem.sunLight.position` and intensity. Twelve screenshots are in `.agent-task/shots/` (not
committed): WebGPU before/after `01`/`05`, `02`/`06`, `03`/`07`; WebGL2 before/after `04`/`09`, `08`/`10`, `12`/`11`.

Views in words:

- **Komandoria, low Warszawska-side sun, from the east-south-east street level** (`01` before / `05` after on WebGPU,
  `04`/`09` on WebGL2): the chancel's tall east gable fills the right half, the Baroque chapel with its slate dome and
  the cream sacristy wall stand left of it. Before the fix a hard-edged bright patch lies on the grass at the foot of
  the white south wall and the dark window in the chancel gable is partly washed out; after the fix the same grass area
  is in the chancel's shadow and the window stays uniformly dark.
- **Fara, north front from 55 m at 35 m height** (`02`/`06`, `08`/`10`): the triangular pediment above the six columns
  is the largest shape in frame, with the thin dark cross on top. Before the fix the pink tympanum shows a fine
  combed/moiré pattern from the coplanar white pediment behind it; after the fix it is a clean flat pink triangle with
  a white rake border and the cross casts a single crisp shadow.
- **Muzeum Wojskowe, west (Pasaż Quadro) elevation from 38 m** (`03`/`07`, `12`/`11`): three black upper window groups
  with warm reflections and the long cream blank bays between them. Before the fix the mullion/transom crossings show
  ragged dark edges where the coplanar bars fight; after the fix each bar is a clean, separately lit strip. The south
  ground-floor pane (3.5 cm proud of the recessed core) was verified with the targeted ray probes rather than kept as
  a screenshot, because the still at that angle did not show the depth fight clearly.

WebGL2 (`?backend=webgl&quality=low`) reproduces the same before/after differences; no console errors, warnings or
WebGPU validation messages were printed in either backend.
