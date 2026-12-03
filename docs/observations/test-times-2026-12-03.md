# Per-file test times — 2026-12-03

Each test file was run alone with `nice -n 15 /usr/bin/time -l node --test <file>` (at most two files at once;
`tests/geodata.test.mjs` alone). Wall seconds, user+sys CPU seconds, maximum resident set size / 1024 / 1024 and the
test count come from `/usr/bin/time -l` and the Node test runner summary of a single run per file. Status `pass` means
exit code 0 and `fail 0`. Node 26.14.0 on macOS (darwin).

**The machine was busy (other agents running), so wall times are inflated; CPU seconds are the comparable number.**
The max RSS is the peak of the `node --test` parent process, not of any child processes it spawns.

125 files, 789 tests.

| File | Wall s | CPU s | Max RSS MB | Tests | Status |
| --- | ---: | ---: | ---: | ---: | --- |
| `tests/traffic-flow.test.mjs` | 74.81 | 102.06 | 1666 | 3 | pass |
| `tests/geodata.test.mjs` | 35.75 | 42.80 | 2232 | 1 | pass |
| `tests/demand-crossings.test.mjs` | 24.23 | 38.25 | 1403 | 1 | pass |
| `tests/signal-placement.test.cjs` | 25.21 | 33.99 | 1693 | 8 | pass |
| `tests/opposing-tram-audit.test.mjs` | 19.76 | 29.48 | 1310 | 3 | pass |
| `tests/ped-roadway.test.mjs` | 23.02 | 29.01 | 1815 | 1 | pass |
| `tests/signal-clearance.test.cjs` | 21.41 | 27.65 | 1268 | 4 | pass |
| `tests/rail-trees.test.cjs` | 18.40 | 25.69 | 1551 | 1 | pass |
| `tests/hetmanska-clearance.test.cjs` | 17.74 | 24.77 | 1588 | 4 | pass |
| `tests/pedestrian-route-sinks.test.cjs` | 16.91 | 23.27 | 1163 | 2 | pass |
| `tests/signal-geometry.test.mjs` | 15.67 | 22.38 | 1568 | 3 | pass |
| `tests/canopy-clearance.test.cjs` | 14.35 | 20.43 | 1418 | 4 | pass |
| `tests/landmark-heights.test.cjs` | 13.86 | 19.93 | 1406 | 40 | pass |
| `tests/park-paving.test.cjs` | 10.54 | 19.32 | 1474 | 9 | pass |
| `tests/shelter-clearance.test.cjs` | 13.67 | 19.31 | 1426 | 1 | pass |
| `tests/signal-audit.test.cjs` | 13.46 | 18.66 | 1067 | 1 | pass |
| `tests/tram-bed-surfaces.test.cjs` | 11.25 | 15.22 | 941 | 1 | pass |
| `tests/traffic.test.cjs` | 10.10 | 15.01 | 1351 | 66 | pass |
| `tests/tree-distribution.test.cjs` | 11.16 | 14.80 | 1287 | 2 | pass |
| `tests/industry-colliders.test.cjs` | 10.34 | 14.52 | 1336 | 2 | pass |
| `tests/dworzec-crossings.test.cjs` | 10.51 | 14.11 | 1151 | 1 | pass |
| `tests/park-lamps-trees.test.cjs` | 10.48 | 14.10 | 1189 | 1 | pass |
| `tests/tram-infra.test.cjs` | 10.24 | 13.95 | 933 | 1 | pass |
| `tests/street-tree-colliders.test.cjs` | 9.99 | 13.17 | 1103 | 1 | pass |
| `tests/tree-clearance.test.mjs` | 9.13 | 12.78 | 1064 | 1 | pass |
| `tests/buildings-density.test.cjs` | 9.25 | 12.15 | 1417 | 30 | pass |
| `tests/zebra-visibility.test.cjs` | 8.53 | 12.10 | 1028 | 1 | pass |
| `tests/road-network.test.cjs` | 8.78 | 11.79 | 1074 | 11 | pass |
| `tests/scc-roads.test.cjs` | 8.22 | 11.41 | 869 | 1 | pass |
| `tests/shared-tram-lanes.test.cjs` | 8.36 | 11.13 | 865 | 5 | pass |
| `tests/tram-clearance.test.cjs` | 7.79 | 10.85 | 882 | 6 | pass |
| `tests/shelter-roadway.test.cjs` | 7.42 | 10.42 | 928 | 3 | pass |
| `tests/tram-surface-height.test.cjs` | 7.75 | 10.10 | 930 | 2 | pass |
| `tests/streetlight-curb-clearance.test.cjs` | 8.05 | 10.01 | 864 | 1 | pass |
| `tests/tree-sweep.test.cjs` | 9.37 | 9.76 | 405 | 2 | pass |
| `tests/landuse.test.cjs` | 6.90 | 9.56 | 1009 | 7 | pass |
| `tests/landmarks-piotrowo.test.cjs` | 6.83 | 9.30 | 905 | 8 | pass |
| `tests/trams.test.cjs` | 7.45 | 9.07 | 498 | 36 | pass |
| `tests/pedestrian-inset-lanes.test.cjs` | 7.93 | 8.96 | 570 | 5 | pass |
| `tests/rail-crossings.test.cjs` | 6.00 | 8.54 | 848 | 6 | pass |
| `tests/overhead-clearance.test.cjs` | 7.53 | 8.29 | 560 | 3 | pass |
| `tests/sidewalk-prune.test.cjs` | 4.95 | 7.36 | 796 | 1 | pass |
| `tests/signal-display.test.cjs` | 5.14 | 6.82 | 798 | 2 | pass |
| `tests/underpass-sidewalks.test.cjs` | 4.64 | 6.42 | 764 | 7 | pass |
| `tests/rail-continuity.test.cjs` | 4.48 | 6.19 | 732 | 5 | pass |
| `tests/park-island-clearance.test.cjs` | 4.55 | 6.12 | 638 | 13 | pass |
| `tests/boot-indexes-3.test.cjs` | 5.02 | 5.63 | 543 | 12 | pass |
| `tests/landmarks-historic.test.cjs` | 3.90 | 5.51 | 765 | 10 | pass |
| `tests/facade-ties.test.cjs` | 3.29 | 4.57 | 794 | 4 | pass |
| `tests/visual-flicker-3.test.cjs` | 3.04 | 4.56 | 788 | 8 | pass |
| `tests/track-parapets-crossings.test.cjs` | 3.24 | 4.34 | 575 | 8 | pass |
| `tests/stadium.test.cjs` | 2.87 | 4.17 | 635 | 4 | pass |
| `tests/bridge-parapets.test.cjs` | 2.53 | 3.43 | 592 | 4 | pass |
| `tests/polwiejska-clearance.test.cjs` | 1.90 | 2.96 | 518 | 1 | pass |
| `tests/visual-flicker.test.cjs` | 1.89 | 2.92 | 533 | 4 | pass |
| `tests/controllers.test.cjs` | 1.82 | 2.83 | 504 | 44 | pass |
| `tests/partial-service-road-clearance.test.cjs` | 1.78 | 2.76 | 492 | 2 | pass |
| `tests/median-refuge.test.cjs` | 1.76 | 2.69 | 492 | 1 | pass |
| `tests/teatr-polska-surroundings.test.cjs` | 1.73 | 2.68 | 477 | 1 | pass |
| `tests/boot-indexes.test.cjs` | 2.14 | 2.60 | 415 | 6 | pass |
| `tests/boot-indexes-4.test.cjs` | 2.33 | 2.56 | 392 | 2 | pass |
| `tests/overpass.test.mjs` | 3.70 | 2.36 | 49 | 7 | pass |
| `tests/city-clock.test.cjs` | 1.91 | 2.17 | 399 | 9 | pass |
| `tests/footbridges.test.cjs` | 1.20 | 1.93 | 496 | 5 | pass |
| `tests/predicate-index.test.cjs` | 1.23 | 1.55 | 427 | 4 | pass |
| `tests/trees.test.cjs` | 0.81 | 1.10 | 413 | 5 | pass |
| `tests/tram-overruns.test.mjs` | 0.70 | 1.00 | 410 | 6 | pass |
| `tests/baltyk-disco.test.cjs` | 0.64 | 0.90 | 413 | 5 | pass |
| `tests/cameras.test.cjs` | 0.64 | 0.87 | 397 | 16 | pass |
| `tests/osm-trees.test.cjs` | 0.64 | 0.87 | 396 | 1 | pass |
| `tests/city-map.test.cjs` | 0.64 | 0.85 | 396 | 23 | pass |
| `tests/pedestrian-streets.test.cjs` | 0.63 | 0.85 | 396 | 5 | pass |
| `tests/armii-park-clearance.test.cjs` | 0.62 | 0.83 | 392 | 1 | pass |
| `tests/city-text.test.cjs` | 0.62 | 0.82 | 400 | 6 | pass |
| `tests/male-garbary-clearance.test.cjs` | 0.63 | 0.82 | 390 | 2 | pass |
| `tests/landmarks-dworzec.test.cjs` | 0.62 | 0.81 | 394 | 2 | pass |
| `tests/teleports.test.cjs` | 0.61 | 0.81 | 391 | 3 | pass |
| `tests/pedestrian-route-wiring.test.cjs` | 0.62 | 0.80 | 394 | 1 | pass |
| `tests/signals.test.cjs` | 0.61 | 0.80 | 392 | 8 | pass |
| `tests/road-clearance-grid.test.cjs` | 0.61 | 0.78 | 390 | 1 | pass |
| `tests/srodka-mural.test.cjs` | 0.60 | 0.78 | 390 | 2 | pass |
| `tests/kaponiera-clearance.test.cjs` | 0.60 | 0.77 | 390 | 1 | pass |
| `tests/tram-routes.test.cjs` | 0.32 | 0.39 | 167 | 3 | pass |
| `tests/boot-indexes-5.test.cjs` | 0.31 | 0.36 | 223 | 4 | pass |
| `tests/footprint-index.test.cjs` | 0.31 | 0.33 | 81 | 3 | pass |
| `tests/audio-siren.test.cjs` | 0.30 | 0.30 | 56 | 2 | pass |
| `tests/canopies.test.cjs` | 0.22 | 0.24 | 166 | 3 | pass |
| `tests/outskirts-satellites.test.cjs` | 0.21 | 0.22 | 140 | 6 | pass |
| `tests/lighting.test.cjs` | 0.20 | 0.21 | 138 | 7 | pass |
| `tests/airport.test.cjs` | 0.19 | 0.20 | 134 | 1 | pass |
| `tests/park-bed-clearance.test.cjs` | 0.20 | 0.20 | 133 | 1 | pass |
| `tests/traffic-population.test.cjs` | 0.18 | 0.19 | 59 | 7 | pass |
| `tests/tram-buffers.test.cjs` | 0.18 | 0.19 | 65 | 5 | pass |
| `tests/facade-projection.test.cjs` | 0.17 | 0.18 | 56 | 6 | pass |
| `tests/pedestrian-crowd.test.cjs` | 0.17 | 0.18 | 57 | 3 | pass |
| `tests/pedestrian-route-buildings.test.cjs` | 0.17 | 0.17 | 56 | 9 | pass |
| `tests/perf-stats.test.cjs` | 0.17 | 0.17 | 55 | 5 | pass |
| `tests/tram-sweep.test.cjs` | 0.16 | 0.17 | 57 | 6 | pass |
| `tests/vehicle-models.test.cjs` | 0.17 | 0.17 | 66 | 16 | pass |
| `tests/accept-traffic.test.mjs` | 0.15 | 0.16 | 52 | 9 | pass |
| `tests/opaque-shadows.test.cjs` | 0.16 | 0.16 | 49 | 19 | pass |
| `tests/ped-overlaps.test.cjs` | 0.16 | 0.16 | 52 | 4 | pass |
| `tests/pedestrian-hits.test.cjs` | 0.16 | 0.16 | 55 | 11 | pass |
| `tests/pedestrian-routes.test.cjs` | 0.16 | 0.16 | 53 | 9 | pass |
| `tests/player-signals-gamepad.test.cjs` | 0.16 | 0.16 | 48 | 2 | pass |
| `tests/road-paint.test.cjs` | 0.16 | 0.16 | 59 | 10 | pass |
| `tests/roofs.test.cjs` | 0.16 | 0.16 | 58 | 11 | pass |
| `tests/touch-controls.test.cjs` | 0.15 | 0.16 | 52 | 11 | pass |
| `tests/tram-road-proxies.test.cjs` | 0.16 | 0.16 | 52 | 2 | pass |
| `tests/balcony-clearance.test.cjs` | 0.15 | 0.15 | 49 | 5 | pass |
| `tests/boot.test.cjs` | 0.15 | 0.15 | 66 | 4 | pass |
| `tests/bridge-batching.test.cjs` | 0.15 | 0.15 | 49 | 2 | pass |
| `tests/graphics-quality.test.cjs` | 0.15 | 0.15 | 49 | 11 | pass |
| `tests/rail-corridor-reader.test.cjs` | 0.15 | 0.15 | 46 | 2 | pass |
| `tests/scene-culling.test.cjs` | 0.15 | 0.15 | 51 | 11 | pass |
| `tests/shop-signs.test.cjs` | 0.15 | 0.15 | 48 | 2 | pass |
| `tests/static-matrices.test.cjs` | 0.15 | 0.15 | 47 | 3 | pass |
| `tests/street-tree-clearance.test.mjs` | 0.15 | 0.15 | 50 | 2 | pass |
| `tests/traffic-bends.test.cjs` | 0.15 | 0.15 | 49 | 2 | pass |
| `tests/traffic-performance.test.cjs` | 0.15 | 0.15 | 51 | 7 | pass |
| `tests/traffic-regressions.test.cjs` | 0.15 | 0.15 | 50 | 5 | pass |
| `tests/tram-follower.test.cjs` | 0.15 | 0.15 | 46 | 3 | pass |
| `tests/tram-pair-penetration.test.mjs` | 0.15 | 0.15 | 47 | 6 | pass |
| `tests/vehicle-lights.test.cjs` | 0.15 | 0.15 | 48 | 7 | pass |
| `tests/traffic-network-reuse.test.cjs` | 0.14 | 0.14 | 47 | 1 | pass |

- Total CPU: 905.55 s.
- Total wall if the files were run one after another: 667.63 s.
- Top 10 files: 376.97 s CPU, 41.6 % of the total.
