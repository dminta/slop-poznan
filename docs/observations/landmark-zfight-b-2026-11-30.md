# Landmark doubled-face check, batch B — 2026-11-30

Branch `cc-zfight-b` (based on `poznan` `157f28c`). The last five landmarks of the "doubled-face candidates" backlog
item: Alfa and Collegium Novum (`landmarks-towers.js`), Collegium Maius and Hotel Bazar (`landmarks-historic.js`) and
Enea Stadion (`landmarks-stadium.js`). Method and test pattern follow [batch A](landmark-zfight-a-2026-11-30.md).

## Shared check

`landmarkDoubledFaces` / `doubledPairs` (same-facing and back-to-back coplanar triangle pairs, 2 cm, > 1e-3 m²) list
every pair. One helper fix was needed first: the kit's `prism` bakes `rotateX(-90°)` into its geometry, and
`kitTriangles` read it like a `profileSlab` (extrusion along z), so the stadium's tiers and roofs were modelled lying on
their sides (y down to −85 m). `kitTriangles` now recognises a prism from its baked vertices and extracts it standing.
The batch A landmarks use no `prism`, and their pins are unchanged. The stadium's "before" figures below use the
corrected model.

Classification: for every same-facing pair a ray from 24 azimuths × 7 ring cameras (2–150 m high, 25–150 m outside the
footprint), plus a grid of ground, roof-level and 80 m overhead cameras across the footprint (courtyards, flight and
drone views), to the pair's overlap centroid; the pair is visible if the first front-face hit is the pair's own plane
(within 3 cm). Down-facing ground contacts are ignored. The script lived in the session scratchpad, not the repo.

## Findings (triangle pairs; before → after)

| Landmark | same-facing | of them visible | back-to-back | triangles | height / colliders |
|---|---|---|---|---|---|
| Alfa | 786 → 0 | 786 → 0 | 634 → 634 | 15246 → 15246 | 55.6 m / unchanged |
| Collegium Novum | 2380 → 0 | 2337 → 0 | 15 → 11 | 2984 → 2984 | 29.9 m / unchanged |
| Collegium Maius | 623 → 0 | 582 → 0 | 75 → 84 | 3976 → 3976 | 34.6 m / unchanged |
| Hotel Bazar | 597 → 0 | 581 → 0 | 121 → 122 | 3650 → 3656 (+0.2 %) | 24.0 m / unchanged |
| Enea Stadion | 1493 → 238 | 461 → 82 | 1210 → 1016 | 5908 → 5812 (−1.6 %) | 56.0 m / unchanged |

World bounding boxes of all five are identical before and after (to the centimetre) except Collegium Novum's local box,
which grows 3 cm at the gable ends (z −55.22 → −55.25) because the stair glazing now stands 5 cm out of the gable
wall; colliders untouched.

## Causes and fixes (geometry only, 5 cm offsets or removed faces)

- **Alfa:** nearly every pair was a pane or a bar 1–2 cm off a wall. North podium ribbon glazing 5 cm out (was 2);
  lobby glazing 5 cm out of the plinth face (2–4 cm before, and starting inside the granite); the Altus canopy's warm
  light strip 3 cm further out and the screen's panel joints 5 cm proud; the first spandrel of every tower ends where
  the first window starts (they overlapped 15 cm); parapets and penthouse parapets start at the wall tops
  (`addFlatRoof(…, yBase)`) instead of 2 cm below them.
- **Collegium Novum:** the dark transom bars were 1 cm in front of the glass: now 3 cm out of the wall plane (5 cm
  before the panes, behind the mullions); gable stair glazing 5 cm out; the attic fascia starts where the top
  spandrel ends; the parapets start at the wall tops (`addFlatRoof`'s `yBase`); the link's plinth butts the two slab
  plinths (x ±12.0); the bridge's core stops under its fascia box (y 3.65); the entrance door transom 5 cm in front of
  the door mullions; Blok C's pilaster strips run 5 cm further along z so none ends on the bridge parapet's plane.
- **Collegium Maius:** the side wings' boxes stop at z −3 where the south wing's outer faces begin (they overlapped by
  12 m on x = ±44.9) and the avant-corps box starts at z −3 (it overlapped the hall's side walls); the hall's glazed
  roof deck is 5 cm inside the wall faces; ground-floor windows 8 cm (risalit 12 cm) out of the wall so the 3 cm
  rustication joints stay behind the glass; dormer and gable-oculus glass 5 cm out (`dormer` takes `glassOff`);
  pilasters 5 cm deeper than the window hoods they stand beside; the avant-corps cornice 5 cm lower than the risalit
  cap it meets (also removes 32 hidden pairs under the roofs).
- **Hotel Bazar:** ground-floor window glass 8 cm (rotunda 12 cm) out of the rustication, tympanum panel and gable
  oculus 5 cm out, dormer glass 5 cm out; the portico pilasters end under their capital blocks; the west wing cornice
  stops either side of the risalit, whose own band fills the span; the mansard frusta lose their top faces (the
  pitched roof over each has the same outline and covers them).
- **Enea Stadion:** the white nosings stand 5 cm in front of the risers, tier ends and terraces (flush before, which
  put all 40 tiers' strips in the riser/side/top planes); the side stands' nosings stop 5 cm short of the first
  north/south tier's; edge beams: the 45° runs and the pitch-side E/W fascia are 5 cm shallower top and bottom than the
  straight ones, all beams run 5 cm past the glazing ends; louvres are 5 cm under the glazing top and each run stops one
  louvre short (the corner louvre was built twice); the chamfer promenade slabs are 5 cm slimmer; the goal net's back
  panel and top bar overshoot the side panels, the side panels the back panel, and the net's top bars sit 4 cm inside
  the crossbar's height.

## Tests

One test per landmark (end of `tests/landmark-heights.test.cjs`, with `buildBatchBLandmarks`): same-facing 0 and exact
back-to-back and triangle counts for Alfa (634, 15246), Collegium Novum (11, 2984), Collegium Maius (84, 3976) and
Hotel Bazar (122, 3656). Enea Stadion pins 238 same-facing pairs and 1016 back-to-back with 5812 triangles:

- 82 visible from the air (flight, drones): the white pitch lines overlap where they cross and at the strip joints of
  the centre circle and arcs, all on the 0.305 m plane. Both faces are plasterWhite with the same normal and height, so
  the shaded pixel is identical whichever wins the depth test; splitting every line at every crossing was not worth it.
  The test counts these 82 separately so a new visible pair shows up.
- 156 hidden: the line boxes' bottoms on the turf (82), the top tier's tops under the upper glazing band (22), the glazing boxes meeting at the octagon corners (32), the roof prisms' ends against the
  pitch-side fascia (8), the dugout walls' bottoms and tops under the glass roof (8) and the goal net's corner
  pieces (4).

`node --test tests/`: 747 tests, 747 pass, 0 fail (batch A's 742 plus five).

## Browser views (not committed; `.agent-task/shots/`)

Served this worktree with headless Chrome 158 (1280×720; `--use-angle=metal`), camera pinned by serving a patched
`cameras.js`; the "before" frames fetch `landmarks-towers.js`, `landmarks-historic.js` and `landmarks-stadium.js` from
`HEAD` through the DevTools Fetch domain. Console clean on all twelve frames (no warnings or errors).

- WebGPU high: Alfa tower 2 and its podium from Św. Marcin (26 m out, 7 m up); Collegium Maius' Fredry front with
  its dormers and ground windows; Enea Stadion's south bowl from 70 m up.
- WebGL2 low: Collegium Novum's Blok B east face from the courtyard (the transom bars read as clean thin lines on the
  glazing in the after frame, and broken/dashed in the before frame); Hotel Bazar's Paderewskiego front seen across the
  ul. Św. Marcin canopy girders; the stadium bowl again.
- The stadium after frames show the intended change: each nosing now has a thin pale lip 5 cm above the terrace, where
  before it ended flush. Everything else is indistinguishable: silhouettes, colours and lighting match on both backends.
  Flicker was not reproduced in still frames on WebGPU's reversed depth buffer, so the fixes are depth-precision
  hardening verified by geometry (WebGL2 shows the Novum transom bars as the visible difference).
