# Demand-crossing road heads on WebGL2 — 2026-12-04

WebGL2 (`?backend=webgl&stats=1`) check of all 26 demand-crossing nodes from `tools/audit-demand-crossings.mjs --json`, repeating the one-road-head sightline from [demand-crossings-2026-12-01.md](demand-crossings-2026-12-01.md) with no game code changes.

## Summary & counts

- **Nodes sampled**: 26 / 26 (`label verified: Y` 26/26, `head visible: Y` 26/26, `N` 0, `occluded` 0).
- **WebGL2 vs WebGPU regressions**: **0** — every node's lit red road head is visible on WebGL2.
- **Console errors / warnings**: 0 JS, shader, or WebGL2 errors/warnings; 1 initial-page `404` on `/favicon.ico`.
- **Not captured**: none (all 26 captured in `.agent-task/shots/`). Scope limit: static forced `road red / WALK` state (`[3, 3, 1, 1]`) and one road-head sightline per node under the default `Złota godzina` preset; pedestrian-head-only views and full phase sequences were not repeated here.

## Method & stats

Served the unmodified worktree with `python3 -m http.server` and drove headless Chrome (`--headless=new --use-angle=metal`, `1280×720`, DPR 1) via CDP. Seeded `localStorage` `player-state` (version 2, `person` mode) at the first sightline, loaded `?backend=webgl&stats=1` (`body[data-quality="low"]`, `body[data-quality-reason="backend:webgl2"]`, `ANGLE (Apple, ANGLE Metal Renderer: Apple M5 Pro)`), and used an in-memory CDP `Fetch` hook on `js/street-details.js` and `js/main.js` (no disk edits) to read `vehicleHeadSites`/`signalState`, pin the camera 20 m along each head's facing direction (2 m lateral offset, 1.3 m eye height), and hold `plan.start = elapsed - 6` (`[3, 3, 1, 1]`). After teleporting and waiting 750 ms per node, `#hud-location` and `.perf-stats` were read from the DOM and each PNG was visually inspected.

Sampled `?stats=1` readings (`Programy 235 · 5 RT` across all):
- Node `139`: `498` draws, `3.94 M` tris, `60 fps`
- Node `1015`: `1017` draws, `7.78 M` tris, `60 fps`
- Node `2654`: `922` draws, `6.02 M` tris, `60 fps`
- Node `3457`: `617` draws, `4.68 M` tris, `60 fps`
- Node `7261`: `1128` draws, `8.98 M` tris, `60 fps`

## 26 demand-crossing nodes

| Node | Label verified | Head visible | Note |
|---|---|---|---|
| 139 | Y | Y | Rondo Rataje / Rataje; red road head centred, walker crossing |
| 194 | Y | Y | Wiadukt Ryszarda Ganowicza / Sołacz; red road head centred |
| 569 | Y | Y | Krańcowa / Główna; red road head centred |
| 1015 | Y | Y | Krzysztofa Arciszewskiego / Górczyn; red road head centred |
| 1566 | Y | Y | Osiedle Czecha / Piaśnicka / Chartowo; red road head + overhead heads visible |
| 1617 | Y | Y | Bobrzańska / Żegrze; red road head centred |
| 1629 | Y | Y | Ludwika Zamenhofa / Krucza / Rataje; red road head visible beside tram |
| 1667 | Y | Y | Księcia Mieszka I / Nowe Winogrady Południe; two red road heads visible |
| 1831 | Y | Y | Serbska / Stare Winogrady; red road head centred |
| 2310 | Y | Y | Bałtycka / Główna; two red road heads visible |
| 2420 | Y | Y | Wilczak / Stare Winogrady; two red road heads visible |
| 2654 | Y | Y | Mostowa / Stare Miasto; red road head centred |
| 2739 | Y | Y | Serbska / Stare Winogrady; red road head centred |
| 3171 | Y | Y | Droga Dębińska / Wilda; red road head centred + green WALK head right |
| 3179 | Y | Y | Kazimierza Pułaskiego (DOM: Stare Miasto at 20 m sightline); red head centred |
| 3292 | Y | Y | Stanisława Matyi / Wilda; red road head centred |
| 3303 | Y | Y | Podwale / Zawady / Ostrów Tumski-Śródka-Zawady-Komandoria; overhead red head |
| 3457 | Y | Y | Ojca Mariana Żelazka / Wilda; red road head centred |
| 4178 | Y | Y | Warszawska / Mogileńska / Warszawskie-Pomet-Maltańskie; red head before tram |
| 5123 | Y | Y | Brneńska / Milczańska / Rataje; red road head centred |
| 5311 | Y | Y | Gdyńska (at Chemiczna) / Główna; red road head centred |
| 5350 | Y | Y | Bałtycka / Główna; red road head centred |
| 5478 | Y | Y | Lechicka / Naramowice; red road head centred |
| 7047 | Y | Y | Wichrowa / Jana Henryka Dąbrowskiego / Krzyżowniki-Smochowice; red head centred |
| 7261 | Y | Y | Słupska / Jana Henryka Dąbrowskiego / Krzyżowniki-Smochowice; red head centred |
| 7575 | Y | Y | Policka / Michaliny Stefanowskiej / Ławica; red road head centred |
