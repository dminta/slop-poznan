# Slop Poznań

A no-build three.js Poznań simulation (WebGPURenderer + TSL). `index.html` loads native ES modules from `js/`; three.js is
a pinned `mrdoob/three.js` dev-branch commit from jsDelivr via the import map; bump the SHA in `index.html` only after
a browser check. Served as static files at https://slop-poznan.dominikminta.com/ from github.com/dminta/slop-poznan.

The Poznań port is implemented, with remaining fixes and optional features in `docs/backlog.md`. The original
decisions and measurements are preserved in `docs/archive/poznan-plan.md`. Legacy localStorage keys are intentional
migration paths; check `docs/architecture.md` before changing them.

## Commands
- Tests: run the affected test files during iteration, e.g. `node --test tests/cameras.test.cjs`. For a full suite use
  `node --test --test-concurrency=2 "tests/**/*.test.{cjs,mjs}"` to limit concurrent test files; it includes the expensive
  geodata rebuild and traffic and pedestrian audits. Node 22.12+. See `docs/testing.md` for choosing checks.
- Traffic or pedestrian-behaviour changes: judge them with `node tools/accept-traffic.mjs --base <ref>` (20 fresh seeds, paired
  CIs; `docs/testing.md` "Accepting traffic changes"), never on the eight historical seeds alone.
- Serve: `python3 -m http.server 8000` from the repo root, then open `http://localhost:8000/` in a WebGPU browser (needs network
  for three.js).
- Rendered appearance and audible behavior require browser checks; headless tests cover only their math and schedules.
  Watch the console while verifying shaders, lighting, culling and audio.

## Repo-wide rules
- **New `js/*.js` module**: add `<link rel="modulepreload" href="./js/<name>.js" />` to `index.html` (after the import map,
  before the stylesheet) and bump the preload count in `tests/boot.test.cjs` in the same commit.
- **Module syntax** in `js/`: column-0 `import * as X from '...';` / `import { a } from '...';` and a single `export { ... };`
  list at the end of the file (or `export const|function|class`). The vm test harness rejects other forms (default imports
  and exports, side-effect imports, `import.meta`, top-level `await`); details in `docs/testing.md`.
- **Source-sliced tests**: some tests cut functions out of `traffic.js`, `main.js` and `tsl-materials.js` by exact text and
  indentation. When you rename, re-indent or add free variables there, update the test markers and stubs in the same change.
- **`js/geodata.js` is generated**: change `tools/` or `tools/data/` and rebuild (`docs/geodata.md`).
- **CSS**: when `css/style.css` changes, bump its `?v=YYYYMMDD-<slug>` query in `index.html`.
- **UI text** is Polish (diacritics kept: Św. Marcin, Łazarz; brand names and landmark proper names stay untranslated); units are metric (km/h, m).
- **Shared state** flows through constructor injection from `main.js`, static imports and exported singletons
  (`cityUniforms`); keep `window` free of app globals.
- **Hot paths** (per-frame code) reuse scratch objects and fixed pools; lights and instanced meshes are created at build time
  and toggled at runtime.

## Style
- 2-space indent, single quotes, semicolons, no trailing commas; comments wrap near 120 columns and explain *why*, often with
  measured numbers. SI units; heading 0 faces +z (south).
- `PascalCase` classes, `camelCase` functions, `UPPER_SNAKE` constants and data tables, `_` prefix for private/scratch/cached
  fields; `build*` for scene builders, `create*` for factories and materials. UI writes DOM through `textContent` /
  `createElement` / `replaceChildren`.
- Commits: one imperative, sentence-case subject, no prefix, no trailing period, usually no body
  (e.g. "Fix invisible walls around buildings and corner collisions").

## Docs
- `docs/architecture.md` — read before changing `index.html`, `main.js` boot or the game loop, travel modes, input
  (keyboard/touch/gamepad), cameras, teleports, persistence, the map UI or HUD/CSS.
- `docs/rendering.md` — read before touching TSL materials, lighting or time of day, post-processing/SSR, scene culling,
  instanced meshes or the WebGPU/WebGL2 renderer setup.
- `docs/world.md` — read before changing city-grid, outskirts, bridges, buildings, balconies, landmarks, street details,
  trees, the road network or road paint, or adding props, landmarks or colliders.
- `docs/geodata.md` — read before touching `tools/`, `tools/data/`, `js/geodata.js` or the world coordinate frame.
- `docs/actors.md` — read before changing traffic, pedestrians, vehicle/person models, vehicle lights, spawning, player–traffic
  collisions or car/bicycle coasting.
- `docs/audio.md` — read before changing `js/audio-*.js`, adding a sound, or renaming fields on cars, peds, controller entities
  or `streetDetails.audioSignals` (audio reads them directly and breaks silently).
- `docs/testing.md` — read before writing or debugging tests, or running the pedestrian benchmark.
- `docs/backlog.md` — read before choosing remaining work or revisiting an omitted feature; includes browser checks
  and decisions still awaiting the user. Historical port decisions are in `docs/archive/poznan-plan.md`.
