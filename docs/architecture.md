# Runtime architecture & player control

## Map
- `js/main.js` is the only entry and the only place where systems are wired together. `initApp()` builds everything, owns all HUD DOM
  wiring and runs the loop. Other modules export a class (`ThirdPersonControllerManager`, `CameraSystem`, `CityMapSystem`, ...) or a
  `build*`/`create*` factory that returns an object with `update()` and data such as `colliders` and `footprints`.
- `js/controllers.js` owns the four player entities (`entities.person|car|cyclist|helicopter`), `activeMode`, the merged input
  `keys`, ground height, building collisions and teleport placement. `js/cameras.js` owns the render camera, `CAMERA_PRESETS` and
  the orbit/zoom state. The scenic places (`rynek`, `katedra`, `zamek`, `cytadela`, `malta`, `warta`, `baltyk`, `dworzec`)
  are data in `PLACE_VIEWS`: eye and look points from `LANDMARK_SITES` or measured world coordinates. A place id also
  lives in the `index.html` `data-camera` buttons and, for `8`/`9`/`0`, the `main.js` shortcuts; `tests/cameras.test.cjs`
  checks every eye against the land, water and block data. `js/city-config.js` holds static world data and helpers (`TELEPORT_LOCATIONS`, `SPAWN`, `getLocationLabel`,
  `isTypingInField`, `isLand`, `clampToLand`, ...).

## Module graph and registering a new module
- The project has no build step. The import map in `index.html` maps `three`, `three/webgpu` (same URL, so there is one Three.js
  instance), `three/tsl` and `three/addons/` to one pinned `mrdoob/three.js` dev-branch commit on jsDelivr
  (bump the SHA after a browser check; dev APIs drift between commits). App modules import each other with relative
  `./x.js` specifiers, never with `?v=` queries.
- `js/graphics-quality.js` is a pure-data/pure-function module (no three.js import): the `high`/`low` presets, the
  boot-time selection and the stale `graphics-quality` key cleanup. Tests import it directly.
- New-module registration (`modulepreload` line plus the count in `tests/boot.test.cjs`), module syntax, import stubs and
  the tests that slice `main.js` by text markers (`teleportTo`) are covered in [`testing.md`](testing.md).

## Boot order (inside `initApp`)
1. The quality tier is resolved once, after `renderer.init()`: `?quality=low|high` in the URL wins; otherwise
   `graphics-quality.js` classifies the GPU from the WebGPU `GPUAdapterInfo` and the WebGL unmasked renderer. Weak or
   software GPUs (SwiftShader, llvmpipe, Intel HD/UHD/Iris, old Mali/Adreno, PowerVR, Apple A7–A13), the WebGL2 fallback
   (forced or a silent fallback after `renderer.init()`), `navigator.hardwareConcurrency <= 4` or
   `navigator.deviceMemory <= 4` select low. Strong GPUs (Apple M-series/A14+, recent discrete NVIDIA/AMD/Intel Arc and
   flagship mobile Mali/Adreno/Xclipse) select high and can lift a touch-first tablet out of the touch rule; a
   touch-first device (coarse primary pointer and no fine pointer, so a touch laptop with a mouse stays high) whose GPU
   is unknown stays low. Only that tier's pixel ratio, lighting, render pipeline, shadow casters and populations are
   built; `body[data-quality]` records the choice and `body[data-quality-reason]` the reason (`gpu:apple-m5`,
   `backend:webgl2`, `cpu:4-threads`, `memory:4gb`, `touch:unknown-gpu`, …), which is also logged once. The tier is
   never switched at runtime: the other pass layout would recompile every scene pipeline and freeze for seconds.
   `clearStoredQuality()` removes the retired `graphics-quality` key.
2. City builders, in this order: `buildLandmarks`, `buildCityBlocks`, `buildCityGrid` (with injected building footprints
   and colliders), `buildLandUse` (OSM landuse furniture on blank land: it appends trees to the live park tree list and
   colliders to the grid's prop colliders, so it runs right after the grid), `buildAirport` (the Ławica layer cut out of
   the block raster), `buildCanopies`, `populateLeftoverSlabs`, `buildOutskirts`, `buildBridges`, `buildStreetDetails`,
   `createTrafficSystem`, `buildRoadPaint`, `buildTramInfrastructure`, `createTramSystem`, then
   `trafficSystem.setTrams(tramSystem)`. After
   traffic configures the road network, street details add vehicle heads on existing or newly placed poles,
   after checking the materialised pedestrian routes and before colliders reach the player and the scene is culled;
   `streetDetails.pruneBalconies(allBlocks)` then drops cosmetic balcony landings that would clip those poles, masts,
   arms, stays or heads (`docs/world.md` "Balconies"). The
   order matters because of constructor injection and the live `let` exports below
   ([`world.md`](world.md#build-order-mainjs-initapp-and-why-it-is-fixed)).
3. `ThirdPersonControllerManager(scene, allColliders, { keepOut: tramInfra.railCorridor })`. Saved player state is
   restored right after it is constructed.
4. Then `CameraSystem`, `TouchControls`, `CityAudioSystem`, `setupSceneCulling`, the WebGPU-only instanced-matrix swap, the
   static-matrix freeze (`js/static-matrices.js`, see [rendering.md](rendering.md#static-and-dynamic-transforms)), the
   SSR/post-processing pipeline, `GamepadControls`, UI wiring and `CityMapSystem`.
5. `precompileShaders()`, then one warm-up frame. The loading overlay hides and `audioSystem.ready` is set only after
   `onSubmittedWorkDone`.
- `buildStreetDetails` builds the furnished `roadNetwork` after its last traffic footprint and uses it for street-tree
  clearance. Trees add player colliders only, so the network's inputs are final at this point. `main.js` passes that
  exact object as `createTrafficSystem`'s optional fourth argument. Without it, the factory builds a network from its
  sidewalk/obstacle arguments; existing reduced headless callers retain that fallback. Keep both builders' obstacle
  inputs/order aligned when adding furniture. This avoids a second main-thread network build during browser boot.
- `markInit(label)` logs phase timings once as `[init] ...`. Add a `markInit` call for any new heavy boot phase.
- The [worker boundary study](observations/perf-workers-2026-11-12.md) maps the build's data dependencies and
  measures the candidate payloads. It stopped at Stage 1: no production worker path ships, so this boot order is
  unchanged and there is no worker/fallback switch. A worker result would need explicit serialization: the road
  graph contains cycles, clearance closures and references to the original shared signal plans, and a document
  import map does not resolve bare imports inside a module worker. The worker's 85 MiB config/geodata heap and the
  dependency-chain overlap are why the current seams do not pay.

## Review URL parameters
These switches are for browser checks and real-device measurements; none is persisted:
- `?quality=low|high` overrides the boot-time tier (see Boot order and [rendering.md](rendering.md#quality-tiers)).
- `?backend=webgl` forces the WebGL2 fallback on a WebGPU machine.
- `?carma=1` lets the player's car run pedestrians down above 10 km/h: body pieces and blood decals
  (`js/pedestrian-hits.js`, built only with the switch; see [actors.md](actors.md#carma1-the-players-car-runs-pedestrians-down)).
  Without it `trafficSystem.pedestrianHits` is null and nothing is built or run.
- `?stats=1` shows the opt-in performance panel from `js/perf-stats.js`. It updates twice a second with frame-time
  p50/p95/max over the last 5 s, whole-frame draw calls and triangles from `renderer.info` (auto-reset off, reset once
  per frame), CPU render/simulation/frame time, programs and GPU memory, JS heap, tier and its reason, backend, GPU
  adapter, devicePixelRatio and drawing-buffer size, and boot plus `[init]` times. "Kopiuj raport" copies a plain-text
  report with all of that plus the user agent, `hardwareConcurrency`, `deviceMemory`, URL parameters, and the current
  mode, camera, time preset and positions. The module is imported statically but constructs nothing unless the switch
  is on: with it off `main.js` passes null at the loop hooks and `renderer.info` keeps its automatic reset.

## How modules share state
- Keep `window` free of app globals. Share state in one of three ways:
  1. **Constructor injection from `main.js`.** `controllerManager` goes to the camera, touch, gamepad, map and audio systems.
     `cameraSystem` goes to gamepad and map; the traffic road `network` goes to the map. Reach the player through `controllerManager.getActiveEntity()`, `.activeMode`,
     `.entities` and `.keys`.
  2. **Static imports** from `city-config.js` and the other data modules.
  3. **Mutable exported singletons:**
     - `cityUniforms` in `tsl-materials.js`. `lighting.js` writes it; `controllers.js` and the materials read it, for example
       `uInteriorGlow` drives headlight intensity.
     - Exported `let` bindings that a builder fills in: `sidewalkBlocks`, `pavedPlazaRects`, `parkTreeSites`, ...
       (`city-grid.js`). These stay `undefined` until their builder runs, so read them at
       call time, never at module top level.
     - The test harness snapshots imports as plain values, so tests pass these as stub values.
- The HUD reflects state through body attributes and classes that CSS keys off: `body[data-mode]` (for example, the altitude
  gauge is shown only for the helicopter), `.is-boosting`, `.touch-enabled` and `.hud-minimized`.

## Per-frame order (`renderer.setAnimationLoop` in `main.js`)
The loop runs these in order:
1. `gamepadControls.update`
2. `controllerManager.update`
3. `cameraSystem.update`
4. `signalClock`
5. `tramSystem.update` (camera position, camera, active entity and mode)
6. `trafficSystem.update` (receives the camera position, active entity, mode and camera)
7. a throttled save
8. the building and street-detail updates, `landmarks.update`, then lighting (building LOD and lighting use
   `cameraSystem.currentPos`; landmark animation receives the active lighting preset)
9. `mapSystem.update`
10. `audioSystem.update`
11. `updateSceneCulling` (skipped on the warm-up frame), then `updateDynamicMatrices` for the moving roots (the rest of
    the scene graph is frozen; see [rendering.md](rendering.md#static-and-dynamic-transforms))
12. `renderPipeline.render()`

Why the order matters:
- Trams run before the street traffic: the cars put this frame's trams into their lanes and the player collides with
  the trams where they are drawn. The trams brake for the cars of the frame before.
- `city-clock.js` shares the Ratusz show schedule between landmark animation and audio. Both receive the same
  `elapsed` and lighting preset, so preset changes start the koziołki and their sounds on the same frame. Church
  bells follow a clock starting at the preset's displayed time; the sun remains at the preset's fixed date/time.
- Gamepad input runs first so it applies in the same frame. The camera runs after movement so it follows the final position.
  Traffic runs after the player moves so it collides with the player's new position.
- Traffic consumes and clears `car.lastCollisionSpark`, which `resolveHorizontalCollision` sets.

Timing:
- `dt` is clamped to `[0.001, 0.05]` for the simulation. FPS telemetry uses the raw frame time.
- DOM telemetry (speed, altitude, location signs) updates every 250 ms, not every frame. `topSpeedKmh` must track the speed caps
  in `controllers.js` (km/h = m/s x 3.6); the HUD shows km/h and altitude in metres.

Allocation: hot paths reuse scratch objects (`_desiredPos`, `_buildingContact`, `_nearList`, the single `_collisionEvent`). Keep
per-frame code free of allocations. Collision listeners must copy any event fields they want to keep.

## Input sources and how they merge
- Every source writes its own map inside `ThirdPersonControllerManager`:
  - keyboard: `bindKeyboard`, which tracks pressed codes so that releasing one binding keeps another held key active
  - touch: `setTouchInput`
  - gamepad: `setGamepadInput`
- `_blendInput` combines them into `keys[action]`. If any source holds a digital `true`, the result is `true`; otherwise it is
  the strongest analog value in 0..1. Movement code must therefore treat `keys.x` as a number. Multiply by it (for example
  `maxWalk * this.keys.forward`) rather than assuming a boolean.
- The actions are `forward`, `backward`, `left`, `right`, `up`, `down` and `boost`. To add one, add it to `keys`, to the
  `bindings` table in `bindKeyboard`, and, where relevant, to the touch buttons (`data-touch-action` markup and
  `TouchControls.setMode` visibility) and to the `GamepadControls.update` mapping.
- Some keys are not movement and are handled elsewhere:
  - In `main.js`: `1`-`4` select the mode, `5`-`0` and `V` select the camera, `H`, `N` and `B` (horn).
  - In `controllers.js`: `Z` toggles the taxi's left signal, `X` the right (same key cancels; key repeats and
    Ctrl/Meta/Alt shortcuts are ignored). Indicators are manual only; steering never switches them.
  - In `city-map.js`: `M` and `Esc`.
  - Every keyboard handler must skip events where `isTypingInField(e)` is true, so typing in the map search box doesn't drive
    the player.
- Every source resets on `blur` and `visibilitychange`. Opening the map calls `resetInput()` and disables touch and gamepad
  through `onToggle`.
- In car mode `up` is the handbrake (`controllers.js` `updateCar`): Space / E, the touch up button (labelled "Ręczny";
  it is hidden only for the cyclist) and gamepad A (button 0, as the walker's jump).
- In car mode gamepad D-pad left/right toggle the left/right indicator (buttons 14/15), using the same edge and
  held-button suppression as camera actions. There are no touch HUD indicator buttons.
- `GamepadControls` reads only pads with `mapping === 'standard'`. It suppresses buttons that are already held after a connect,
  a reset or a mode change, so a held button never fires a fresh action. It also checks `this.revision` after each callback,
  because callbacks such as `selectMode` call `reset()` synchronously.
- Pointer drags on the canvas orbit the camera (pinch to zoom, wheel to zoom) in `CameraSystem.bindPointerControls`.
  `userOrbitTimer` delays the automatic re-centre.

## Travel modes
The modes are `person`, `car`, `cyclist` and `helicopter`. Only the active entity runs physics. The exceptions:
- An inactive person keeps walking north and south.
- The helicopter's rotors always spin.
- `poseCharacters` poses the person and cyclist rigs every frame.

Always switch modes through `selectMode()` in `main.js`. It syncs the touch labels, the gamepad reset, the mode buttons,
`body.dataset.mode`, the control hints, and the jump back to the chase camera from scenic cameras. Calling
`controllerManager.setMode` directly does none of this. Boot restore is the only intentional direct use.

Adding a mode, or renaming one, means touching all of these places, because the mode list is duplicated:
- `controllers.js`:
  - `create<Mode>Entity()` returns `{ type, label, mesh, position, heading, speed, cameraTargetOffset, chaseDistance,
    chaseHeight, ... }`
  - `this.entities`
  - the `update()` dispatch
  - the `collisionBody`, `findTeleportPosition` radius and `body` table
  - the per-mode reset branch in `teleportActiveTo`
  - the radius in the `update<Mode>` call to `resolveHorizontalCollision`
  - `getGroundHeight`, if the mode needs special ground
- `main.js`: `controlHints`, `topSpeedKmh`, the `modes` array in `onCycleMode`, and the `Digit` shortcuts.
- `index.html`: a `.mode-btn[data-mode]` button with an icon `<symbol>`. Also `css/style.css` if the mode needs a
  `body[data-mode=...]` rule.
- `touch-controls.js`: the mode whitelist, button visibility and labels in `setMode`.
- `gamepad-controls.js`: the trigger mapping by mode.
- `cameras.js`: the per-`entity.type` offsets in the `chase`, `action` and `pov` presets.
- Other files that branch on `entity.type` or `activeMode`: `traffic.js` (the player's lane footprint; the helicopter is
  ignored), `audio-sources.js`/`audio-synthesis.js` (motor kinds) and `audio-system.js`.
- `tests/controllers.test.cjs`, `tests/touch-controls.test.cjs` and `tests/teleports.test.cjs`.

Physics notes:
- Car and cyclist speed/coasting tuning (`driveSpeed()`, `CAR_DRIVE`/`BICYCLE_DRIVE`) is documented in
  [`actors.md`](actors.md#physics-and-coasting-parameters-player-vehicles-controllersjs).
- Colliders have the shape `{ minX, maxX, minZ, maxZ, minY?, maxY, obb?: { cx, cz, hx, hz, cs, sn } }`, gathered in `main.js`
  from landmarks, blocks, outskirts, bridges, the grid, street furniture and tram infrastructure.
  - They must be static. `nearColliders` buckets them once into 48 m cells, and it writes `_order` and `_seen` onto each
    collider.
  - `minY` matters. Every building part gets its own collider (commit `49b2ef2` removed a blanket block collider that caused
    invisible walls), and raised parts let ground players pass underneath.
  - The car uses an oriented rectangle (SAT); the other modes use circles.
  - Only the helicopter may leave the detail box (`HELI_RANGE`, 6000 m past `CITY_BOUNDS`). Ground modes stay
    `SHORE_MARGIN` 8 m from water: `shorePoint` pushes a body back along `clampToLand`'s 2-D answer, keeping one coordinate
    where it can so the body slides along the shore. Bridge decks never narrow the margin (`isLand`).
  - Ground modes also stay out of the railway corridor: the manager takes `{ keepOut }` as its third constructor argument
    (main.js passes `tramInfra.railCorridor`, a 1 m raster; see `world.md` Mainline railway). `resolveHorizontalCollision`
    ends with `keepOutOfCorridor`: a body that moved in goes back along one axis to its last free spot (`_lastFree`, one
    `{x, z}` per position vector, reused), so it slides along the edge, else all the way, and a car loses 70% of its
    speed. A body with no free spot within 6 m (restored or carried in) moves to the nearest free land on 1 m rings.
    `findTeleportPosition` rejects arrivals inside, so map clicks and restores land outside. The helicopter is exempt,
    and NPC traffic, pedestrians and trams never go through this path.

## Teleports
- Every teleport goes through `teleportTo(x, z, heading)` in `main.js`: the HUD presets, map clicks (`CityMapSystem.onTeleport`)
  and the restore path (which calls `teleportActiveTo` directly).
- `teleportTo` calls, in this order (`tests/teleports.test.cjs` asserts the exact sequence):
  1. `controllerManager.teleportActiveTo`
  2. `touchControls.reset()`
  3. `gamepadControls.reset()`
  4. `cameraSystem.resetForTeleport()`
  5. `selectCamera('chase', true)`
- It then sets `mapSystem.waypoint` to the *returned* safe position, not the requested one.
- `teleportActiveTo` moves only the active entity. `findTeleportPosition` checks the whole footprint against buildings, against
  the other player entities and against the default chase-camera corridor. It searches rings 4–256 m out and returns `null`
  (the player stays put) if nothing is clear. The helicopter keeps its altitude, at least 92 m unless `savedAltitude` is given.
- Adding a preset destination:
  1. Add an entry to `TELEPORT_LOCATIONS` (`city-config.js`, heading 0 = south/+z, π = north).
  2. Add a matching `button[data-teleport=key]` in `#teleport-popover`.
  3. The test requires the keys to match the buttons exactly and the point to lie within a street's width of a road,
     8 m from water (`isLand`) and outside any `blockAt`.

## Persistence (localStorage)
- `player-state` (`main.js`) stores `{ version: 2, activeMode, entities: { [mode]: { x, y, z, heading } } }`.
  - Version 2 is Poznań. A version 1 state holds a Manhattan position and is ignored; the old `nyc-player-state` key is
    removed on load.
  - It is saved every 5 s while the page is visible, on `pagehide` and when the page becomes hidden.
  - On restore, each entity goes through `setMode` + `teleportActiveTo`, so saved players come back at rest and clear of
    obstacles.
  - If you change the shape, bump `version`. Old data is then ignored.
- `sound` (`audio-system.js`) stores `'on'` or `'off'`. The old `nyc-sound` key is read as a fallback and removed on the
  next toggle.
- `graphics-quality` is retired: the toolbar toggle that wrote it is gone. Boot calls `clearStoredQuality()` once (in a
  try/catch, like the other legacy keys) to remove any value left by the previous build. `?quality=low|high` is a
  per-visit URL override and is never written.
- Wrap every storage access in `try { } catch { /* reason */ }`. Storage may be unavailable, and that must never block play.

## HUD, CSS and cache busting
- `css/style.css` is linked as `./css/style.css?v=YYYYMMDD-<slug>` (currently
  `20261113-hud-defects`). When you change `style.css`, bump that query in `index.html` in the same commit;
  GitHub Pages caches it.
- The top-right toolbar carries the time presets, Teleportuj, Mapa (M), sound (N) and the clean-view toggle. Quality is
  fixed at boot and is not a toolbar control: the brand line's `Grafika: … ↻` link (`#quality-link`) reloads the page
  with the other `?quality=` value, and its title/`aria-label` say so in Polish. `main.js` sets that link,
  `body[data-quality]` and `body[data-quality-reason]` (the diagnostics overlay can show the applied preset and its
  reason); the toolbar stays on a single touch row at 390 px and only wraps below 360 px.
- Colours are tokens on `:root`: `--accent`/`--accent-ink` mark whatever is active. The accent is a lighter tint of
  Poznań's brand blue (#234792) so it reads on the dark glass: `--accent` #7ba7f4 (≈ 7.7:1 on the glass) and
  `--accent-ink` #0b1733 (≈ 7.3:1 on the accent). The same blue is the map's GPS route in `city-map.js` (MAP.route);
  `--sign-graphite` (#3b3d3f) and `--sign-blue` (#1f5bb5, the district strip) are the street plate. The in-game brand and
  map title share the `.badge` roundel (PŃ) with `--accent` ink.
- **Poznań city colours and loading screen visual identity**:
  The start (loading) screen uses Poznań's earlier visual identity ([logo manual PDF](https://www.poznan.pl/mim/public/sport/attachments.att?co=show&instance=1017&parent=37249&lang=pl&id=76107):
  "Podstawowe kolory występowania logo to ciemny błękit (100% cyan, 75% magenta), błękit (100%) i biel tła"; 2024 introduced a
  new identity with district colours, [poznan.pl](https://www.poznan.pl/mim/main/nowa-identyfikacja-wizualna,p,77224,77225,77232.html),
  retaining blue here):
  - Ciemny błękit (primary brand blue): Pantone 2747, CMYK `100, 75, 0, 0`, RGB `35, 71, 146`, **`#234792`**.
  - Błękit (Process Blue / accent): Pantone Process Blue, CMYK `100, 0, 0, 0`, RGB `0, 156, 220`, **`#009CDC`**.
  - Biel (white background): **`#FFFFFF`**.
  Contrast of `#234792` on `#ffffff` is **8.79:1** (WCAG AA/AAA). The overlay sets solid `#ffffff`/`#234792` before app boot,
  independent of OS dark mode. The in-game HUD keeps its quiet graphite glass palette; map and data attributions live on
  the loading screen only.
- The location HUD draws each street as a Poznań SIM 2017 plate, the same design as the in-world wall plates:
  `renderLocation(label, district)` in `main.js` runs each OSM name through `plateLabel` (exported by
  `street-details.js`, the one copy of the kind words and the patron given-name list) and fills `.street-sign-kind`
  ("ulica Jana Henryka", "aleje Karola", "rondo"; none for Rynek/Zaułek/Pasaż/Wzgórze names), `.street-sign-name`
  ("Dąbrowskiego") and `.street-sign-district`, the blue bottom strip with `districtAt` of the player (or scenic
  camera) position in capitals; outside every district ring the strip is left out. `getLocationLabel`
  (`city-config.js`) joins the two streets of a crossing with `STREET_JOIN` (" / ", the way Polish addresses write a
  corner) and puts a landmark first with " · "; `renderLocation` splits on the same strings (the map's hover and
  radar text show the label as it is).
  On phones (`max-width: 620px`) and short windows (`max-height: 500px`) the same markup renders as a compact two-line
  plate, 34.7 px tall against 53 px on desktop: the kind sits over the name (8.5 px / 13 px, 3 px vertical padding) as
  on the wall plate, while the district band loses its text and becomes a 4 px `--sign-blue` border along the plate's
  foot. That border, unlike the district span, also shows outside every district ring, where `renderLocation` creates no
  span. Two corner plates stay side by side because the row is capped at `calc(100vw - 2 * var(--edge))` and each name
  ellipsizes inside its plate; `.location-place` and `.location-near` shrink to 9.5 px and 8.5 px. Touch landscape still
  hides `.hud-bottom-left` at `max-height: 500px`, where the stick and speed cluster leave no room.
  Not " & ": OSM names contain it ("Kiss & Ride" by the Dworzec, which once read "Kiss & Ride & Zachodnia").
- Fonts: Inter (UI) and Overpass (plates) from Google Fonts; the css2 API serves their latin-ext subset by `unicode-range`,
  which covers Ą Ć Ę Ł Ń Ó Ś Ź Ż. A replacement family must have latin-ext.
- JS modules carry no version query. The boot test requires plain `./js/x.js` paths so that preloads and imports share one URL.
- UI code uses only safe DOM APIs: `textContent`, `classList`, `replaceChildren` and `createElement`. Never `innerHTML`.
- Popovers are native `[popover]` elements that `main.js` positions from `data-anchor`, `data-align` and `data-side`.
- After a mouse click, `main.js` blurs the button so Space and Enter don't re-press it.
- The map (`city-map.js`) draws up = `GEO.frame.bearingDeg` (0 for Poznań: true north up) in world metres. The compass
  needle and its tooltip (`#map-compass`) are set from that bearing at runtime. It caches static layers (`miniCache`,
  `fullStaticKey`) and must invalidate them when fonts load.
- Layers, bottom up: outskirts land, the core, water (with island holes), parks, blocks, plazas, rail (dashed grey),
  bridges, trams (thin red, above the decks), landmarks. The furthest zoom-out (`minZoom()`) fits the whole city outline
  to the canvas; "fit all" (`#map-view-all`) fits the detail box (`CITY_BOUNDS`).
- Landmark pins on the full map are decluttered by `CityMapSystem.clusterPins`: in `CITY_LANDMARKS` order (the ranking)
  each pin joins the nearest group dot within 14 px, so overlapping dots merge into one ringed dot at the top-ranked pin,
  labelled with a count ("Ratusz +2", "Andersia +2" city-wide), and split as you zoom in (all 25 apart from 1 px/m).
  Hovering a pin (`pinAt`, 9 px) names its landmarks in the hover line; a click still teleports to the point. The radar's
  small blips are not grouped.
- The legend (`#fullmap-legend`, static items in `index.html`) wraps to a second row rather than run under the centred
  status pill, and hides below 1360 px. Its Bridge, Tram and Rail swatches read `--map-bridge`/`--map-tram`/`--map-rail`,
  which the `CityMapSystem` constructor sets from `MAP`, so they follow the palette the map draws with. There is no
  highway layer: Poznań's `GEO.roads` flags no expressway (the `hw` field is always 0), so the wide streets (`w ≥ 15`)
  are the only class drawn at low zoom and ranked first for labels. The radar has no street-name line; the location
  HUD's street plates show where you are.
- Area names are read from `GEO.labels` by `kind`: each kind (suburb, quarter, neighbourhood, water) has its own zoom
  range; water is italic mixed case, the rest spaced caps via `mapCaps`. OSM places only the osiedla of Grunwald and
  Winogrady ("Stary Grunwald", "Stare Winogrady"), so `districtGroupLabels` adds GRUNWALD and WINOGRADY as suburb
  titles at the area-weighted centroid of their osiedla's `GEO.districts` rings (`DISTRICT_GROUPS` in `city-map.js`). `LABEL_ALIAS` (`city-config.js`) holds short
  street names (empty for now). Road names are used as OSM signs them.
- Road labels: `chainRoadPieces` joins same-named OSM pieces end to end (not through forks), then `roadLabelAnchors`
  places about one label per 260 m of arc length where the street runs straight (turns under 0.2 rad) for longer than
  the text. Both run once at load (~18 ms). Street search compares `foldText` keys (lower case, no diacritics, ł → l); `compareNames` (Polish collation) is
  for any alphabetical list, and `formatCount` formats counts with Polish digit grouping.
- The GPS route (`updateRoute`, `drawRoute`) is the shortest path on `trafficSystem.network`, which `main.js` passes in as
  `network`. One-way streets count both ways. The map builds the graph on first use, then runs Dijkstra from the
  waypoint's nearest node once per destination. It re-snaps the player only after 8 m of movement. If either end is more
  than `ROUTE_SNAP` (300 m) from a node, or there is no network, it draws a straight line instead.
