# Backlog history (condensed 2026-12-04)

Original full text of the five chronological "Known gaps and follow-up investigations" bullets condensed from [backlog.md](../backlog.md) on 2026-12-04.

## Pedestrian overlap residual

- **Pedestrian overlap residual:** **current (`46961e9`, 2026-12-04 remeasurement):** eight districts,
  3 min, seeds 4242/77: **0 clusters**, **5.80000 pairs/s**, **104.65625 crosswalk entries/min**; longest pair
  **21 s / 27 s**. Seven-district `--ped-rooms`: **25,189 / 22,948 ped-s** (Centrum **14,808 / 12,946**).
  The longer pair is consistent with the `462cd6f` pedestrian-route rewrite; the seed-77 Centrum room rise,
  with `e7b0a55`'s zebra hold.
  The historical 24 s Poznańskie Krzyże pair does not recur; Św. Marcin, Dworzec U-turns and separate curb/approach
  pairs remain. The isolated 4.78 m split sidewalk at `(-1558, 575)` has its two lane lines joined by 1.1 m
  U-turns at both ends; the 2026-11-10 scan found 332 closed twin tracks (249 split, 83 full; 67 under 6 m).
  The Pasaż Różowy under-3 m dead-end stub exclusion and shared same-way link keys remain the kept fixes;
  their historical measurements are in the linked records. The 2026-11-15 pass tests a latched head-on sidestep
  and physical retreat to the original approach; neither shortens the overall longest pair, so neither is kept.
  At the western Dworzec link only one inset side is validated; retreat makes both walkers request the same
  occupied sidewalk entrance. A new design must account for landing space and the independent curb/approach pairs.
  **Do not revive:** length-weighted goal picks; one-person minimum short-link capacity; world-grid body-clearance
  checks at short-link entrances; ignoring oncoming blockers by route key; reversed-endpoint entrance exemptions
  (immediate or after 5 s); dropping all or only dead-end twin U-turns; one-direction-at-a-time on tracks under 3 m;
  route-build twin-loop traps / one-step sink guards / spawn filters (including their combinations);
  universal length-scaled lane ramps; immediate or delayed entrance swaps; segment-exact `onNext` on all or short
  corner links; `stuck > 1` oncoming-exit swaps (including exit-only variants); `< 2 * QUEUE_GAP` short-link box
  guards (with or without capacity checks, alone or with exit swaps); removing way twin U-turns or all same-way
  internal links; blanket under-2 m way exclusions; `spawnPed` `pedNear` retries; the combined short/corner
  `entrance` guards; `curbLane` second columns; latched two-sided head-on sidesteps; physical short-link retreats
  to the original approach. These raise pairs, clusters, room seconds or traffic deadlocks, or fail to shorten
  the longest pair; per-variant numbers remain in the records.
  [Corner links](ped-corner-links-2026-11-10.md),
  [twin loops and rejected routing](ped-twin-lane-loops-2026-11-10.md),
  [Pasaż spawn weighting](ped-overlap-pasaz-2026-11-10.md),
  [2026-11-14 stand-off variants](ped-twin-lane-standoff-2026-11-14.md),
  [Taczaka stub fix](ped-taczaka-clusters-2026-11-14.md),
  [Centrum ablations](ped-centrum-pairs-2026-11-14.md),
  [2026-11-15 measurements and new mechanisms](ped-twin-lane-standoff-2026-11-15.md),
  [earlier mechanisms](ped-overlap-remnants-2026-11-08.md).

## Rataje seed-4 car–tram deadlock

- **Rataje seed-4 car–tram deadlock (rechecked 2026-11-15):** no longer reproduces at HEAD (0 Rataje deadlocks
  over five minutes, 17.5 km/h, longest wait 40 s; also 0 in the 2026-11-15 nine-seed baseline), see the
  [Rataje investigation](rataje-seed4-deadlock-2026-11-15.md). **Rejected; no game code changed.**
  Do not retry the connector-following pad-release bypass merely with different waits/latching: this opposing run
  needs actual path clearance, not just space to store the rear.

## Kaponiera long holds and the last deadlock

- **Kaponiera long holds and the last deadlock:** **current (`910be52`, 2026-12-04 remeasurement):** on the 20
  fresh acceptance seeds (5 min, 15 fps) there are **22 holds > 120 s** (**12 Jeżyce, 6 Kaponiera, 4 Rataje**; none in
  Łazarz, Centrum, Stare Miasto or Wilda) and **1 deadlock** (seed 61's 89 s Jeżyce cycle at (-2069, -470)); worst
  finished wait **172 s**, mean **15.22 km/h**, **56 car–tram pairs** (Jeżyce 19, Kaponiera 24, Stare Miasto 5, Rataje
  6, Centrum 2). "All holds > 120 s are in Kaponiera" is **false** on these seeds; the historical sentence below is an
  eight-seed result. [20-seed hold record](long-holds-20-seeds-2026-12-04.md).
  **seed-noise caveat (2026-11-15):** after the curb fix (`9798737`) the eight historical seeds read 15 holds, but 12 fresh seeds read 12 vs 19 pre-fix and all 20 seeds 27 vs 23, with no deadlock increase; the rise is resampling noise, not a rule fault ([record](curb-fix-traffic-2026-11-15.md)). Compare pedestrian-affecting changes on the 20-seed set. **Round 3 baseline (pre-fix random stream):** +12 s at the two local
  signal sites is retained (`SIGNAL_OFFSET_OVERRIDES`), with **4 holds > 120 s**, 0 new deadlocks and **28 car–tram
  pairs** over historical seeds `1 2 3 5 7 11 99 4242` × 7 districts. Holds fall 11 → 4; the worst district mean
  change is −0.0625 km/h (Kaponiera), within 0.1 km/h. The user accepts the extra overlap pair (27 → 28) as a
  known cost. Production Kaponiera runs reproduce the experimental rows; only the two offsets change, with all
  other 491 plans identical. Splits, cycles, WALK durations and design walking speeds are unchanged.
  +15/+15 is rejected: holds 11 → 2 and pairs 27 → 26, but three new deadlock cycles (Centrum seed 11: two;
  Jeżyce seed 99: one) and Centrum mean −0.7625 km/h. +15/+12 screening gives 18 holds. The unchanged Rataje
  seed-4 cycle is a separate finding above. [Capacity record](kaponiera-signal-capacity-2026-11-15.md).
  Previous baseline (2026-11-14/15): Kaponiera keeps 11 holds > 120 s (seed 5: 6, seed 1: 3). The two traced cases
  are signal capacity, not rule faults: seed 1's queue at `(-1136, 127)` (18 s of 65 s green, tram queue) and
  seed 5's 3→2 merge at `(-1497, 198)` into a 16 s / 60 s green. A further gain needs a signal-plan change passing the capacity
  investigation's gates. History:
  at `8c41595` (8 seeds × 7 districts, 5 min; historical seeds only: on HEAD, seed 61 has a Jeżyce deadlock at
  link 4685 (-2069, -470), [traced 2026-12-04](jezyce-seed61-deadlock-2026-12-04.md)) every hold > 120 s and
  every deadlock is in Kaponiera: 12.6 km/h, 51.3 % stopped, worst wait 145 s, held > 60 s 133, > 120 s **13**,
  **1** deadlock, 2 box-stuck seeds (from 12.3 km/h, 52.2 %, 155 s, 167 / 21 / 5 / 3 at `3279f75`). `6d70c71` broke
  the tram → car → (car →) own proxy → tram cycles (seeds 1, 7, 99 and one of seed 5's): the tram's road-car gate now
  skips a car stopped ≥ `QUEUED_RELEASE_WAIT` 20 s behind that tram's proxy, directly or via one stopped car, whose
  stopped body is outside the swept envelope. `proxyYieldsTo` (2026-11-10) breaks seed 5's remaining 70 s cycle: a
  tram stopped ≥ 20 s for the car yields its own crossing pad in the car's exit lane once the car has waited 20 s and
  the lane, after any real queue in it, holds the car's rear clear of the pad, so the car goes first while the tram's
  sweep keeps the tram stopped.
  Seed 5: held > 120 s 2 → 0, deadlocks 1 → 0, 11.7 → 11.8 km/h, held > 60 s 31 → 28; the other seven seeds are
  bit-identical (8-seed held > 120 s 13 → 11, held > 60 s 133 → 130, deadlocks 1 → 0). Seed 2's 10 holds over 120 s
  were then fixed in the signal plan (2026-11-11): the 37.8 m crossing over Roosevelta's tram corridor clears at the
  1.2 m/s design walking speed (`SIGNAL_WALK_SPEEDS`), so its group-0 stage needs 34 s instead of 40 s and the 10 m
  two-lane give-way link gets 16 s instead of 10 s (2.4 → 3.8 cars/min). Seed 2 goes 10 → 0 holds over 120 s and
  169 → 116 s longest; the eight Kaponiera seeds go 11 → 1 hold, 130 → 90 over 60 s, 12.6 → 13.1 km/h, 0 deadlocks.
  Costs: seed 1's new 175 s queue into Centrum, seed 5's one box stop, Centrum −0.2 km/h and Jeżyce +0.1 km/h (the
  other four districts are bit-identical); the eight-seed car–tram audit is 37 before and 37 after on this tree (36
  was measured at 8c41595), Kaponiera 9 → 8 and Jeżyce 21 → 23. Rechecked on 2026-11-13: seed 7's old 139 s hold
  was already removed by that signal change (longest 95 s, maximum switch wait 7.9 s). The remaining one hold over
  120 s belongs to seed 1's 175 s boundary queue; seed 5's box stop also stays open. The historical switch replay
  distinguishes line 20's occupied-switch and boarding-crossing waits from line 2's 81.4 s maximum; no new runtime
  change was justified. [Switch investigation](kaponiera-switch-jam-2026-11-13.md).
  Rechecked at `eed1a16` (after `5015aa1`, 2026-11-14): 0 deadlocks across all 8 seeds × 7 districts; seed 5's box stop
  is cleared (`boxStuck 0`, worst hold `145 s` merge at `(-1497, 198)`), and seed 1's boundary queue into Centrum at
  `(-1136, 127)` (`waitMax 142 s`, `#11` `153 s`) is a real capacity + physical tram-queue interaction (`18 s / 65 s`
  `g0` split plus two missed greens from trams queueing out of `(-1066.3, 137.2)` and trapping `#68` in the box),
  so no game code was changed. [Seed 1 queue trace](kaponiera-seed1-queue-2026-11-14.md).
  Seed 5's `145 s` hold (`91%` `merge`) at `(-1497, 198)` is likewise downstream capacity (`10 m` 2-lane exit `2367`
  into `(-1503, 224)`'s `16 s / 60 s` green, with `tram 6` and pedestrians taking the first green so `#8` holds `l1`
  for `114 s`) combined with `accelerate()`'s `mergingAhead` braking holding cars `6–10 m` short of the stop line;
  three `accelerate()` guards (`go &&`, `o.v.speed >= 0.5`, `!go && v.held === 'merge'`) regressed seed 2
  (`14.1 → 12.3–13.2 km/h`) and added `boxStuck` on seeds 3/5/7, so no game code was changed
  ([`(-1497, 198)` merge trace](kaponiera-merge-1497-2026-11-14.md)).
  Rejected in this pass:
  1.2 m/s for every plan (173 plans re-timed, two Kaponiera deadlocks over eight seeds), green1 12–15 s at this site
  (audit 38–39, a deadlock, or mean speed lower), keeping the 1 m/s split and moving the offset (seed 2 still had
  7 holds), and the +6 s phase-preserving offset (Centrum and Jeżyce bit-identical but 8 holds and audit 38). The
  crossing has no refuge to split (rail clearance falls to 0.1 m mid-span).
  [Signal-plan record](kaponiera-signal-plan-2026-11-11.md).
  Do not revive the entry guard that counts tram proxies as exit
  occupancy (seed 7 held > 120 s 6 → 19 and a deadlock, Jeżyce seed 1 16.0 → 12.8 km/h), the release only for a
  direct proxy follower (the seed-1 cycle runs through a car) or without the 20 s wait (audit 73 → 79, trams passing
  a just-released car at 5–6.5 m/s), ignoring the waiting tram's proxy for its connector obstacle (the cycle became
  three vehicles, box still 84 s), counting the room behind an exit-lane tram proxy (no change), the rejected
  unrestricted sibling lane (cars entered a left-turn lane over the tram tracks and two trams waited 89 s at
  switches), the version applied to links that do not store for a signal (Jeżyce's `(-2023, -448)` car–tram cycle
  returned and the audit rose to 13 pairs), the rear-gap rule for every moving queue (it cut the merge's throughput
  and added a deadlock), the early-arrival and lane-lead braking relaxations without their regressions, or the
  tram-pad release without both 20 s wait terms (a momentary stop released a seed-99 car that had just reached the
  line and left an unrelated bus in a 124 s red-light hold).
  [Tram-pad release](kaponiera-tram-pad-release-2026-11-10.md),
  [Deadlock traces and the queued-release fix](kaponiera-deadlock-traces-2026-11-10.md),
  [2026-11-10 traces and re-measurement](kaponiera-traffic-2026-11-10.md),
  [2026-11-08 trace and rejected variants](kaponiera-traffic-2026-11-08.md),
  [Centrum trace](merge-starvation-2026-11-07.md),
  [per-second left-turn/tram trace](left-turn-tram-2026-11-04.md).

## Jeżyce seed 61 deadlock correction

- **Jeżyce seed 61 deadlock correction (2026-12-04):** the "every hold > 120 s and every deadlock is in Kaponiera"
  statement above is an eight-historical-seed result; on the 20 fresh acceptance seeds the only deadlock is seed 61's
  **89 s** Jeżyce cycle at (-2069, -470), a car → in-box left-turner → bus → tram loop that ends only when the blocked
  tram is retired for standing 90 s, and the 22 holds > 120 s are **12 Jeżyce, 6 Kaponiera, 4 Rataje**.
  [Deadlock record](jezyce-seed61-deadlock-2026-12-04.md),
  [20-seed hold record](long-holds-20-seeds-2026-12-04.md).

## Car–tram body overlaps

- **Car–tram body overlaps:** **seed-noise caveat (2026-11-15):** the curb fix (`9798737`) reads 44 pairs on the eight historical seeds but 46 vs 56 pre-fix on twelve fresh seeds (all 20: 90 vs 84, 4.5 vs 4.2 per seed); it is resampling noise, no rule change ([record](curb-fix-traffic-2026-11-15.md)). **Round 3 baseline (pre-fix random stream): 28 pairs** over eight historical seeds
  (Jeżyce 16, Kaponiera 7, Centrum 2, Rataje 2, Stare Miasto 1). The user accepts the extra pair from the two
  Kaponiera +12 s signal offsets (27 → 28) in exchange for reducing long holds 11 → 4 without new deadlocks.
  [Capacity tradeoff](kaponiera-signal-capacity-2026-11-15.md). Previous baseline (`a49181b`):
  27 pairs (Jeżyce 15, Kaponiera 6, Centrum 3, Rataje 2, Stare Miasto 1); Jeżyce includes the 10 m stub `4660`,
  the `8947 -> 4659` bus clearance and 2 connector entries. History: re-measured at `5199713`: **37 pairs** over eight seeds (Jeżyce 23,
  Kaponiera 8, Stare Miasto 5, Centrum 1; 19 moving / 18 stopped), one car held over 120 s and no deadlock.
  [Section-sweep audit and city-wide list](car-tram-sweep-2026-11-12.md): 176 intruding lane ends,
  only 37 able to retreat clear while retaining six metres. The named Jeżyce 10 m stubs need 24.75 / 10.25 m
  retreat; Kaponiera 6522 needs 2.25 / 6.25 / 9.50 m across its three lanes on a 9.41 m edge. A whole-edge
  setback cannot clear these while storing a car. The earlier Kaponiera investigation identified moving contacts
  from the feeder race, which remained outside that pass. Stare Miasto 8503/8504 have lateral room, but the measured +3.70 / +4.60 m offset
  candidate leaves the eight-seed total at 37 and is rejected: seed 2 mean 18.4 → 17.3 km/h, stopped 6.5 → 10.2%;
  seed 7 off-stop tram holds >60 s 1 → 3, against zero measured repeat noise. No runtime geometry change is retained.
  Connector queues and the Jeżyce shared-lane body contacts remain; the new tool is a sampled section envelope, not a continuous collision proof.
  The opposing-lane audit stays **40 runs / 38 lanes / 293 m** (`--all` 55 / 51 / 498); the Rynek Jeżycki lane
  moves still increase overlaps and add a deadlock. Do not retry the rejected feeder cap, connector stop, proxy
  clipping, gate standoff, projected entry speed, unheld-curve forecast, `enter` hard stop, broad stand test,
  feeder two-step, unrestricted sibling lane, moving-queue rear-gap rule or below-5 m residual hiding without a
  new geometric reason. Keep `tramStandsAt`'s "tram waits for me" exemption.
  On 2026-11-15 (8 seeds: `32 → 27` pairs, `10 → 10` moving / `22 → 17` stopped; Jeżyce `19 → 15`, Stare Miasto `2 → 1`,
  other five districts unchanged), `setTrams`/`drive()` in `js/traffic.js` (`_tramLeftGap`) now clamp a left-turner's
  leftward shift (`targetDl < 0`) so its left edge keeps `1.3 m` clear of any tram track to its left, removing all 4
  Dąbrowskiego (`8947`/`6237`) stopped left-turner contacts with 6/7 districts bit-identical and 7/8 Jeżyce seeds
  bit-identical (`seed 7` `15.2 → 14.5 km/h` with higher top-5 junction throughput and `maxWait 85 → 84 s`; 0 deadlocks,
  0 holds `> 120 s`). Do not revive `BUS_OVERLAP = 2.6` (`busOnly` junction conflicts in `mapTramsToRoads`: cut overlaps
  `32 → 24` but raised Kaponiera `6 → 11` and caused 4 Jeżyce deadlocks). Remaining Jeżyce pairs are the 10 m stub
  `4660` (10 stopped), `8947 -> 4659` bus clearance (3 moving), and 2 connector entries.
  [2026-11-15b follow-up](car-tram-jezyce-2026-11-15b.md): no game change retained. Short-run oncoming
  yielding reduced seed-2 Jeżyce pairs `3 -> 2` but mean speed `15.1 -> 14.0 km/h`; outward connector clearance
  reduced seed-1 pairs `4 -> 2` but mean `16.5 -> 15.0 km/h` and left the stopped `4660` bus contact. Both fail
  the per-seed 0.1 km/h limit. The `8947 -> 4659` bus encounter reaches both rendered sections after the initial
  rigid-rectangle false positive; it cannot be dismissed as an audit artefact. Neither variant justifies retrying
  the rejected broad guards or bus-only reservations.
  [4660 fresh-seed storage trial](car-tram-jezyce-4660-2026-11-15.md): a geometry-selected
  instantaneous downstream-room/box admission guard is rejected on all 20 default fresh seeds. Jeżyce pairs
  `41 → 20`, city-wide `74 → 62` (within noise), but holds `>120 s` `28 → 118` and mean per-seed maximum wait
  `109.75 → 172.00 s` both read `worse`; Jeżyce mean `14.370 → 14.030 km/h`, Kaponiera `13.135 → 12.210 km/h`.
  The trial still leaves a stopped car on 4660 and a stopped bus on its incoming connector at seed 61. A clear
  exit at admission does not reserve passage over the 25.97 m incoming connector and downstream junction;
  do not revive this instantaneous guard as proof of safe storage. No game change was retained.
  [2026-11-16 body-path reservation](car-tram-jezyce-4660-reserve-2026-11-16.md): **kept** for
  unsignalised short links swept by an opposing tram (`reservationRefused`: one body on the link, exit-lane room, far
  junction clear, no tram reaching the run in the car's travel time; `tramStandsAt`'s exemption kept). 20 fresh seeds:
  pairs `95 → 69` (better, `462cd6f`), Jeżyce `53 → 27`, holds `> 120 s` `17 → 15`, deadlocks `2 → 0`, max-wait `-0.35 s`
  per seed, other districts unchanged; zones limited to links whose far junction has an oncoming approach (`f.opposite`, not
  a reverse lane) and a tram run of at least 5 m: exactly 4684/4685 city-wide (the one-way Centrum links gave a
  deadlock; 6342 cost 19 s mean / 162 s max stops); a latched, bounded 20 s proxy release also fires elsewhere (Stare Miasto);
  **trade-off: Jeżyce mean `-0.25 km/h` per seed** (CI [-0.6, +0.13], includes 0 but above the 0.1 limit).
  Rejected variants, do not retry: holding both exit lanes' length for the car's connector transit (starves the main
  road, holds `28 → 134`), dropping a tram proxy for any car on a connector (Stare Miasto pairs `4 → 17`; the kept release needs a 20 s stand), and applying the rule to signalised stubs / Kaponiera 6522 (pairs and holds rise).
  [2026-11-15 Jeżyce record](car-tram-jezyce-2026-11-15.md),
  [Kaponiera and Stare diagnosis](car-tram-kaponiera-stare-2026-11-10.md),
  [Jeżyce traces and follower fix](car-tram-jezyce-2026-11-10.md),
  [2026-11-10 baseline](car-tram-overlaps-2026-11-10.md),
  [moving gate](car-tram-overlaps-2026-11-09.md),
  [short-link pass](car-tram-overlaps-2026-11-08.md),
  [older eight-seed results](tram-overlaps-2026-11-04.md),
  [opposing lanes](tram-opposing-lanes-2026-11-08.md).

