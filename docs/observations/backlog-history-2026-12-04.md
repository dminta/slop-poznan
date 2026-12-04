# Backlog history, 2026-12-04

Closed items removed from docs/backlog.md by the cleanup, text verbatim as it stood at commit 4bdf1f1; link targets
are written as in docs/backlog.md (relative to docs/), so they resolve against docs/, not against this directory.

## Walker overlaps: Centrum and Jezyce fixed

Closed/stale because: Centrum e7b0a55 + 5575c49; Jeżyce 02ce0f6 + 5575c49.

  - **Centrum browser verification:** The local 5958 → 473 fix holds the zebra until the articulated trailer clears
    its full band. Both seed 151 roadway encounters disappear, and the 20-seed acceptance run passes. Verified in the
    rendered scene on 2026-12-03 on WebGPU high and WebGL2 low at midday: the walker stays at the curb until the
    trailer's rear corner has passed the band (trailer rear 0.36 m past the band edge at the last held frame),
    then crosses.
    [Furnished replay and acceptance](observations/centrum-furnished-crosswalk-2026-12-03.md#trailer-based-reservation).
    [Browser check](observations/browser-checks-walker-reservations-2026-12-03.md).
  - **Jeżyce:** The 5001 → 4697 → 4703 right turn now keeps its incoming-side reservation until the turning body has
    left the walking line: `configureJezyceTurnCrossing` sweeps that one lane-0 connector with the widest car's body
    and raises its `crosswalkEnd` from the nominal 6.05 m to 14.95 m. The seed 113/149/157 roadway overlaps at
    (−2028.8, −531.3) are gone. The general per-turn sweep was rejected (718 connectors lengthened, no acceptance
    gain; it also re-timed traffic into a turning-body-over-curb encounter at (−2039.9, −596.5) in two seeds, which
    is a waiting-pedestrian position behind the paint, not a reservation release). Verified in the rendered scene on
    2026-12-03 on both backends: the far-curb walker is held until release at cs 18.29 m, with the body 1.0 m clear of
    the walking line and 0.36 m minimum centre-to-body clearance; the audit point at (−2028.8, −531.3) still lies
    0.42 m inside the body at closest approach, while the held walker stays 0.36 m clear; the (−2039.9, −596.5)
    waiting-pedestrian reading was confirmed with a pinned probe pedestrian (body 0.85 m over the hold line while the
    side-2 reservation held).
    [Record](observations/jezyce-turn-reservation-2026-12-03.md).
    [Browser check](observations/browser-checks-walker-reservations-2026-12-03.md).

## Stop lines vs Table 7.2 items (1) and (4)

Closed/stale because: stop lines 2a01b28 checked 2026-12-01.

  (1) every approach has a head (the earlier class-C pair was an audit artifact, fixed);
  (4) **checked 2026-12-01** on both WebGPU high and WebGL2 low (0 console
  errors/warnings): fixed 30 pole-blocked ground approaches (6 shifted L17.5) with overhead repeaters, cleared procedural street
  trees from L17.5 lead-car sightlines, and widened all close `< 10 m` overhead spans to `>= 10.23 m`
  ([record](observations/browser-checks-side-heads-2026-12-01.md)).

## Canopy follow-up

Closed/stale because: canopy accepted 2026-11-19/12-01, no open work.

- **Canopy follow-up (low priority):** Railway mast openings in mapped platform roofs are accepted (36 openings,
  0 clearance audit hits after polygon decks for overbuilt column-safe canopies including #1 and #19 and edge-graze
  clearance in `js/tram-infra.js`). #18 (its stored rectangle matches the source ring; track 194 runs elevated under a
  ground-based soffit 2.0–3.1 m above its ballast) was reviewed on 2026-11-19 and **accepted** as a flat-world
  approximation — a real fix needs elevated platform decks, not a placement tweak.
  [Follow-up](observations/canopy-clearance-2026-11-17.md#follow-up-2026-12-01-1-overbuild-and-railway-mast-clearance).

## Rataje seed-4 deadlock (rechecked 2026-11-15)

Closed/stale because: Rataje seed 4 gone at HEAD per bl-gaps-4's run 17.5 km/h / 0 deadlocks.

- **Rataje seed-4 car–tram deadlock (rechecked 2026-11-15):** no longer reproduced at `6bc437f`: both the full
  and isolated five-minute seed-4 runs give 0 Rataje deadlocks, 16.3 km/h and a 46 s longest hold. Restoring only
  the two pedestrian curb expressions from before `9798737` recreates the exact historical T300 / 58 s cycle:
  line 13's committed-car road gate → car 49 inside `(1026, 1671)` → that tram's opposing-lane pad.
  The queued tram release correctly refuses because the oncoming-inclusive body sweep returns 2.5 m, while the
  car-side pad release only runs before entry. Extending it to connector following with both 20 s waits,
  verified rear storage and a connector-only latch clears the historical cycle but adds car 49 / tram 13 contact
  (0 → 1 pair, 17 frames): the car drives into the stopped nose. **Rejected; no game code changed.** Do not
  retry that bypass merely with different waits/latching: this opposing run needs actual path clearance, not
  just space to store the rear. The fresh nine-seed × seven-district baseline has 0 deadlocks, 18 holds >120 s
  (all Kaponiera) and 48 car–tram pairs; it includes seed 4 and the later curb fix. Measurements and source
  controls are in the
  [Rataje investigation](observations/rataje-seed4-deadlock-2026-11-15.md). The original
  [capacity finding](observations/kaponiera-signal-capacity-2026-11-15.md) predates the curb fix.

## Walker roadway census: seed 73 sentences

Closed/stale because: seed 73 no fix, documented limit.

Poznań Główny seed 73 (18 m bus 207, −1.27 m) is a bus stored across the node 161 zebra: its rear overlaps walkers
from 158.73 s at 0 m/s, and the counted overlap begins only when the stored bus pulls away at 160.60 s; the
160.67 s tail release is not causal. Its only vehicle-side prevention is the rejected 4660 instantaneous
admission guard, so no fix is retained.

## Kaponiera holds: the original sentence fragment

Closed/stale because: Kaponiera claim stale, seed 61 Jeżyce deadlock link 4685.

at `8c41595` (8 seeds × 7 districts, 5 min) every hold > 120 s and
every deadlock is in Kaponiera:

## Stop lines versus Table 7.2, item (3): L17.5 deadlock sites

Closed 2026-12-04: does not reproduce at HEAD, see [record](l175-deadlock-sites-2026-12-04.md).

(3) traffic, 20 + 20 seeds
  against feff6af, all within noise: holds > 120 s 32 → 37, deadlocks 2 → 3; the base already deadlocks at Rataje@1026,1671 (seed 211)
  and Jeżyce@−2069,−470 (seed 197, kept). **Open deadlock sites under L17.5:** Wilda@−108,1867;−123,1864;−123,1931;−138,1927 (seed 103)
  and Kaponiera@−1136,127 (seed 263), both new.

## Walker overlaps: Centrum, Jeżyce, Wilda and Stare Miasto fixed

Closed 2026-12-04 (the Centrum and Jeżyce fixes are in the first section above).
- **Wilda seed 79** (bus 201, node 3457, −0.21 m at (−153.2, 1995.8)): `buildOccupancy` in `js/traffic.js` now applies
  the generic tail rule inside the connector branch too (`s = v.conn ? e.len + v.cs : v.s`), so the previous crossing
  stays reserved while the 18 m bus's rear is still over the paint (`31c21ea`). Seed 79 overlap 1 → 0; 20 fresh seeds
  walker overlaps 120 → 120, holds > 120 s 22 → 20, deadlocks 1 → 1, no gate worse.
- **Stare Miasto seed 131** (car 21, node 1270, −0.16 m at (−50.5, −290.2)): `configureStareMiastoStraightCrossing`
  in `js/road-network.js` links the straight side-1 → side-2 move to the side-0 zebra and sweeps the 18.18 m connector
  (`crosswalkEnd` 12.7 m) (`cea6e62`). Seed 131 overlaps 5 → 0; 20 fresh seeds walker overlaps 120 → 115, car–tram
  pairs 58 → 54, mean +0.01..+0.07 km/h, no gate worse. Per-seed overlaps rose at seeds 127 (3 → 10), 89 and 139
  (+4 each): single-node chaos, within the paired CI.
