# Parapet members inside roadways and street-cut stubs (2026-11-30)

Follow-up to [stray-parapet-2026-11-30.md](stray-parapet-2026-11-30.md), which left 40 parapet members inside a
`LANE_GUIDE` roadway (`roadClearance` < 0) and six street-cut stubs on Most Dworcowy unexamined.

## The 40 in-roadway members

Classified from geometry (`roadClearance`, nearest graph links, bridge frame) and browser frames (WebGPU high, midday,
traffic and trams hidden, camera pinned by a patched `main.js` served from memory; harness in untracked `.agent-task/`).

| Site | Members | Verdict | Why |
|---|---|---|---|
| Św. Wincentego (1175–1199, −640…−652) | 32 parapet (2 lamps also within the guide) | **legit** | A 3 m OSM link over water (`Świętego Wincentego`, girder). `LANE_GUIDE` takes the street's nominal 7.5 m width (`widthOf`; the link's 3 m is below the `w > 3` threshold), half 3.75 m. The deck is 3 m + 2 × 1.9 m footways, so the railings stand at ±3.28 m, 0.47 m inside the guide's edge, and run only over the 28–47 m water stretch (+2 m). They are the real deck-edge railings; the browser frame shows a narrow railed deck between two wide paved approaches. |
| Wiadukt Dolna Wilda (−814.8, 2768.5), (−812.5, 2769.0) | 2 panels | **legit** | Overpass balustrade on the sidewalk edge beside a green strip, 15.4 m off the axis. The guide there is the Rondo Józefa Vogla link plus its one-sided tram strip (`flags` 4), which the parapet cut model (`streetSegments`, symmetric `TRAM_WIDTH / 2`) does not mirror: −3.0 and −1.4 m are the guide overhanging the pavement, not a lane. |
| Wiadukt Ryszarda Ganowicza (−2350.5, −2140.3), (−2352.8, −2141.0) | 2 panels | **legit** | Panels on a paved corner slab at the bridge's start, beside the Wojska Polskiego / Niestachowska junction; the guide's junction chords reach 2.8 m over the slab edge. Frame: a short balustrade on the pavement corner, no lane through it. |
| Dworcowa slip mouth (−1423…−1419, 123–126) | 3 panels + 1 parapet | **stray, fixed** | A 7.4 m piece between a street and a railway cut on the 17 m Dworcowa overpass; the 2026-11-15 lane-envelope residual. Dropped by the sliver rule below. |

## The Most Dworcowy street stubs and the rule

The previous record counted six stubs; at b50eec6 Most Dworcowy has only three pieces between 2 m and 12 m. Two are
interior and sit between two street cuts, not on a lane, and both are removed: a 2.5 m arched panel alone in the middle
of the asphalt apron at (−1488.7, 589.3) (frame `old-dworcowy-stub`) and a 6.8 m piece between two crossing streets at
(−1376.5, 611.8). They guard nothing: an overpass over land has no drop, only a street-level balustrade. The third is the
8.4 m structure-start piece ending at (−1363.1, 614.5), the one whose rail grazes the turning curve by 0.07 m. It is
kept: the rule exempts pieces at a structure end.

Rule (`parapetPieces`, `js/bridges.js`): `buildOverpass` passes `overpass: true`; an interior piece shorter than
`RAIL_STUB_MAX` = 12 m between **any** two cuts (street, tram or rail) is dropped. Other structures keep the old rule
(rail|rail only), so a bridge over water keeps short deck-edge pieces beside side streets. Pieces at a structure end and
pieces of 12 m or more are unchanged. No coordinates are special-cased.

City-wide (headless, `tests/helpers/bridge-parapets.cjs`):

| | before (b50eec6) | after |
|---|---|---|
| panels / parapet members / lamps | 928 / 517 / 108 | 882 / 501 / 108 |
| parapet colliders | 203 | 187 |
| members inside a `LANE_GUIDE` roadway | 40 | 36 (all justified above) |
| members on a 3.6 m lane envelope | 4 (Dworcowa 3 + Dworcowy rail 0.07 m) | 1 (the Dworcowy rail) |
| colliders on a lane | 2 | 1 |

Removed: 16 pieces (46 panels, 16 parapet members, 16 colliders, one collider per piece):
- Krzywoustego 8 (4.9–6.8 m, on the traffic islands between its carriageways, frame `old-kr1` / `new-kr1`).
- Most Dworcowy 2 (6.8 m and 2.5 m, above).
- Dworcowa 1: the 7.4 m slip-mouth piece at z ≈ 122–127, the source of the lane residual.
- Most Uniwersytecki 1: a 10.4 m sidewalk-edge piece at (−1422…−1411.5, 111.2) between the Dworcowa-mouth cut and a rail
  cut, land outside it (a different piece from the Dworcowa one).
- Unnamed western overpasses 4: 6.3 m and 6.5 m near (−3258, −2730), 11.3 m and 10.5 m near (−6070, −2420) (medians on a
  ~4 m strip between the overpass carriageway and Lutycka).

The rule goes beyond the Dworcowy stubs at Krzywoustego, Uniwersytecki and the western overpasses. The 10.4, 10.5 and
11.3 m removals were checked headless only (geometry: interior pieces between two cuts), not in the browser; the
Krzywoustego and Dworcowy frames show the empty island and apron.

The bridge colliders are oriented boxes (`addBridgeCollider` sets `obb`); `main.js` hands the traffic system
`allColliders.filter((c) => !c.obb …)`, so traffic never saw any of the 16. Routes and lanes are untouched, so
`tools/accept-traffic.mjs` was not run.

## Browser

Headless Chrome 158, 1280 × 720. Nine frames (not committed): WebGPU high before/after of Św. Wincentego (before only,
unchanged), Dworcowy stub 2.5 m, Krzywoustego island, Wilda and Ganowicza (before only, unchanged); WebGL2 low
before/after of the Dworcowy stub. The arched stub is gone on both backends; the other balustrade pieces, the viaduct and the
lane paint are unchanged. Console: 0 errors, 0 warnings in every run. A fifth view aimed at the slip mouth had its camera
inside a pier and showed nothing; the slip mouth is confirmed by the headless counts only. The 2 m–12 m pieces removed at Uniwersytecki and the western overpasses were not framed.

## Tests

`tests/bridge-parapets.test.cjs`: 882 panels, 517 → 501 parapet members, 187 colliders, one lane residual (the Dworcowy
rail), and exactly the justified in-roadway list (Wincentego 32, Wilda 2, Ganowicza 2). `tests/track-parapets-crossings.test.cjs`
adds a synthetic frame (rail|rail dropped everywhere, tram|tram dropped only with `overpass`, a 15.2 m piece kept). Four of
the new or changed tests fail on b50eec6's `bridges.js`; `node --test tests/` 759 / 759 pass.
