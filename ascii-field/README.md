# ASCII Field

A standalone workspace for experimental spatial typography, hosted at https://nullobject.systems/ascii-field/.

Serve the repository root over HTTP to preview. No installation, build, server code, secrets, or environment variables are needed in production. Assets, Three.js, fonts, and their licenses are included alongside the application. Media import and processing stay in each visitor's browser; imported files are not uploaded.

The app supports image/video sampling, generated wave/sphere/torus/lattice surfaces, 12 character palettes, animated two-palette mixing, and written text in overlay or spatial mode. Spatial text preserves script shaping before tiling; Bend follows the source surface, Depth offset adjusts local Z, and Disperse separates fragments. Orbit and fly controls, PNG/video capture, and JSON save/restore are available. JSON retains parameters but references original media separately.

Run `npm test` in this directory for the renderer-independent tests. Requires WebGL 2. Video codecs and recording support depend on the browser. Video capture is silent. This version does not include translation or editable geometry export.
