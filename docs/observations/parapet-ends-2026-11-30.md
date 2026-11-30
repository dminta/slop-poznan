# Short balustrade pieces at overpass ends (2026-11-30)

Follow-up to [parapet-roads-2026-11-30.md](parapet-roads-2026-11-30.md), which exempted pieces at a structure end from its
12 m sliver rule.

## Inventory

Structure names are the nearest structure centre, so approximate. Headless (a recording copy of `parapetPieces`, every bridge structure, pieces under 12.5 m): 17 pieces, **all** at the end
of an overpass over land (none on a bridge over water), each running from the structure's 2 m end inset to the first or
last street, tram or rail cut. Length, structure, end:

| Length (m) | Structure | End | Next to |
|---|---|---|---|
| 3.7, 2.8, 3.1 | Most Uniwersytecki (three corridors) | end, end, start | 3.7 m: tram cut at the Dworcowa mouth; 2.8 and 3.1 m: railway cuts |
| 8.4 | Most Dworcowy | start, ends at (−1363.1, 614.5) | pavement beside a crosswalk; the 0.07 m rail graze |
| 9.8 | Ganowicza (Wojska Polskiego corner) | start, (−2349…−2359, −2140…−2143) | the paved corner slab |
| 3.3 | Bolesława Krzywoustego | start | island between carriageways |
| 3.3 | unnamed western overpass | start | median |
| 2.3, 4.8, 10.4, 8.0 | Most Teatralny | 2 starts, 2 ends | railway cuts; sidewalk edge in front of the embankment walls |
| 3.8 | Wiadukt Hetmański | start | street cut (Droga Dębińska) |
| 12.0 (11.99) | Słowiańska | start | tram cut (2.0 m clearance) |
| 2.7, 3.0 | Santocka | ends | street cut (Dąbrowskiego) |
| 6.3, 6.4 | Słupska | starts | median |

None is a joint of a curved structure. The deck of an overpass over land lies at street level (`buildOverpass`), so there is
no drop for any of them to guard.

## Classification

All 17 are **stray**: wall stubs on the street-level approach. Browser (WebGPU high, golden hour, camera pinned by a
patched `main.js` served from memory; harness in untracked `.agent-task/`): Ganowicza's 9.8 m piece is an arched wall alone
on a paved corner slab; Most Dworcowy's 8.4 m piece is a wall on the sidewalk beside a crosswalk, the one the rail graze
came from. The review checked Most Teatralny before and after in the browser (WebGPU high, golden hour, looking along the
street axis from both ends): the 10.4 m and 8 m pieces were low arched walls on the sidewalk in front of the beige
railway-embankment walls, guarding nothing; after, the street runs clean under the viaduct. The other pieces were judged
headless only. Most Teatralny, Santocka and Słupska now have no balustrade at all, since every piece they had was an end
piece. For Teatralny that is right: in the sim it is a street at ground level under the railway viaduct. Uniwersytecki's
pieces are 2.8 and 3.1 m at railway cuts and only 3.7 m at the Dworcowa mouth. Słowiańska's 12.0 m piece (11.99 m) is
dropped by a hair under `RAIL_STUB_MAX` while the other side keeps its 14 m start piece, so the two balustrade lines start
21 m apart; accepted as consistent with the 12 m rule. No legit end return was found, so the
rule has no exception list.

## Rule

`parapetPieces` (`js/bridges.js`), overpass only: a piece shorter than `RAIL_STUB_MAX` = 12 m from the structure start to
its first cut, or from its last cut to the structure end, is dropped unless that end is a joint of a curved structure
(`jointStart` / `jointEnd`, passed by `buildOverpass`). A line with no cut at all is kept whole, bridges over water are
unchanged. No coordinates are special-cased.

| | before (05f7e08) | after |
|---|---|---|
| panels / parapet members / lamps | 882 / 501 / 108 | 843 / 484 / 108 |
| parapet colliders | 187 | 170 |
| members on a 3.6 m lane envelope | 1 (Dworcowy rail, 0.07 m) | 0 |
| colliders on a lane | 1 | 0 |
| members inside a `LANE_GUIDE` roadway | 36 | 34 (Wincentego 32, Wilda 2) |

Colliders are oriented boxes (`addBridgeCollider` sets `obb`) and `main.js` hands the traffic system
`allColliders.filter((c) => !c.obb …)`, so traffic never saw them; routes and lanes are untouched and
`tools/accept-traffic.mjs` was not run.

## Browser

Headless Chrome 158, 1280 × 720. Frames (not committed): WebGPU high before/after of Ganowicza and Most Dworcowy,
WebGL2 low before/after of Ganowicza (the corner slab is empty after, on both backends). Console: 0 errors, 0 warnings in
every run.

## Tests

`tests/bridge-parapets.test.cjs`: 843 panels, 484 members, 170 colliders, no lane residual, in-roadway list Wincentego 32 +
Wilda 2. `tests/track-parapets-crossings.test.cjs`: a synthetic frame (end pieces dropped on an overpass, kept on a deck
bridge, kept at a joint, 16 m end pieces and a cut-free line kept). Four tests fail on 05f7e08's `bridges.js`.
