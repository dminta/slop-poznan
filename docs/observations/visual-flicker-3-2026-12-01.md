# Visual flicker round 3 — water, batches, landuse, landmarks, bridges and shimmer

2026-12-01 · branch `vis-flicker-3` (base `c4c6db8`).

Follow-up sweep covering the scene categories left outside [round 1](visual-flicker-2026-12-01.md) and [round 2](visual-flicker-2-2026-12-01.md): water and transparent surfaces, smaller non-instanced `CityGrid` batches and markings, `LandUse`, `Bridges` / `TramInfrastructure` / `Landmarks` seams and cross-root overlaps, and surface shimmer under camera motion.

## Method and scope

1. **Static geometry census**: Exported 13,746,085 triangles across 4,029 meshes and 182 materials from all non-tree static scene roots (`ShadowProxy` and `FAR_CELL` coarse duplicates excluded) and scanned every spatial overlap in three buckets:
   - Horizontal (`3,703,764` triangles pre-fix)
   - Vertical (`6,231,252` triangles pre-fix / `6,231,428` post-fix)
   - Sloped (`1,117,433` triangles)
2. **Browser reproduction and verification**: Headless Chrome (`1280x720`, `--use-angle=metal`, paused simulation) on both WebGPU high (`?census=1`) and WebGL2 low (`?census=1&quality=low&backend=webgl`) with console errors/warnings monitored (`0` errors and `0` warnings across both backends).
   - **Z-fighting metric**: 3-step `4 mm` lateral camera nudges; pixels with channel delta `> 12/255` across every pixel inside a 5x5 neighborhood (`flips`) to isolate hard surface flips from single-pixel rasterization edges (`rawFlips`).
   - **Shimmer metric**: `20 mm` lateral camera nudges; comparing mean pixel delta (`fullMean`) against 2x2 box-downsampled mean delta (`boxMean`) and their ratio.

## Fixed defects (8)

All eight confirmed coplanar or overlapping defects were resolved by separating faces cleanly in geometry (`>= 10 mm` apart except strata separated `5–10 mm`) with zero added draw calls or shader programs, and re-verified by post-fix census (`0` pairs remaining for every fixed group) plus browser captures on both backends.

| # | Defect & cause | Change | Census ties (before -> after) | WebGPU high flips (before -> after) | WebGL2 low flips (before -> after) |
| --- | --- | --- | --- | --- | --- |
| 1 | Park & plaza lamppost pools (`poolInst`) clipped `BED_Y = 0.41 m` planter beds in plazas | `js/city-grid.js`: clamped `poolInst` minimum height to `BED_Y + 0.02` (`0.43 m`) | `5,853.98 m²`, `385` pairs -> `0` | `813,252` (raw `882,892`, camera `y=6`) -> `1` (`2,731 -> 1` in midnight close-up at `y=4` with HUD transitions disabled) | `782,621` -> `0` |
| 2 | Transparent `BusLaneMarkings` `BUS` letters overlapped at stroke corners, double-blending corners | `js/road-paint.js` (`buildBusMarkings`): decomposed `B` (5), `U` (3), `S` (5) into 13 disjoint rectangles | `56.87 m²`, `4,712` pairs -> `0` | `0` hard flips; corner hot-spots eliminated visually | `0` hard flips; clean corners |
| 3 | `LandUseGround` shared `0.262 m` height across classes & fought `LandUseLawn` (`LandUseLawn x LandUseGround`) | `js/landuse.js`: split into `FARMLAND_Y = 0.257`, `GROUND_Y = 0.262`, `GARAGE_Y = 0.270`, `CONSTRUCTION_Y = 0.272` + updated prop boxes/colliders | `31.30 m²` exposed / `75.79 m²` total -> `0` | `22,929 -> 2,112` (remaining flips at `landuse-3-2` are tree-shadow edges on hoarding) | `24,580 -> 0` |
| 4 | Mainline railway river bridge `endWallM` slab top (`y = 0`) overlapped bridge/embankment strata | `js/tram-infra.js`: lowered `endWallM` center `-0.175 -> -0.185` so slab top matches `-0.01 m` `DECK_Y` | `476.85 m²`, `61` pairs -> `0` | `29` post-fix (`rail-endwall-502` edge rasterization) | `15` post-fix |
| 5 | `AND2` crown `M.facade.glassBlue` core reached `116.0 m`, tying the `M.steel` roof cap | `js/landmarks-towers.js`: shortened crown glazing height `8.8 -> 8.75` (`115.95 m` top, `5 cm` clearance) | `2,066.09 m²` -> `0` | `111,773 -> 49` | `17,250 -> 48` |
| 6 | `Bałtyk` overhanging `M.facade.glassDark` boxes started at soffit bottom `y0`, overlapping `0.6 m` `M.darkMetal` bands | `js/landmarks-towers.js` (`buildBaltyk`): offset `glassY0 = bottom > 0 ? y0 + 0.6 : y0` | `209.64 m²` vert + `184.48 m²` underside -> `0` / `0` | Soffit-to-glass edge clean in `baltyk-band-crop` (`7,359` full-frame flips at `baltyk-vert-2` come from foreground trees & glare) | Clean in `baltyk-band-crop` |
| 7 | `Zamek Królewski` main block `pitchedRoof` (`19.8 m`) was flush with north gable outer face (`-20.5 m`) | `js/landmarks-heritage.js`: shortened `pitchedRoof` length `19.8 -> 19.5` (`15 cm` inside `-20.5 m` gable) | `106.39 m²` -> `0` | `29,141 -> 137` | `48,094 -> 134` |
| 8 | `Domki Budnicze` `pitchedRoof` was flush with gable parapets on both roof slopes and depth ends | `js/landmarks-rynek.js` (`buildArcadedHouseRow`): trimmed roof length `depth - 0.48`, height `gh - 0.03`, parapet `3 cm` proud | `~38 m²` sloped + vert -> `0` | `7,335 -> 255` (`lm-rynek-9`), `3,010 -> 93` (`lm-rynek-slope`) | `8,252 -> 199` (`lm-rynek-9`), `2,856 -> 108` (`lm-rynek-slope`) |

## Shimmer and moiré in motion (`20 mm` steps)

Baseline capture across fine repeating patterns showed clean filtered ratios (`1.00–2.07`):

- `shimmer-tram-rails`: WebGPU high `fullMean 6.17`, `boxMean 3.19`, ratio `2.07`; WebGL2 low `4.77 / 3.06`, ratio `1.62`.
- `shimmer-bridge-rail`: WebGPU high `6.19 / 4.65`, ratio `1.33`; WebGL2 low `2.53 / 1.94`, ratio `1.34`.
- `shimmer-road-markings`: WebGPU high `8.32 / 5.83`, ratio `1.61`; WebGL2 low `10.77 / 8.38`, ratio `1.38`.
- `shimmer-facades`: WebGPU high `6.86 / 3.66`, ratio `2.04`; WebGL2 low `6.76 / 4.69`, ratio `1.44`.
- `shimmer-rail-fence`: WebGPU high `0.16 / 0.13`, ratio `1.29`; WebGL2 low `0.14 / 0.14`, ratio `1.00`.

To dampen distant sub-pixel metallic specular sparkle on curved tram rails (`rails-grazing-sun`), `js/tram-infra.js` now widens `railMat.roughnessNode` using `fwidth(positionWorld.xz)` (`mix(float(0.32), float(0.78), smoothstep(0.03, 0.12, max(abs(railFw.x), abs(railFw.y))))`). In golden-hour grazing sunlight over Święty Marcin curved tracks, `rails-grazing-sun` dropped from `fullMean 7.88` to `6.62` (ratio `1.31`) on WebGPU high, and rendered at `fullMean 5.87` (ratio `1.23`) on WebGL2 low, using `max(abs(x), abs(y))` for compatibility with headless `three/tsl` stubs.

## Verified clean / non-defects left untouched

- **Water surfaces**: Warta (`y = -3.0`), Outskirts banks/filler/land (`-0.3` / `-0.02`), and Termy `PoolWater` (`y = 0.48`) have zero coplanar geometric ties (`poolwater-termy`: `59` pre-fix / `57` post-fix WebGPU high and `35 -> 43` WebGL2 low edge flips; `water-warta`: animated surface ripples/SSR only).
- **Bridge undersides**: `Bridges` census underside groups (`Most Lecha`, `Most Świętego Rocha`, `Most Królowej Jadwigi` at `y = -0.01`) pit single-sided upward `mats.road` (back-face culled from below) against downward `mats.deck`; confirmed solid from below (`bridge-lecha-under`, `bridge-rocha-under`).
- **`CityGrid` vertical boundaries**: Curb/walk/plaza adjacent `roadCut` vertical skirts produced `0` flips (`raw=0`) in targeted inspection (`citygrid-roadcut-vert`).
- **`BaltykDisco` vertical stack**: `BaltykDiscoDayWall` is toggled invisible whenever `BaltykDiscoRoom` / `BaltykDiscoPane` become visible (`lm-baltyk-disco-night`: `126` WebGPU high, `278` WebGL2 low edge flips).
- **Remaining landmarks & sloped candidate**: `Kaponiera` (`19 m`), `Stary Dworzec` (`18 m`), `Zamek Cesarski`, `Piotrowo`, `Katedra` (`39 m`), `Ostrów Tumski` (`14 m`), `Ratusz`, and `Collegium Minus` all stayed `<= 967` edge/tree flips without coplanar surface flicker. The single remaining sloped census pair (`23.98 m²`, `3` pairs, `0.366 mm` gap near `(-992.94, 22.17, 104.51)`) exceeds the `0.2 mm` reversed-depth separation threshold and showed no surface fighting visually (`lm-992-slope`).

## Regression tests

`tests/visual-flicker-3.test.cjs` locks down all eight fixes plus `railMat`'s `fwidth` anti-shimmer roughness node.
