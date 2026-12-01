# Overhead signal visibility from the lead car, 2026-12-01

On `de5f564`, the lit aspect was visible in all 72 sampled frames. The eight approaches previously flagged for foliage and the facade-corner approach were identified by road edge, then matched to the live overhead head. The IDs below are the head numbers in the [original survey](browser-checks-overhead-heads-2026-11-30.md).

| Heads | Road edges, respectively | View from the lead car |
| --- | --- | --- |
| 0, 40, 60 | 3752, 1949, 9034 | Leaves frame the housing. The lit lenses remain distinct against the crowns or sky. |
| 34, 41, 95, 110 | 6495, 8029, 6643, 10830 | The crowns sit below or beside the head. |
| 52 | 4882 | The strongest backlight in the sample. The amber lens reads against the bright crown on High. Red, red+amber and green read in the Low frames. |
| 113 | 12604 | The nearby building corner remains below the lens. |

Headless Chrome rendered the default golden-hour scene at 1280 × 720, DPR 1, on WebGPU High and WebGL2 Low. The eye was 1.2 m high, on the nearest lane centre, 1 m behind the stop line. The camera faced the head at 50° vertical FOV. Traffic and trams were hidden to isolate static obstructions and animated foliage. The browser advanced normally between captures. Four 180 × 170 pixel crops per head and backend span about 0.8 simulation seconds on High and 6.2 seconds on Low. The page reported zero console warnings, errors or exceptions during both runs.

Coverage is limited to the captured instants and the leaf-on scene. The sample does not establish visibility in every wind phase, in leaf-off conditions or for other approach positions.
