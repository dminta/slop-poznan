# Palmiarnia night glazing — 2026-11-30

The 302 translucent greenhouse panes (`M.greenhouseGlass`) shared `M.glassLit`'s warm emissive and read at night as one
orange lantern ([model record](palmiarnia-2026-11-27.md)). They now read as mostly dark glass with faint cool light.

## What changed

- `createLitWindowMaterial` (`js/tsl-materials.js`) takes a `greenhouse: true` option (stripped before the material
  parameters); `M.greenhouseGlass` (`js/landmark-kit.js`) sets it. `M.glassLit` (no opts, cached) keeps its warm
  emissive line byte for byte; the entrance vestibule doors/windows and the 7 kontynentów cafe use `M.glassLit` and stay warm.
- Greenhouse emissive = pale green-white `0xb4dccb` × the existing per-pane `lit` and `dimmer` hashes × the night
  smoothstep × gain `0.07`; one pane in ten (a second fract of the pane hash, deterministic per pane seed) is a
  slightly brighter bay in `0xc8e6d6` (the glass green) at gain `0.19` (fix round 1: first `0xe2efe6` at `0.32`, which
  read as flat white slabs). Warm windows use ~0.85 × night·0.95: the ordinary panes are ~1/12 of that.
- Day: the term is `night`-only, so it is exactly 0 by day (uInteriorGlow 0.24, smoothstep 0.6–1.15 is 0). The old
  warm term had a tiny day residue (`glow × 0.1 × 0.85` ≈ 0.02 linear); that is gone, imperceptible on 0.44-opacity glass.
- Programs/draws: no new draw calls (same meshes). The material was already a separate instance, and its emissive graph
  now differs from `M.glassLit`'s: no extra draws, at most +1 shader program (already its own transparent pipeline).

## Checks

- Tests: `tests/landmarks-historic.test.cjs` pins the greenhouse branch (cool colours, night-only, gains ≤ 0.1 / bay
  ≤ 1.0), the unchanged warm `M.glassLit` line and the kit opt-in. `node --test tests/`: 748 pass, 0 fail.
- Browser (headless Chrome, WebGPU high; midnight also WebGL2 low): 0 console errors/warnings/exceptions in all runs.
- Views: midnight street view from ul. Matejki before: every pane a flat orange block; after: dark glass with moonlit
  roof sheen, one dim grey-green bay, vestibule windows still warm. Midnight drone over Park Wilsona: glasshouse a dark
  teal-grey silhouette with a couple of faint bays, no orange halo, no bloom bleed. Dusk: glass reads cool and
  translucent with palms visible inside, warm vestibule. Midday: unchanged. WebGL2 low midnight matches WebGPU.
