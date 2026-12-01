# Loading-screen attribution links — 2026-12-01

Chrome 158.0.8127.89 ran in a visible macOS window (1280 × 820, content viewport 1280 × 733) on the normal local
app URL. The loading screen ran through initialization and shader compilation with the production HTML, CSS and JS.

The OpenStreetMap link stayed blue and its underline thickened from 1 to 2.5 px when the pointer entered. Keyboard
Tab order began with Slop New York, MIT and OpenStreetMap. Tab gave the OpenStreetMap link the thicker underline.
The global white focus outline blended into the white loading screen, so the credit links now use their brand blue
for the 2 px keyboard focus outline. The visible focus ring distinguishes keyboard focus from hover.

Enter and a pointer click each opened the copyright and licence page in a new tab. Both loads returned HTTP 200
and exposed a null `window.opener`. On returning to the original tab, the overlay finished hiding and the WebGPU
canvas rendered with a clean console in both runs. [OpenStreetMap copyright and licence](https://www.openstreetmap.org/copyright)

All four checks in `tests/boot.test.cjs` passed. The external navigation check covered the OpenStreetMap link.
