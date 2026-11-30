# Tools collection

Independent collection at https://nullobject.systems/tools/. It links to the existing ASCII Field application at /ascii-field/ and contains editable Vanta Birds, Waves, and Fog workspaces. Each effect has a direct URL such as /tools/?effect=birds.

This collection is separate from the film, multi-channel installation, and fictional company. Keep it off the homepage, film navigation, program records, and film sitemap. Shared domain hosting does not imply affiliation. Do not add company branding or a company-home link. The collection requests no search indexing; it is accessible to anyone with its address and has no authentication.

## Use

Select an effect, adjust parameters, pause/play, restart, or reset. Color and flock-geometry changes restart Birds; other parameters update live. Reduced-motion preferences start effects paused. Parameters are retained while switching effects within the current workspace, but are not saved after reload.

The side pointer pad sits above the effect parameters. Side pad is the default: only that pad and its X/Y sliders steer the effect, and the last position holds after the pointer leaves. Arrow keys move the pad point; Home and Center recenter it. On canvas is an optional direct mode. Native Vanta global mouse/touch listeners are disabled so movement over other controls cannot steer the artwork. Fog has a custom view offset driven by the same normalized pad coordinates. The pad remains active during recording.

Preview detail supports 1×, 2×, and 3× pixel density, with 2× as the default. The renderer and Fog resolution/mouse uniforms use consistent physical pixel dimensions. A device-aware 4096-pixel cap limits buffer sizes. Preview size changes do not restart the effect.

Save PNG and Record video use either preview resolution or a fixed long edge of 1920 or 3840 pixels, preserving the current viewport aspect ratio. Both axes are even for video encoders. The output size is held through recording even if the window changes size; preview resolution is restored afterwards. Export is a fresh render at the selected resolution, not an enlargement of an already captured image. The cursor and interface are excluded.

Video captures up to 30 seconds at a requested 30 or 60 fps; Stop recording saves sooner. Requested bitrates are 24 Mbps for smaller output and 60 Mbps for output with a long edge of 3000 pixels or more. Browser encoders may choose different bitrates, and actual frame delivery depends on the device. Keep the tab active while recording. No source media, captured frames, or settings are uploaded.

## Deployment

Static HTML, CSS, JavaScript, and bundled assets; no build required. Serve the repository root over HTTP. Deploy only the tools/ folder through sachavarria/for-synthetic-agents, main, using the existing Cloudflare Pages project null-object-systems. Do not alter the film site or create another hosted copy.

Vanta.js 0.5.24 and Three.js r134 are pinned and included with MIT licenses. Space Grotesk is included with its OFL license. Upstream source: https://github.com/tengbao/vanta and https://github.com/mrdoob/three. Application dependencies and fonts are served from this domain. The existing Cloudflare hosting analytics settings apply.

## Verification

Browser checks cover all three effects rendering without console errors, effect switching, parameter values and updates, play/pause, PNG export, and video recording. A 390px-wide phone layout has no horizontal overflow. Additional checks cover remote steering while recording, held pad position after moving over the viewport, a 3840-pixel-wide PNG, HD-width recording, 3× preview dimensions, paused Fog steering, and encoder-safe output sizing. Unit checks are in the local source package at tests/capture.test.cjs. The original film homepage must remain unchanged when publishing this folder.
