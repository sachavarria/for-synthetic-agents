# Tools collection

Independent collection at https://nullobject.systems/tools/. It links to the existing ASCII Field application at /ascii-field/ and contains editable Vanta Birds, Waves, Clouds, and Fog workspaces. Each effect has a direct URL such as /tools/?effect=birds.

This collection is separate from the film, multi-channel installation, and fictional company. Keep it off the homepage, film navigation, program records, and film sitemap. Shared domain hosting does not imply affiliation. Do not add company branding or a company-home link. The collection requests no search indexing; it is accessible to anyone with its address and has no authentication.

## Use

Select an effect, adjust parameters, pause/play, restart, or reset. Color and flock-geometry changes restart Birds; other parameters update live. Reduced-motion preferences start effects paused. Parameters are retained while switching effects within the current workspace, but are not saved after reload.

Save PNG exports the viewport, without the interface. Record video captures up to 30 seconds of visuals at a requested 30 fps; Stop recording saves sooner. Format and frame delivery depend on the browser and device. Keep the tab active while recording. No source media, captured frames, or settings are uploaded.

## Deployment

Static HTML, CSS, JavaScript, and bundled assets; no build required. Serve the repository root over HTTP. Deploy only the tools/ folder through sachavarria/for-synthetic-agents, main, using the existing Cloudflare Pages project null-object-systems. Do not alter the film site or create another hosted copy.

Vanta.js 0.5.24 and Three.js r134 are pinned and included with MIT licenses. Space Grotesk is included with its OFL license. Upstream source: https://github.com/tengbao/vanta and https://github.com/mrdoob/three. No external scripts or runtime font requests.

## Verification

Browser checks cover all four effects rendering without console errors, effect switching, parameter values and updates, play/pause, PNG export, and video recording. A 390px-wide phone layout has no horizontal overflow. The original film homepage must remain unchanged when publishing this folder.
