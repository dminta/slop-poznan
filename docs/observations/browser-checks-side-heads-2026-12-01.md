# L17.5 Side-Head and Overhead-Head Browser Check (2026-12-01)

Target: commit `c4c6db8` (branch `vis-signal-heads`), fixing open item 4 under Table 7.2 / variant **L17.5** in `docs/backlog.md` plus the overhead-head foliage and close-span notes from [browser-checks-overhead-heads-2026-11-30.md](browser-checks-overhead-heads-2026-11-30.md).

## Method
- Static geometry triage across all **216** shifted L17.5 side-head approaches and all runtime overhead signal heads (`lead` 1 m and `queue` 20 m eye points per lane at `y = 1.2 m` looking at head centres, plus elevated `support` views for overhead spans).
- Browser verification in headless Chrome on two backends with fixed PRNG seed (`4242`):
  - **WebGPU high** (`?quality=high`, Apple M5 Pro ANGLE Metal)
  - **WebGL2 low** (`?quality=low&backend=webgl`)
- Baseline captured **107** frames per backend (L17.5 rear-queue/lead issues + overhead foliage/span targets); post-fix captured **53** verification frames per backend.

## Baseline Findings (Pre-Fix `c4c6db8`)
- **Geometry sanity across 216 shifted L17.5 approaches:** **0** floating heads, **0** building occlusions, minimum face alignment dot **0.9847**.
- **Tram pole / rail mast occlusions (fixed):** **6** shifted L17.5 approaches (**30** ground-head approaches city-wide) had their sole S-1 head directly behind a 7.6 m tram catenary pole or rail mast (`< 0.35 m` ray clearance): **2** at the 1 m lead-car view (edges `2648`, `6341`) and **4** at the 20 m rear-queue view (edges `3811`, `5971`, `4411`, `5019`).
- **Street-tree crown occlusions (fixed):** **48** shifted L17.5 approaches had tree crown ray overlap `>= 1.5 m` (45 procedural, 3 OSM), including **12** lane lead-car (1 m) sightlines overlapping procedural street trees (across approaches including edges `5004`, `1952`, `4411`, `5071`, `5082`, `6358`, `10468`, `10668`).
- **Overhead foliage flags (`browser-checks-overhead-heads-2026-11-30.md`):** Inspected heads `40`, `52`, and `60` (plus `0`, `34`, `41`, `95`, `110`). All hang in front of far-corner or median tree crowns rather than inside them (head `40` clears nearest crown at `4.58 m` vs `2.29 m` radius; head `52` has no tree within 35 m along the lane corridor; head `60` clears at `5.64 m`) and read clearly in both lead and 20 m queue frames on both backends.
- **Close 10 m overhead spans (fixed):** **10** of **31** baseline spans used mast spacings `< 10 m`, down to `2.3 m` on edge `3226` (head `58`) and `3.99 m` on edge `8527` (head `94`), as well as `3.0 m` on edges `3746` and `4510` and `4.8 m` on edge `10461`.

## Visual Fixes (`js/street-details.js`)
Signal timing plans, stop-line offsets (`stopLines`: `shifted = 216`, `tooShort = 327`, `uneven = 0`, identical to `c4c6db8`), and pedestrian routes were left unchanged.
1. **Pole-blocked ground-approach repeaters:** Added a `'repeaters'` mode to `auditRuntimeSignalHeads` (run after `shiftSideHeadStopLines`) placing **30** overhead repeater heads (`overhead: true, repeater: true`) where `supports` block lead or 20 m rear-queue rays (`< 0.35 m`), taking `supportBlockedEdges` from **30 → 0** (`overheadTotal`: **115 → 145**) while keeping new repeater masts off `pedRoutes` sidewalks.
2. **Street-tree signal sightline clearance:** Added `clearOfSignalSight` in `streetTreeCandidates` to slide or drop procedural street trees overlapping shifted L17.5 sightlines (`procLeadTrees` **12 → 0**; `streetTrees` colliders `33452 → 33259`). Only **3** unmovable OSM mapped trees and **1** narrow-sidewalk street tree at mid-queue (edge `6279` at 11.1 m) still touch 20 m rear-queue rays.
3. **Wider overhead spans and foliage clearance:** Updated `findSpan` with `anchorSightClear`, a `-1000` scoring preference against `mastDist < 10`, and a same-side stay penalty (`cos > 0`), plus `overheadTreeClear` in `findOverhead`. All **35** overhead spans now keep masts `>= 10.23 m` apart (`closeSpans`: **10 → 0**; `minSpan`: **2.3 m → 10.23 m**). Edge `3226` (head `58`) now crosses the carriageway (`> 19 m`); edge `8527` (head `94`) widens from `3.99 m` to `10.23 m` along the sidewalk where median islands lack valid mast sites.

## Browser & Suite Verification (Post-Fix)
- **WebGPU high** (`fix-webgpu`, 53 frames): **0** console errors, **0** console warnings. Repeaters sit clear of tram poles (edges `2648`, `6341`, `4411`, `3811`, `5971`, `5019`), shifted L17.5 side heads read clearly against sky/facades without tree-crown obstruction at lead distance, widened portals on edges `3226`, `3746`, `4510`, `4479`, `5946`, `6837` cross cleanly above the roadway, and edge `8527` uses `10.23 m` mast spacing.
- **WebGL2 low** (`fix-webgl2`, 53 frames): **0** console errors, **0** console warnings. Geometry, clearances, and lens readability match WebGPU high across all 53 views.
- **Automated tests:** Added regression suite `tests/signal-head-visibility.test.mjs` (all three checks fail against `c4c6db8`), updated pin expectations in `tests/signal-audit.test.cjs`, `tests/signal-placement.test.cjs`, `tests/street-tree-colliders.test.cjs`, and `tests/tree-distribution.test.cjs`. Full `node --test tests/` passed **772 / 772** checks (0 failed, 0 skipped).
