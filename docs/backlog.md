# Poznań backlog

Updated 2026-11-15. Only remaining work, open decisions and outstanding browser checks are listed below.
Implementation details and completed measurements live in the [topic docs](../AGENTS.md#docs) and
[observation records](observations/). Original phase references refer to the [archived port plan](archive/poznan-plan.md).

## Known gaps and follow-up investigations

- **Bare-disabled signal plans (2026-11-16):** the furnished network now keeps every bare edge and disables only the
  6 plans the bare graph disables (12 Rondo Rataje, 16 Krańcowa/Główna, 129 and 130 Chartowo, 414 Byka, 474
  Wieruszowska/Grunwaldzka). They are multi-arm OSM signals whose network node is a 2-side bend of a merged complex,
  not mid-block pedestrian crossings, so they are correctly disabled; a real crossing there would need the complex's
  crosswalk layout checked in a browser. The `SIGNAL_POLE_KEEPOUT` list in street-details.js is a stop-gap: a general
  rule that also needs the turning curves would have to build the network before the furniture (~450 ms).

- **Piotrowo heights:** confirm the new rectorate against a post-completion survey; its 16.5 m model height now
  follows the documented 16.31 m above-ground portion. A28/A29 use 2024 elevation data; A30 uses PP’s 11.80 m dimension.
  Vault profiles, tagged pitch surfaces/markings and the circular lecture forecourt are implemented. The 2026-11-19
  source check found no post-completion product yet — GEOPOZ's city model carries the rectorate only as a 12 m
  storey-derived LoD1 mass ([height sources](observations/height-sources-2026-11-19.md)). See [world](world.md#piotrowo-campus-landmarks-2026-11-12-round-2) and
  [height evidence](geodata.md#piotrowo-campus-snapshot-2026-11-12).

- **Pedestrian overlap residual:** **current (`637105e`, 2026-11-15 remeasurement):** eight districts,
  3 min, seeds 4242/77: **0 clusters**, **5.56875 pairs/s**, **106.35625 crosswalk entries/min**; longest pair
  **19 s in each seed**. Seven-district `--ped-rooms`: **24,958 / 23,264 ped-s** (Centrum **15,158 / 12,326**).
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
  [Corner links](observations/ped-corner-links-2026-11-10.md),
  [twin loops and rejected routing](observations/ped-twin-lane-loops-2026-11-10.md),
  [Pasaż spawn weighting](observations/ped-overlap-pasaz-2026-11-10.md),
  [2026-11-14 stand-off variants](observations/ped-twin-lane-standoff-2026-11-14.md),
  [Taczaka stub fix](observations/ped-taczaka-clusters-2026-11-14.md),
  [Centrum ablations](observations/ped-centrum-pairs-2026-11-14.md),
  [2026-11-15 measurements and new mechanisms](observations/ped-twin-lane-standoff-2026-11-15.md),
  [earlier mechanisms](observations/ped-overlap-remnants-2026-11-08.md).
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
- **Kaponiera long holds and the last deadlock:** **seed-noise caveat (2026-11-15):** after the curb fix (`9798737`) the eight historical seeds read 15 holds, but 12 fresh seeds read 12 vs 19 pre-fix and all 20 seeds 27 vs 23, with no deadlock increase; the rise is resampling noise, not a rule fault ([record](observations/curb-fix-traffic-2026-11-15.md)). Compare pedestrian-affecting changes on the 20-seed set. **Round 3 baseline (pre-fix random stream):** +12 s at the two local
  signal sites is retained (`SIGNAL_OFFSET_OVERRIDES`), with **4 holds > 120 s**, 0 new deadlocks and **28 car–tram
  pairs** over historical seeds `1 2 3 5 7 11 99 4242` × 7 districts. Holds fall 11 → 4; the worst district mean
  change is −0.0625 km/h (Kaponiera), within 0.1 km/h. The user accepts the extra overlap pair (27 → 28) as a
  known cost. Production Kaponiera runs reproduce the experimental rows; only the two offsets change, with all
  other 491 plans identical. Splits, cycles, WALK durations and design walking speeds are unchanged.
  +15/+15 is rejected: holds 11 → 2 and pairs 27 → 26, but three new deadlock cycles (Centrum seed 11: two;
  Jeżyce seed 99: one) and Centrum mean −0.7625 km/h. +15/+12 screening gives 18 holds. The unchanged Rataje
  seed-4 cycle is a separate finding above. [Capacity record](observations/kaponiera-signal-capacity-2026-11-15.md).
  Previous baseline (2026-11-14/15): Kaponiera keeps 11 holds > 120 s (seed 5: 6, seed 1: 3). The two traced cases
  are signal capacity, not rule faults: seed 1's queue at `(-1136, 127)` (18 s of 65 s green, tram queue) and
  seed 5's 3→2 merge at `(-1497, 198)` into a 16 s / 60 s green. A further gain needs a signal-plan change passing the capacity
  investigation's gates. History:
  at `8c41595` (8 seeds × 7 districts, 5 min) every hold > 120 s and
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
  change was justified. [Switch investigation](observations/kaponiera-switch-jam-2026-11-13.md).
  Rechecked at `eed1a16` (after `5015aa1`, 2026-11-14): 0 deadlocks across all 8 seeds × 7 districts; seed 5's box stop
  is cleared (`boxStuck 0`, worst hold `145 s` merge at `(-1497, 198)`), and seed 1's boundary queue into Centrum at
  `(-1136, 127)` (`waitMax 142 s`, `#11` `153 s`) is a real capacity + physical tram-queue interaction (`18 s / 65 s`
  `g0` split plus two missed greens from trams queueing out of `(-1066.3, 137.2)` and trapping `#68` in the box),
  so no game code was changed. [Seed 1 queue trace](observations/kaponiera-seed1-queue-2026-11-14.md).
  Seed 5's `145 s` hold (`91%` `merge`) at `(-1497, 198)` is likewise downstream capacity (`10 m` 2-lane exit `2367`
  into `(-1503, 224)`'s `16 s / 60 s` green, with `tram 6` and pedestrians taking the first green so `#8` holds `l1`
  for `114 s`) combined with `accelerate()`'s `mergingAhead` braking holding cars `6–10 m` short of the stop line;
  three `accelerate()` guards (`go &&`, `o.v.speed >= 0.5`, `!go && v.held === 'merge'`) regressed seed 2
  (`14.1 → 12.3–13.2 km/h`) and added `boxStuck` on seeds 3/5/7, so no game code was changed
  ([`(-1497, 198)` merge trace](observations/kaponiera-merge-1497-2026-11-14.md)).
  Rejected in this pass:
  1.2 m/s for every plan (173 plans re-timed, two Kaponiera deadlocks over eight seeds), green1 12–15 s at this site
  (audit 38–39, a deadlock, or mean speed lower), keeping the 1 m/s split and moving the offset (seed 2 still had
  7 holds), and the +6 s phase-preserving offset (Centrum and Jeżyce bit-identical but 8 holds and audit 38). The
  crossing has no refuge to split (rail clearance falls to 0.1 m mid-span).
  [Signal-plan record](observations/kaponiera-signal-plan-2026-11-11.md).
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
  [Tram-pad release](observations/kaponiera-tram-pad-release-2026-11-10.md),
  [Deadlock traces and the queued-release fix](observations/kaponiera-deadlock-traces-2026-11-10.md),
  [2026-11-10 traces and re-measurement](observations/kaponiera-traffic-2026-11-10.md),
  [2026-11-08 trace and rejected variants](observations/kaponiera-traffic-2026-11-08.md),
  [Centrum trace](observations/merge-starvation-2026-11-07.md),
  [per-second left-turn/tram trace](observations/left-turn-tram-2026-11-04.md).
- **Car–tram body overlaps:** **seed-noise caveat (2026-11-15):** the curb fix (`9798737`) reads 44 pairs on the eight historical seeds but 46 vs 56 pre-fix on twelve fresh seeds (all 20: 90 vs 84, 4.5 vs 4.2 per seed); it is resampling noise, no rule change ([record](observations/curb-fix-traffic-2026-11-15.md)). **Round 3 baseline (pre-fix random stream): 28 pairs** over eight historical seeds
  (Jeżyce 16, Kaponiera 7, Centrum 2, Rataje 2, Stare Miasto 1). The user accepts the extra pair from the two
  Kaponiera +12 s signal offsets (27 → 28) in exchange for reducing long holds 11 → 4 without new deadlocks.
  [Capacity tradeoff](observations/kaponiera-signal-capacity-2026-11-15.md). Previous baseline (`a49181b`):
  27 pairs (Jeżyce 15, Kaponiera 6, Centrum 3, Rataje 2, Stare Miasto 1); Jeżyce includes the 10 m stub `4660`,
  the `8947 -> 4659` bus clearance and 2 connector entries. History: re-measured at `5199713`: **37 pairs** over eight seeds (Jeżyce 23,
  Kaponiera 8, Stare Miasto 5, Centrum 1; 19 moving / 18 stopped), one car held over 120 s and no deadlock.
  [Section-sweep audit and city-wide list](observations/car-tram-sweep-2026-11-12.md): 176 intruding lane ends,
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
  [2026-11-15b follow-up](observations/car-tram-jezyce-2026-11-15b.md): no game change retained. Short-run oncoming
  yielding reduced seed-2 Jeżyce pairs `3 -> 2` but mean speed `15.1 -> 14.0 km/h`; outward connector clearance
  reduced seed-1 pairs `4 -> 2` but mean `16.5 -> 15.0 km/h` and left the stopped `4660` bus contact. Both fail
  the per-seed 0.1 km/h limit. The `8947 -> 4659` bus encounter reaches both rendered sections after the initial
  rigid-rectangle false positive; it cannot be dismissed as an audit artefact. Neither variant justifies retrying
  the rejected broad guards or bus-only reservations.
  [4660 fresh-seed storage trial](observations/car-tram-jezyce-4660-2026-11-15.md): a geometry-selected
  instantaneous downstream-room/box admission guard is rejected on all 20 default fresh seeds. Jeżyce pairs
  `41 → 20`, city-wide `74 → 62` (within noise), but holds `>120 s` `28 → 118` and mean per-seed maximum wait
  `109.75 → 172.00 s` both read `worse`; Jeżyce mean `14.370 → 14.030 km/h`, Kaponiera `13.135 → 12.210 km/h`.
  The trial still leaves a stopped car on 4660 and a stopped bus on its incoming connector at seed 61. A clear
  exit at admission does not reserve passage over the 25.97 m incoming connector and downstream junction;
  do not revive this instantaneous guard as proof of safe storage. No game change was retained.
  [2026-11-16 body-path reservation](observations/car-tram-jezyce-4660-reserve-2026-11-16.md): **kept** for
  unsignalised short links swept by an opposing tram (`reservationRefused`: one body on the link, exit-lane room, far
  junction clear, no tram reaching the run in the car's travel time; `tramStandsAt`'s exemption kept). 20 fresh seeds:
  pairs `95 → 69` (better, `462cd6f`), Jeżyce `53 → 27`, holds `> 120 s` `17 → 15`, deadlocks `2 → 0`, max-wait `-0.35 s`
  per seed, other districts unchanged; zones limited to links whose far junction has an oncoming approach (`f.opposite`, not
  a reverse lane) and a tram run of at least 5 m: exactly 4684/4685 city-wide (the one-way Centrum links gave a
  deadlock; 6342 cost 19 s mean / 162 s max stops); a latched, bounded 20 s proxy release also fires elsewhere (Stare Miasto);
  **trade-off: Jeżyce mean `-0.25 km/h` per seed** (CI [-0.6, +0.13], includes 0 but above the 0.1 limit).
  Rejected variants, do not retry: holding both exit lanes' length for the car's connector transit (starves the main
  road, holds `28 → 134`), dropping a tram proxy for any car on a connector (Stare Miasto pairs `4 → 17`; the kept release needs a 20 s stand), and applying the rule to signalised stubs / Kaponiera 6522 (pairs and holds rise).
  [2026-11-15 Jeżyce record](observations/car-tram-jezyce-2026-11-15.md),
  [Kaponiera and Stare diagnosis](observations/car-tram-kaponiera-stare-2026-11-10.md),
  [Jeżyce traces and follower fix](observations/car-tram-jezyce-2026-11-10.md),
  [2026-11-10 baseline](observations/car-tram-overlaps-2026-11-10.md),
  [moving gate](observations/car-tram-overlaps-2026-11-09.md),
  [short-link pass](observations/car-tram-overlaps-2026-11-08.md),
  [older eight-seed results](observations/tram-overlaps-2026-11-04.md),
  [opposing lanes](observations/tram-opposing-lanes-2026-11-08.md).

Decided: central density stays as built (user, 2026-11-10). Jeżyce and Łazarz at 1.19× / 1.20× their OSM district
share are not thinned; [central-density record](observations/central-density-2026-11-08.md).

## Optional features and fidelity

- **Performance on older devices** (users report slowness): measured 2026-11-11 in headless Chrome (WebGPU, Apple
  silicon, 1280 × 720): Rynek street view 1,553 draws / 7.9 M triangles / 11–13 ms renderer CPU, Centrum drone 2,851
  draws; the sun-shadow pass is ~half the draws and 68 % of submitted instances at Rynek are off screen; 903 MB JS
  heap, 412 MB GPU memory. Done: frozen static matrices (`c1f5e66`, renderer CPU −20 to −24 % at Rynek) and indexed
  load-time predicates (boot 18.4 → 11.9 s at 1× on a busy machine,
  [record](observations/perf-boot-predicates-2026-11-11.md)), the block frontage / curb / tram-rail indexes of boot
  part 2 (`outlineRay` and the tram/rail nearest queries; headless build 15.4 → 9.5 s;
  [record](observations/perf-boot-2-2026-11-11.md)), boot part 3 (land raster near-water block skip, road-network
  crossing-run rejects / CSR components / split footprint hash, city-grid ring and road-segment buckets, rail
  keep-out row spans; browser boot 1× −4 % and 6× −21 %, headless build 14.7 → 9.4 s;
  [record](observations/perf-boot-3-2026-11-11.md)), a low graphics tier (`js/graphics-quality.js`:
  `?quality=` or auto-detected from the GPU identity / WebGL2 / ≤ 4 cores / ≤ 4 GB / touch-first unknown GPU; Rynek
  renderer CPU 16.3 → 12.0 ms, GPU 34 → 6 ms), halved mural / tram plate canvases
  ([record](observations/perf-memory-2026-11-11.md)), the low-tier tree profile
  ([record](observations/perf-trees-2026-11-11.md): the Centrum drone drops 488 of 1,879 draws and 72 % of tree
  triangles; Rynek −85 draws at street level; high is pixel-identical), and draw-call batching (roofs merged per
  piece, lamp mast + housing merged, cheap-prop culling cells, merged prop shadow stand-ins on high only; see
  [record](observations/perf-draw-calls-2026-11-11.md) for the rebased ablation). Not yet measured on a real phone or
  integrated GPU; `?stats=1` shows a copyable report for that.
  Retained JS heap after GC is now ~843 MB high / ~780 MB low: after the first captured-scope release
  (−104 MB, [record](observations/perf-heap-2026-11-11.md)), the second pass releases local building/tree/road staging
  and packs immutable footprint queries (a further ~43 MiB per tier, with equivalent graph hashes and unchanged frame
  p50; [record](observations/perf-heap-2-2026-11-12.md)).
  Street furniture geometry trimmed (lamp masts, hydrants, gas lanterns, bollards, columns: −43 % furniture
  triangles, frame −12 to −14 %; [record](observations/perf-heavy-props-2026-11-11.md)).
  Sun shadow cadence: one depth map per cascade, the far cascade every second frame (shadow draws −31 to −42 %,
  renderer CPU −15 to −19 %, GPU memory −72 MB on high; [record](observations/perf-shadows-2026-11-11.md)). It relies
  on `SunShadowNode` internals: recheck shadows on both backends after any three.js SHA bump.
  Opaque shadow shader consolidation cuts programs 287 → 224 high / 267 → 206 low and median compile + warm-up
  8–18% across tiers/profile-cache states, with equivalent screenshots on both backends
  ([record](observations/perf-shaders-2026-11-12.md)).
  Boot part 4 removes curb-ring interior visits, short-circuits corner-link band checks and adds an outline-distance
  hierarchy: precompile init 7.16 → 6.70 s at 1× / 45.42 → 42.74 s at 6×, with identical build hashes and unchanged
  retained heap ([record](observations/perf-boot-4-2026-11-12.md)).
  Boot part 5 reuses park lots and trims signal-placement work: precompile init 6.63 → 6.29 s at 1× /
  43.04 → 40.78 s at 6×, with matching build hashes and unchanged retained heap
  ([record](observations/perf-boot-5-2026-11-12.md)).
  Cached per-pass chunk boxes reduce submitted triangles by up to 10% with fewer draws and unchanged programs;
  GPU-time savings remain unproven ([record](observations/perf-culling-2026-11-12.md)).
  Next steps, in order:
  1. **Measure real devices** with `?stats=1` (a phone in the default low tier, an integrated-GPU laptop, an iPad in
     Safari where the GPU model is masked) and let those reports pick the next target; extend the GPU table in
     `graphics-quality.js` from them.
  2. **Scene shader compile** still takes ~1 s on this Mac; use real-device reports to justify further material
     consolidation, and keep the full warm-up until deferred first-use hitches can be ruled out.
  3. **JS heap** (~843 MB high / ~780 MB low retained): runtime land rasters, scene/geometry buffers, remaining
     route/collider/guide indexes and shader NodeData (~38 MB) dominate. Use real-device measurements to justify
     further exact packing or geometry deduplication; shader-cache release needs a renderer-supported lifecycle.
     Post-upload attribute release remains unsafe in the pinned three.js; keep GEO/BLOCKS late-reader inputs.
  4. **Remaining boot work** after thirteen passes: boot part 13 ([record](observations/perf-boot-13-2026-11-19.md))
     replaces `laneDistance`'s `segmentGrid` (`tram-infra.js`) with a compact CSR typed-array `flatSegmentGrid`,
     skips unused curvature/tangent work in `makeCurve`/`curvePoint` (`road-network.js`, `tram-infra.js`,
     `street-details.js`, `traffic.js`), switches `roadClearance` to a flat `GUIDE_FLAT` grid, bakes `±1e-9` slack into
     `sx0`/`sx1` and uses typed-array `fill` (`city-config.js`), adds a detail-box `railFastGrid`, single-pass
     `clipHalfPlane` and cached piece bboxes in `cutSlab` (`city-grid.js`), pre-filters roadway candidates and corner
     edges (`pedestrian-routes.js`), shares `outlineEdgeGrid` edge arrays in `outlineRay` (`buildings.js`), and adds
     AABB/squared-distance pre-rejects in `clearStreetTree` (`street-details.js`) (headless Node build 10.35 → 9.68 s
     median / −6.44%, min 10.25 → 9.59 s / −6.48%, 5/5 interleaved pairs faster, `streetDetails` −7.1%,
     `signalHeads` −10.1%, `cityGrid` −11.5%, `blocks` −3.3%, 24/24 output hashes identical, −97.21 MiB retained
     heap, −272 MiB rss). Earlier, boot part 12 ([record](observations/perf-boot-12-2026-11-19.md)) adds
     per-slot x spans to `createPolygonIndex`/`pointInPolyIndexed` (`city-config.js`), switches the street-details curb
     edge grid from 4 m to 32 m cells, rejects crosswalk landings with a cached Chebyshev box and precomputes
     tree-keepout chords (`street-details.js`) (headless Node build 10.64 → 10.25 s median / −3.68%,
     min 10.61 → 10.14 s / −4.41%, 5/5 interleaved pairs faster, `streetDetails` −9.2%, `signalHeads` −2.4%,
     24/24 output hashes identical, +1.89 MiB retained heap, −48 MiB rss). Earlier, boot part 11
     ([record](observations/perf-boot-11-2026-11-16.md)) adds exact
     segment-to-segment `railSegHasSegs` pre-filtering for `laneClear` (`city-grid.js`, `pedestrian-routes.js`), caches
     per-edge curb frames and inlines edge tests in `nearestCurbFrame` (`street-details.js`), skips duplicate
     `clearOfRails` checks in `findOverhead` (`street-details.js`), precomputes Bernstein basis tables in `makeCurve`
     (`road-network.js`), and indexes `TRAM_SURFACE_GRID` (`city-config.js`) with a flat `Int32Array` bucket grid
     (headless Node build 10.42 → 10.04 s median / −3.73%, min 10.37 → 9.98 s / −3.70%, 5/5 interleaved pairs faster,
     `signalHeads` −12.9%, `tramInfra` −30.3%, `cityGrid` −4.5%, 24/24 output hashes identical, +0.06 MiB retained
     heap). Earlier, boot part 10 ([record](observations/perf-boot-10-2026-11-15.md)) precomputes
     `LANE_GUIDE` segment records and adds bbox/squared-distance rejection in `roadClearance`, packs `px`/`pz`
     `Float64Array` vertex coordinates in `createPolygonIndex`/`pointInPolyIndexed` (`city-config.js`), switches
     `createFootprintIndex` to 32 m cells with flag-partitioned `ids` (`road-network.js`), and adds single-cell
     fast paths, hoisted limits and bbox-before-`accept` in `segmentGrid` (`tram-infra.js`) (headless Node build
     10.08 → 9.95 s median / −1.29%, min 10.04 → 9.80 s / −2.37%, 5/5 interleaved pairs faster, `streetDetails` −3.3%,
     `blocks` −4.5%, `railLayout` −8.2%, 24/24 output hashes identical, +3.80 MiB retained heap). Earlier, boot part 9
     ([record](observations/perf-boot-9-2026-11-14.md)) cut 12.05 → 11.62 s median / −3.52% (browser precompile `[init]`
     for passes 8 + 9: 6.77 → 6.59 s at 1× / 44.26 → 41.65 s at 6×; passes 6–7 are not separately revertible now that later commits use `railWithin`). Remaining larger budgets in Node `--cpu-prof` are
     `road-network` footprint index (0.42 s self), `tram-infra` `within` + `nearest` + `add` (0.29 + 0.12 + 0.07 s),
     `pointInPolyIndexed` (0.22 s), `railWithin` (0.22 s), `outlineRay` (0.18 s), `laneClear` (0.17 s),
     `roadClearance` (0.14 s), `makeCurve` + `curvePoint` (0.13 + 0.10 s), `clear` in `pedestrian-routes.js` (0.13 s),
     and `isBlockAt` (0.11 s);
     do not retry 12 m `laneGrid` cells, a whole-city flat `Int32Array` grid for `railWithin`, a flat `Int32Array` grid
     for `landingGrid` (`clearOfCrosswalks`), extra
     `segmentGrid` edge fields (+30.1 MiB heap), duplicated per-bucket `bounds` or a per-bucket union bbox in
     `createFootprintIndex` (the union rejected 1.29 M of 2.34 M single-cell queries but was 0/5 pairs faster), per-edge
     `x`-range branches in `pointInPolyIndexed`, a separate `_mainlineCells` map in `railWithin`, or lower-bound binary
     search in `curvePoint`.
     Workers or deferral would need
     pure layout/buffer boundaries (cityGrid + traffic: 17.64 s upper-bound budget), justified by real-device reports.
     The [worker boundary study](observations/perf-workers-2026-11-12.md) stopped at Stage 1: production remains
     synchronous and there is no `?workers=0` or worker path. The large phases are mostly pure logic, but a worker
     on the current chain can overlap only the next independent branch. Runtime signal heads (5.56 s) model
     2.4–3.2 s net at 6×, not clearly above 3 s; blocks/cityGrid/streetDetails return 50–73/52/15+ MiB measured
     records that the next stage waits for, and a worker's config + geodata alone retain 85 MiB. The scratch
     tram/rail worker regressed even with an unthrottled worker; page CPU throttling does not throttle a dedicated
     worker. Revisit
     workers only with a compact worker-consumable geodata/config projection or baked layouts, pure layout
     modules returning flat typed-array records, and a multi-stage pipeline measured under worker throttling and a
     process-peak budget. The raw cyclic network is not a cloneable boundary.
  5. **Remaining off-screen instances:** masts, local gas lanterns and members of intersecting chunks still dominate;
     use real-device reports to justify a conservative hierarchy/range approach, measuring per-pass CPU and buffer
     uploads. Smaller heavy-mesh cells added 52–232 draws for only 0.7–2.6% extra triangle savings and were rejected.
  6. Tree LOD / draw distance for the high tier (low already has its own profile), only if real devices need it.
  7. **High-altitude panoramic vistas** were the draw peak (Winogrady `wp5`: 2,039 scene draws on High / 1,584 on Low from
     chunk accumulation across 3–8 km of city). Done: a far-block merge for the 1 km static chunks and per-landmark steel/gold
     batching (−34 % high / −44 % low on WebGPU and WebGL2, merge on/off bit-identical,
     [record](observations/perf-vistas-2026-11-15.md)), then whole-crown tree LOD 2 in 400 m far cells with per-instance
     moves (tree scene draws at wp5 616 → 264, scene draws −23 % High / −7 % Low, WebGPU High renders bit-identical, no flight
     hitch, [record](observations/perf-tree-vistas-2026-11-15.md)), then per-bridge section batching and the outskirts
     borough far merge (wp5 Bridges 138 → 90 draws, Outskirts 97 → 41,
     [record](observations/perf-bridges-outskirts-2026-11-16.md)). Left: 600 m tree cells (150 tree draws at wp5 but
     +20 % shadow triangles at Centrum). The tree level sweep is incremental now (about 4.5 k of 118 k trees visited
     per update, 0.50 → 0.05 ms,
     [record](observations/perf-tree-sweep-2026-11-16.md)).
  [Ranked opportunities](observations/perf-older-devices-2026-11-11.md).
- **City-specific buildings and empty land (surveyed 2026-11-25).** Queue, one task at a time, each visual → user
  approval before merge:
  1. **Centre landmarks, one per task:** the queue is empty. Heights from the lidar, as for the existing landmarks;
     recipe in [world](world.md) (landmark pattern).
     Palmiarnia follow-ups: the model shows the exterior before the renovation that began in November 2026 (entrance
     demolished, two rear pavilions and the old chimney removed); rebuild those parts once the works finish
     ([record](observations/palmiarnia-2026-11-27.md)).
     Termy Maltańskie follow-ups: done 2026-11-28 — the entrance forecourt's paved approach now meets the ul. Termalna
     loop pavement flush on the block 612 lawn-bed edge, the four generic villas on the surveyed entrance parking and
     lake beach are reserved out of block 612, and the east and west slide basins are real pale-turquoise pool-water
     pools with visible floors and copings (not the city lake material)
     ([revision record](observations/termy-revision-2026-11-28.md)).
  2. **Landuse for unmapped land:** done 2026-11-30 for the classes OSM tags (allotments, garages, construction,
     meadow/greenfield, farmland; [record](observations/landuse-2026-11-30.md)). Still bare: brownfield (14.7 ha blank),
     quarry, plant nurseries, and the 2,660 ha of blank land (442 ha of it outside every lot) that has no landuse tag.
- Road levels and richer road-priority classification; revisit only with a runtime consumer.
- **Height sources (researched 2026-11-19):** GEOPOZ's LoD2 3D Tiles are the only new machine-readable per-building
  height source for Poznań — 946 public `.b3dm` tiles with `measuredHeight` and ground/highest/lowest roof elevations,
  free with attribution; join by EGiB `E_IDG5` (the batch-table `GOOGLE_URL` sits ~160–170 m south and explains the old
  "position links did not match" failure), re-ground on the local DTM because `measuredHeight` uses minimum terrain,
  and remember the roof geometry is 2020–2021 (the 2026-04-27 layer update is an attribute refresh). There is no
  national LoD2 for Poznań (TERYT 3064, archive 404) and the latest dated elevation sheet remains the 2024-09-17
  LiDAR/NMPT already used, so the rectorate's 16.31 m needs a future post-completion flight or an as-built survey;
  a city-wide LoD2 crawl stays an optional research tool, not a runtime source.
  [Record](observations/height-sources-2026-11-19.md).

## Browser checks still outstanding

The 2026-11-11 headless Chrome pass is recorded in
[observations/browser-checks-2026-11-11.md](observations/browser-checks-2026-11-11.md) and the 2026-11-14 pass in
[observations/browser-checks-2026-11-14.md](observations/browser-checks-2026-11-14.md); coverage transitions and
Ławica draw-call / shadow costs were measured 2026-11-14 in
[observations/perf-transitions-2026-11-14.md](observations/perf-transitions-2026-11-14.md). They covered part or all of
the checks below; each remaining bullet is the part that is still open.

Shop-sign atlas grazing mip bleed was verified and fixed 2026-11-15 on WebGPU and WebGL2, at 20–80 m / 75–85°
in midday and midnight views. An 8 px gutter and isotropic LOD capped at 4 isolate cells while retaining one atlas
and draw; [footprint proof, screenshots and costs](observations/shop-sign-mips-2026-11-15.md). Cell selection, chain
signs and dusk/night spot colours were checked 2026-11-11.

The [2026-11-16 signals/trams/clearance pass](observations/browser-checks-2026-11-16.md) sampled six cantilever
heads, four ordinary span heads and the Górna Wilda head on WebGPU high and WebGL2 low: visible from 13–30 m
behind the queue at 1.2 m eye height; lead-car view not checked. Mast/anchor and stay coverage is partial.
It framed the Rynek Łazarski road-cleared columns, raised 6.1 m tram canopies and elevated railway portals on both
backends; the 2026-11-17 [tram pass](observations/browser-checks-trams-2026-11-17.md) then showed the pantograph on
WebGPU too. Natural WebGPU sequences cover a whole Zawady switch passage, a Kaponiera road-crossing passage and a left
turn without a nearby tram; the 2026-11-17 pass added an occupied-stop admission, a tram passing a stopped car, a left
turn just after clearing a braking tram's path, the Zawady/Ogrody dwells and a Jeżyce reservation, and the 2026-11-19
[Kaponiera left-turn pass](observations/browser-checks-kaponiera-left-turn-2026-11-19.md) framed close left-turn crossings ahead of an approaching tram nose plus per-frame `c.held` / `tramConflictGap` ~1 s forecast-gap yields on both WebGPU high and WebGL2 low. Remaining checks and defects are listed
below. The Główny hall / Garbary ramp track overlaps remain deliberately unchanged, as documented in
[the earlier clearance audit](observations/overhead-clearance-2026-11-14.md#3-document-only-findings-no-code-change).

### Interface and performance

- Confirm the loading-screen credit link hover/focus and external navigation in a real (non-headless) browser; its
  colours, contrast, dark-mode independence and credit layout at 1280 × 720 and 390 × 844 were checked 2026-11-11.

### Geometry, materials and collisions

- Calibrate Collegium Maius hall weather-cover elevations and outer panel specification if a measured section or
  dated refurbishment record becomes available. Its narrow gabled exterior above curved interior glazing is now
  resolved from GUGiK/GEOPOZ imagery (13 × 17 m approximation); 14 m eaves / 3.5 m rise remain model assumptions.
  [Hall-roof evidence, 2026-11-13](observations/kit-roofs-2026-11-13.md#hall-weather-roof-review-2026-11-13).
- Flicker, shimmer and pop-in (2026-12-01 pass, [record](observations/visual-flicker-2026-12-01.md)): four exactly-coplanar
  pairs fixed (the runway concrete / taxiway tarmac tie among them; a big-triangle area pass found no other visible exact tie). Open: (a) landmark interior floors that share a height with another landmark's slab, found by the census at
  y 9.76 m (1042, 471) 38 triangles, y 6.5 m (-1695, 566) 16, y 11.36 m (945, 640) 8, y 6.65 m (-69, 21) 6 and y 9.0–11.8 m along
  x 6–10, z 20–66 (the Rynek block): they are probably inside buildings, so confirm they are visible before moving any; (b) the
  0.22 m park curb under a non-park block's sidewalk at (-7777…-7757, 485…601), only its 10 cm rim can show; (c) the vertical
  (facade / sign / glass) scan was not done, only the landmark doubled-face method of the earlier records; (d)
  instanced meshes (street furniture, balcony stacks) were skipped by the census; (e) balcony LOD pop-in and panel-material shimmer
  were code analysis only, not measured in the browser; scenic cameras were swept on WebGL2 low only, not WebGPU high, and the
  Bałtyk scenic tile has a dark band down its left edge (about 1/8 of the frame) that needs a look.

### Signals, traffic and audio

- **Bus–pedestrian near-contact west of Dworzec (fixed 2026-12-01).** A vehicle longer than (or too fast for) the short link
  before a give-way zebra only tested that zebra with its nose at the line; `zebraBeyond` now decides at the previous junction's
  line and brakes inside its connector. Walker passes < 0.5 m of cars and buses: 587 → 450 over 20 seeds (CI of the per-seed
  difference [−9.65, −4]), overlaps 233 → 134 ([−6.45, −3.4]); 134 overlaps remain from other causes (not diagnosed). The info
  metric km/h Wilda read worse (−1.03, CI [−1.72, −0.39]) while the gated overall speed stayed within noise.
  [Record](observations/bus-yield-2026-12-01.md).
- Rendered demand crossings: 9 of the browser's 26 nodes on WebGPU high and 3 on WebGL2 low checked 2026-11-30 (request →
  amber → red → WALK → flashing → road green at the plan offsets, heads equal to the logic) in
  [that record](observations/browser-checks-2026-11-30.md); the other 17 run the same plan code and are unsampled.
  `tools/audit-demand-crossings.mjs` covers 23 headless nodes, the browser has 26 (four ids with no audit counterpart).
- Św. Marcin green wave and crossing ticks are checked (same record): the corridor is two plans (`160`, `248`), eastbound
  platoons pass both on green, westbound meets 248's red 8.4 s because of the `+12 s` shift (documented trade, revisit only if a
  westbound wave is wanted); ticks match the heads at 1490 of 1490 emissions, 84 ms reaction. Not heard in a real browser.
- Dworzec on WebGL2 low and WebGPU high with natural buses is recorded (same record): the refuge route, signals, left-turn holds,
  waiting walkers and rear clearance behave; the one finding is the near-contact above. An 18 m articulated trailer's sweep is
  the rigid hull of `traffic.js`, not the rendered body.
  [Earlier Dworzec checks](observations/dworzec-2026-10-30.md), [bus population check](observations/bus-population-2026-10-30.md),
  [previous signal coverage and limits](observations/signals-2026-10-30.md).
- **Stop lines versus Table 7.2 (done, awaiting visual approval and merge).** Overhead heads now hang 10.7–15 m past the
  line; side-head stop lines move upstream on links of 17.5 m or more (**variant L17.5**, `SIDE_HEAD_MIN_LINK`; 216 of 954 approaches in the
  audit fixture) ([record](observations/signal-stopline-2026-11-17.md)). Open items:
  (1) every approach has a head (the earlier class-C pair was an audit artifact, fixed); (2) **329 side-head approaches keep a stop line
  closer than 2.0 m to their head** (2.2 m pole rule): 93 miss by under 2 m, 75 by 2–5 m, 87 by 5–10 m, 74 by more; 199 of them are
  10–12 m links (`streetDetails.stopLines.tooShort`): the user decides whether to move those heads instead; (3) traffic, 20 + 20 seeds
  against feff6af, all within noise: holds > 120 s 32 → 37, deadlocks 2 → 3; the base already deadlocks at Rataje@1026,1671 (seed 211)
  and Jeżyce@−2069,−470 (seed 197, kept). **Open deadlock sites under L17.5:** Wilda@−108,1867;−123,1864;−123,1931;−138,1927 (seed 103)
  and Kaponiera@−1136,127 (seed 263), both new; (4) rear-queue and WebGL2 low checks of the new head positions.
- **Balcony clearance around signal spans and raised signal elements (fixed 2026-11-18).**
  `tools/audit-balcony-spans.mjs` tests all 189 runtime heads (30 spans, 84 cantilevers, 74 ground, 1 bridge) and
  4,926 live static boot-time poles/heads against all 19,426 balcony stacks (59,938 slab+railing volumes) in the
  full-collider fixture. **Spans, cantilevers, ground heads and the bridge head are clear at 0.3 m** (nearest span mast
  1.01 m, cantilever mast 3.18 m, ground pole 3.16 m). **One static side pole and its S-1 head at Głogowska
  (junction 3045) clipped a first-floor balcony at block 936, Łazarz** (head gap 0.044 m, pole gap 0.096 m, y overlap
  3.76–3.98 / 3.76–4.30; the real oriented wall is 1.196 m from the pole and the balcony projects 1.0 m). The user
  chose to drop the balcony, not move the signal: `main.js` now calls `streetDetails.pruneBalconies(allBlocks)` after
  the runtime heads exist and before balconies stream. It trims clashing bottom landings and drops a stack for a
  middle clash; citywide it removed **one landing, no stack**, cost **23.1 ms** in the headless boot (3 interleaved
  pairs), and the audit reports **0 rows** at 0.3 m. [Record](observations/balcony-spans-2026-11-18.md).
- Span boot cost: caching per-target anchor clearance reduced median `signalHeads` 2285 → 2162 ms (−5.4%,
  five interleaved pairs) with identical benchmark and runtime-head/anchor hashes. The older +362 ms measurement
  used different runs, so the remaining gap is not directly established. [Performance record](observations/perf-span-boot-2026-11-18.md),
  [signal span audit and browser check](observations/signal-spans-2026-11-17.md).
- Overhead-head checks (done 2026-11-30): all 115 overhead heads of the browser build (the furnished-grid audit counts
  113; the two heads that differ were not identified) were captured from the lead car and a 20 m rear-queue eye on
  WebGPU, with a support view each, and 20 of them again on WebGL2 low; all are visible, no stay or arm touches a
  building, wire or portal. One defect (head 94: its own mast, then the old 4.2 m static pole, hid the head) was fixed
  by `mastOnSightline` and `poleOnSightline` in `findOverhead`; head 94 is now a span head at the 10.7 m minimum.
  Still open: 22 span heads hang 1.5-3.5 m off their lane centre (design tolerance of the span search); head 58's
  span is two close 10 m masts (gallows-like, visible and connected); balconies and leaf-off/wind frames are not
  modelled in the triage.
  [Record](observations/browser-checks-overhead-heads-2026-11-30.md), earlier
  [signal checks](observations/browser-checks-signals-2026-11-17.md),
  [visual coverage](observations/browser-checks-2026-11-16.md) and
  [geometric clearance audit](observations/signal-tram-clearance-2026-11-14.md).
- Overpass balustrade between two crossing streets that lies on a sidewalk refuge island is now dropped when shorter than 12 m
  (parapet-roads pass); the 36 members still inside a `LANE_GUIDE` roadway are classified legit
  ([record](observations/parapet-roads-2026-11-30.md)); structure-end pieces under 12 m went in the parapet-ends pass
  ([record](observations/parapet-ends-2026-11-30.md)).
- **Tram braking follow-up:** The wider room/switch scan reduced cap-level episodes (≤ −8.5 m/s²) from 3.72 to
  2.30 per tram-hour over 20 fresh paired seeds (mean change −1.42, 95% CI [−1.63, −1.21]); it remains possible to
  reach the −9 m/s² floor. Car–tram and tram–tram contacts, holds over 120 s and deadlocks were within noise.
  Scanning committed cars to the comfortable stopping distance cut cap episodes 584 → 452 (2.30 → 1.78 per tram-hour)
  and observed closed-gate crossings 208 → 167, with raw tram–tram pairs 33 → 41 (CI [+0.05, +0.75], phase noise at
  2.39–2.78 m parallel-track pinches and branch corners) and 5 cm tolerant pairs 9 → 15 (CI [−0.05, +0.65], within noise),
  so that scan was accepted.
  The complete continuous overrun audit (`tools/audit-tram-overruns.mjs`) is now built and measured over the 20 default
  fresh seeds (7 districts, 5 min, 20 fps, 254.158 tram-hours; [record](observations/tram-overrun-audit-2026-11-19.md)):
  **0 true red-signal overruns** (vs 110 committed-in-complex clearings), **1 occupied-switch overrun** (`seed 139`,
  Centrum `tram 10` at `(-1467.7, 127.9)`, `0.07 m` foul-entry overshoot during a same-exit merge while braking at
  `−9 m/s²` for `room`; 0 cross-branch, claimed, diamond-crossing or single-track block overruns), and **8,258**
  closed-gate crossings (`6,630` forward / `1,628` behind), of which **507** (`223` forward / `284` behind) are
  non-creep (`speedPre >= 0.3` m/s or `dPost < −0.1` m; the other `7,751` are `< 0.3` m/s IDM equilibrium creeps stopping
  within `0.1` m of the `−0.5` m gate offset, still ≥ 0.4 m before the stop line).
  **Open:** investigate the remaining abrupt braking (156 car-bound cap episodes remain after the comfortable road scan;
  signal caps are red arrivals after the green tail or interior complex heads, not amber: judging amber by the upstream
  gate was measured and rejected), and note the `complexStopGate` quirk (`entry <= entered + 0.2` pulls gates up to
  `0.29 m` behind `u`) plus the `seed 139` same-exit merge foul overshoot if further braking tuning is attempted.
  Correcting the mapped track spacing at the parallel-track pinches also remains an option, though a driving rule that
  holds one tram back from an adjacent track would add holds for no gain.
  [Braking investigation and re-judgement](observations/tram-braking-2026-11-18.md).
- **Canopy follow-up (low priority):** Railway mast openings in mapped platform roofs are accepted; two #1 masts
  outside the source roof ring remain audit hits. #18 (its stored rectangle matches the source ring; track 194 runs
  elevated under a ground-based soffit 2.0–3.1 m above its ballast) and #19 (the minimum rectangle overhangs the skew
  source ring by 133 m², cutting 12.3 m of track 376) were reviewed on 2026-11-19 and **accepted** as flat-world /
  rectangle approximations — a real fix needs elevated platform decks or polygon canopies, not a placement tweak.
  [Follow-up](observations/canopy-clearance-2026-11-17.md#follow-up-2026-11-19-18-elevated-track-and-19-rectangle-overbuild).
- Listen to sirens, bells, tram motors/squeal and the noon show; verify local timing and audible range.

For each fix, record measurements and regression checks in the topic docs or observation records, and state which
browser checks were actually performed. Remove completed tasks from this backlog; retain only unresolved work.
