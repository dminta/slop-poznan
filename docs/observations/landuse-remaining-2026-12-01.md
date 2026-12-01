# Remaining OSM landuse classes on blank block land (2026-12-01)

Follow-up to [landuse-2026-11-30.md](landuse-2026-11-30.md) on branch `vis-landuse` (base `c4c6db8`). Furnishes the remaining usable OSM `landuse` classes from `tools/data/poz_landuse.json` inside the detail box while keeping `LEGACY_LAYOUT_DISTRICTS`, generated building footprints (`footprintsByBlock`, 1,248 blocks, SHA-256 `e3c89d38c1c8b04a73a53c5039b5d1b2671a92cf4b2c25f0dd3822208c1272cf`), generic colliders (51,609), traffic and pedestrian behaviour unchanged.

## 1. Candidate evaluation (after 6.6 m kerb inset, 2 m opening and 400 m² minimum)

| landuse class | OSM elements (city / in detail box) | emitted patches | patch area ha | blank % (sampled) | decision |
| --- | ---: | ---: | ---: | ---: | --- |
| `brownfield` | 24 | 13 | 19.2 | 4–100% (~14.7 ha) | furnished (`brownfield`) |
| `quarry` | 5 / 2 | 2 | 2.9 | 95% (2.8 ha) | furnished (`quarry`) |
| `plant_nursery` | 18 / 10 | 2 | 0.4 | 93–100% (0.4 ha) | furnished (`plant_nursery`) |
| `village_green` | 39 / 31 | 8 | 0.8 | 37–100% (~0.5 ha) | furnished (`village_green`) |
| `orchard` | 18 / 4 | 1 | 0.2 | 95% (0.2 ha) | furnished (`orchard`) |
| `farmyard` | 69 / 2 | 2 | 0.4 | 98–100% (0.4 ha) | furnished (`farmyard`) |
| `flowerbed` | 322 | 0 | 0.0 | — | omitted (all < 400 m² or < 6.6 m inside kerb) |
| `landfill` | 6 | — | 0.1 blank | — | left alone (0.1 ha) |
| `vineyard` | 2 | — | 0.0 blank | — | left alone (0.0 ha) |
| untagged blank land | — | — | 2,659.9 blank (441.9 unlotted) | — | left alone (backlog) |

In `tools/poz-landuse.mjs`, the six new classes sit ahead of `farmland`, `meadow`, `greenfield`, `construction`, `allotments`, `garages` in `CLASSES` overlap priority (only 2,928 m² of `brownfield` overlapped `construction`, where `construction` wins), so every existing patch in the original five classes keeps its exact count and geometry.

## 2. What was built

- **Geodata** (`tools/poz-landuse.mjs`, `GEO.landuse`, 96 KB in the 4,585 KB `js/geodata.js`):
  `allotments` 114 (382.2 ha), `garages` 22 (7.3 ha), `construction` 83 (65.1 ha), `meadow` 165 (224.8 ha), `farmland` 9 (13.3 ha), `brownfield` 13 (19.2 ha), `quarry` 2 (2.9 ha), `plant_nursery` 2 (0.4 ha), `village_green` 8 (0.8 ha), `orchard` 1 (0.2 ha), `farmyard` 2 (0.4 ha) — 421 patches total.
- **Runtime** (`js/landuse.js`, zero new materials, shader programs or prop meshes):
  - **`brownfield`**: weathered earth (`0x6f6759`), 16 m plot-aligned non-overlapping concrete foundation pads and gravel/rubble ground patches at `GROUND_Y + 0.004`, weathered concrete demolition slabs (`slabs`), dull-olive scrub (`scrub`), sparse low remnant fence segments (`0.95 m` tall, 8% of 4.5 m perimeter slots) and self-seeded pioneer trees (`tier: 1`).
  - **`quarry`**: outer rim earth (`0xa89b7e`), 4 m non-overlapping stepped inner gravel bench (`0xc3b799`) and pale excavated sand/limestone pit floor (`0xd8ceb2`) with ±1.5 m organic jitter on the 8.5 m and 18 m inset thresholds at `GROUND_Y + 0.004`, two-tier spoil mounds and stone boulders (`spoil`), sparse low rim barriers (`0.85 m`) and rim-only trees.
  - **`plant_nursery`**: dark nursery soil (`0x594a3a`), ordered 4.2 × 4.4 m rows of polytunnel greenhouses (two-tier pale arch bays with colliders on row 1 of patches > 1,500 m², `polytunnels`) and dark mulch beds with low greenery strips (`nurseryRows`), plus sparse trees.
  - **`village_green`**: park lawn ground (`LandUseLawn`) with sparse shade trees (`20 m` grid, `tier: 1`).
  - **`orchard`**: park lawn ground (`LandUseLawn`) with an ordered `7.5 × 7.5 m` grid of fruit trees (`species: 1`, `tier: 2`, `denseNear: true`).
  - **`farmyard`**: compacted yard earth (`0x87775f`), small timber barn with dark roof (`4.4 × 3.0 m`), hay stack (`farmProps`), sparse low wooden fence (`1.1 m`) and shade trees.

### Runtime counts (`tests/landuse.test.cjs`)

- `patches`: 393 → **421**; `haGround`: 721.6 → **745.6**
- `fencePanels`: 3,047 → **3,142** (+95 low remnant/rim/farm fence panels)
- New prop stats: `slabs` 39, `scrub` 22, `spoil` 62, `polytunnels` 5 (10 boxes), `nurseryRows` 144, `farmProps` 6
- Total `boxes` in `LandUseProps`: 24,488 → **24,866** (**298,392** triangles vs `PROP_PROXY_MAX_TRIS = 300,000`, so `LandUseProps` still bakes into the merged 500 m prop shadow proxy cells with zero extra shadow draws)
- `trees`: 2,616 → **2,641** (+25); `colliders`: 7,903 → **8,092** (plus trunk colliders)

## 3. Tests

`node --test tests/` passes **772 / 772** (including `tests/geodata.test.mjs` offline byte-for-byte rebuild and `tests/landuse.test.cjs` 7/7 checks covering the 11 `GEO.landuse` keys, 4 m kerb margin, park/plaza/landmark/water exclusions, zero overlaps against footprints/colliders/landmarks/canopies/industry/grid props/rails, proxy triangle cap, determinism, and the unchanged footprint digest and generic collider count).

## 4. Browser checks

Verified in headless Chrome (`--headless=new --enable-unsafe-webgpu --use-angle=metal`, 1280 × 720) on both **WebGPU high** (`gpu:apple-m5`, 251 programs, 60 fps, 544–904 draws, 4.85–6.31 M tris) and **WebGL2 low** (`?quality=low&backend=webgl`, ANGLE Metal, 233 programs, 60 fps, 504–532 draws, 3.93–4.87 M tris). **0 console errors and 0 console warnings** on both backends.

- **Brownfield** (Jeżyce `(-2402, -764)` aerial & street level; Warszawskie `(2638, -756)` aerial): weathered earth ground with non-overlapping concrete foundation pads, gravel patches, demolition slabs, low scrub, sparse remnant fence segments and pioneer trees; existing generic buildings and sidewalks stay untouched.
- **Quarry** (Ławica `(-7560, 682)` aerial & `(-7501, 755)` pit-rim street view): organic stepped pale gravel bench and sand/limestone pit floor with two-tier spoil mounds, boulders, rim barrier posts and rim trees cleanly wrapping around adjacent suburban lots.
- **Plant nursery** (Zawady `(1702, -905)` aerial & `(1682, -885)` street view): ordered dark mulch beds, green shrub rows and pale arched polytunnels, keeping clear of the two existing buildings on the block and adjacent tram/roadway edges.
- **Orchard** (Ławica `(-4799, 117)` aerial), **Farmyard** (Warszawskie `(3895, -1202)` aerial) and **Village green** (Rataje `(889, 1722)` aerial): orchard fruit-tree grid on lawn, farmyard dirt yard with timber barn, hay stack and wooden fence, and clean green neighborhood lawn patches.
