# Stray arched balustrade stub under the Most Dworcowy viaduct (2026-11-30)

Found in `webgpu-clear-lead-10` of the [overhead-head check](browser-checks-overhead-heads-2026-11-30.md): about 6 m
ahead of head 10's lead eye a white ~1 m wall with three round arches stood on the street under the railway viaduct.

## What it was

- Three `createBalustradePanel` panels (2.4 m, one round-arched opening each) of the **Most Dworcowy overpass**
  balustrade (`buildOverpass`, `js/bridges.js`; OSM bridge way merged from four links, 204 m chord, 27.83 m deck, lines
  16.06 m either side of the chord), at (−1526.3, 548.9), (−1528.5, 548.5), (−1530.8, 548.0), plus one parapet collider
  (3.4 m half length) at (−1528.5, 548.5).
- Not a misplaced prop and not outside its line: it is a 6.8 m *remnant* of the south balustrade line. `parapetPieces`
  cuts a line round every street and track that crosses it; a railway track gets a 2.4 m margin about its centre line.
  The railway crosses this bridge on viaducts (`rail.viaducts`, deck 6 m up), so the cuts leave short stubs of ground-level
  wall between two adjacent beds, standing on the street under the deck and guarding nothing.
- Geometry: 1.35 m beyond the outer lane's 3.6 m envelope (`roadClearance` +1.35), 3.5–5.8 m from the nearest bed's centre
  line. The audit of lane envelopes (`tools/audit-bridge-parapets.mjs`) therefore never counted it, and the collider did
  not touch a lane. It sat on the drawn street surface because an overpass over land has no kerb or footway.

## Fix

`parapetPieces` tags each cut as railway or other and drops a piece shorter than `RAIL_STUB_MAX` = 12 m whose two
neighbouring cuts are both railway cuts. A longer piece between two beds, a piece next to a street or tram cut, and a
piece at a structure end are unchanged.

City-wide scan (headless, every bridge structure, `tests/helpers/bridge-parapets.cjs`):

| | before (b2e49ea) | after |
|---|---|---|
| pieces between two railway cuts shorter than 12 m | 9 (4.0, 6.8, 7.0, 7.0, 7.2, 7.3, 7.7, 9.3, 9.3 m) | 0 |
| panels / parapet members / lamps | 956 / 526 / 108 | 928 / 517 / 108 |
| parapet colliders | 212 | 203 |
| members within 8 m of (−1528.5, 548.5) | 4 | 0 |
| members on a 3.6 m lane envelope | 4 | 4 (the Dworcowa slip road mouth, unchanged) |

All nine stubs are on Most Dworcowy. The 9 removed colliders belonged to the removed members; the colliders are oriented
boxes, so the traffic system (`allColliders.filter((c) => !c.obb …)`) never saw them.

Members that still stand inside a `LANE_GUIDE` roadway (40 before and after; centre point, `roadClearance` < 0), not
touched and not examined in the browser: Św. Wincentego 32 parapet members (1175–1199, −640…−652), Dworcowa 4 (the slip
road mouth above), Wiadukt Dolna Wilda 2 panels (−814, 2768) and Wiadukt Ryszarda Ganowicza 2 panels (−2351, −2140).
Of these only the Dworcowa members (and one Most Dworcowy rail at (−1363.1, 614.5), 0.07 m) touch a lane envelope. Whether they are real railings beside a road or strays is open.

## Browser check

Headless Chrome, 1280 × 720, midday, traffic and trams hidden, camera pinned by a patched `main.js` served from memory
(harness in untracked `.agent-task/`, not committed). Before: the stub 6 m ahead of the lead eye at (−1515.5, 555.5).
After, WebGPU high and WebGL2 low: the street ahead is clear, the viaduct, head 10's housing and the pylon unchanged.
Two more views of Most Dworcowy (under the viaduct beds from (−1400, 572), and the north line from (−1535, 577)) show
the remaining balustrade panels along the outer edges and nothing in the lanes; the second still shows short wall and
railing pieces beside the road edge that are cut by streets rather than railway beds (street|street pieces of 2.5–8 m:
6 before and after), which this rule leaves alone. Console: 0 errors, 0 warnings.

## Test

`tests/bridge-parapets.test.cjs` pins 928 panels, 517 parapet members and 203 colliders, 0 members within 8 m of the
stub site, and none of Most Dworcowy's members on a railway bed.

## Traffic

`node tools/accept-traffic.mjs --base b2e49ea` (20 fresh seeds): every paired difference 0 (car–tram pairs, 5 cm
tolerant pairs, holds > 120 s), no new deadlock pattern, "No statistically clear regression".
