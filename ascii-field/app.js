import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import {
  DEFAULTS,
  LIMITS,
  CHARSETS,
  CHARSET_INFO,
  sampleMediaCell,
  sampleShape,
  mediaRelief,
  mediaGlyphSize,
  validateProject,
  paletteChoice,
  textDirection,
  wrapTextLines,
  sampleGrid,
  spatialTextPoint,
  textFragmentOffset,
} from "./field.js?v=detail-region-1";
const $ = (id) => document.getElementById(id),
  viewport = $("viewport");
let state = { ...DEFAULTS },
  playing = !matchMedia("(prefers-reduced-motion: reduce)").matches,
  loop = true,
  time = 0,
  duration = 30,
  media = null,
  mediaURL = null,
  importID = 0,
  sourceName = "",
  recorder = null,
  recordTimer = null,
  recordStream = null,
  fly = false,
  dragging = false,
  dirty = true,
  lastSample = -Infinity,
  lastFrame = performance.now(),
  frameCount = 0,
  fpsStart = performance.now();
const keys = new Set(),
  titleMap = {
    wave: "Wave field",
    torus: "Torus",
    sphere: "Sphere",
    lattice: "Cubic lattice",
  },
  sampleCanvas = document.createElement("canvas"),
  sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
let renderer,
  scene,
  camera,
  controls,
  field,
  geometry,
  material,
  grid,
  atlas,
  atlasRevision = 0,
  chars = [],
  primaryRamp = { start: 0, length: 1 },
  secondaryRamp = { start: 0, length: 1 },
  count = 0,
  rows = 0,
  cols = 0,
  positions,
  indices,
  colors,
  glyphScales;
let detailRegion = null;
let detailFactor = 4;
const detailCanvas = document.createElement("canvas");
const detailCtx = detailCanvas.getContext("2d", { willReadFrequently: true });
let toastTimer;
let textScene,
  textCamera,
  textMesh,
  textTexture,
  textRevision = 0,
  spatialTextMesh,
  textFragments = [],
  luminanceGrid;
const textCanvas = document.createElement("canvas");
const textCtx = textCanvas.getContext("2d");
function toast(msg) {
  $("toast").textContent = msg;
  $("toast").classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("visible"), 4200);
}
function range(id, label, target, unit = "", digits = 2) {
  const [min, max, step] = LIMITS[id];
  const el = document.createElement("div");
  el.className = "control";
  el.innerHTML = `<div class="control-label"><label for="${id}">${label}</label><output for="${id}" id="${id}-value"></output></div><input type="range" id="${id}" min="${min}" max="${max}" step="${step}">`;
  $(target).append(el);
  const input = $(id);
  function paint() {
    input.value = state[id];
    input.style.setProperty(
      "--fill",
      `${((state[id] - min) / (max - min)) * 100}%`,
    );
    $(id + "-value").textContent = Number(state[id]).toFixed(digits) + unit;
  }
  input.addEventListener("input", () => {
    state[id] = Number(input.value);
    paint();
    dirty = true;
    if (id === "density") rebuild();
    if (id.startsWith("text")) {
      if (["textBend", "textDepth", "textDispersion"].includes(id))
        updateSpatialText();
      else updateTextLayer();
    }
    if (id === "speed" && media instanceof HTMLVideoElement)
      media.playbackRate = Math.max(0.0625, state.speed);
  });
  input.paint = paint;
  paint();
}
range("density", "Density", "character-controls", "", 0);
range("contrast", "Contrast", "character-controls");
range("brightness", "Brightness", "character-controls");
range("depth", "Depth", "space-controls");
range("displacement", "Displacement", "space-controls");
range("glyphSize", "Glyph size", "space-controls");
range("scale", "Scale", "space-controls");
for (const axis of ["X", "Y", "Z"])
  range("rotation" + axis, "Rotation " + axis, "transform-controls", "°", 0);
for (const axis of ["X", "Y", "Z"])
  range("position" + axis, "Position " + axis, "transform-controls", "", 1);
range("speed", "Speed", "motion-controls", "×");
range("mixBalance", "Second-set share", "mix-controls", "%", 0);
range("shiftRate", "Shift rate", "mix-controls", " Hz");
range("textSize", "Type size", "text-controls", " px", 0);
range("textBend", "Bend", "spatial-text-controls");
range("textDepth", "Depth offset", "spatial-text-controls");
range("textDispersion", "Disperse", "spatial-text-controls");
range("textOpacity", "Opacity", "text-controls");
range("textX", "Horizontal", "text-controls", "%", 0);
range("textY", "Vertical", "text-controls", "%", 0);
// Build script-aware atlases only after the local fonts are ready. A revision
// guard prevents a slow font load from overwriting a more recent selection.
function glyphFamily(char) {
  if (/\p{Script=Arabic}/u.test(char)) return '"Glyph Arabic", sans-serif';
  if (/[\p{Script=Han}\p{Script=Katakana}]/u.test(char))
    return '"Glyph Han", sans-serif';
  if (char.codePointAt(0) > 0x2000)
    return '"Glyph Symbols", "Courier New", sans-serif';
  return '"Courier New", monospace';
}
function paintGlyph(ctx, char, index) {
  const family = glyphFamily(char);
  ctx.font = `48px ${family}`;
  let metrics = ctx.measureText(char);
  const width = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight;
  const height =
    metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
  const fit = Math.min(1, 49 / Math.max(width, 1), 49 / Math.max(height, 1));
  ctx.font = `${48 * fit}px ${family}`;
  metrics = ctx.measureText(char);
  ctx.fillText(
    char,
    (index % 16) * 64 + 32,
    Math.floor(index / 16) * 64 +
      32 +
      (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2,
  );
}
function showCharacterPreview(characters) {
  const preview = $("charset-preview");
  preview.replaceChildren();
  characters.forEach((char) => {
    const cell = document.createElement("span");
    cell.textContent = char === " " ? "␣" : char;
    cell.title =
      char === " "
        ? "Space"
        : `U+${char.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`;
    cell.style.fontFamily = glyphFamily(char);
    if (char === " ") cell.classList.add("space-glyph");
    preview.append(cell);
  });
}
async function createAtlas() {
  const revision = ++atlasRevision;
  const selected = state.charset;
  const paletteKeys = state.mixEnabled
    ? [selected, state.mixCharset]
    : [selected];
  const banks = paletteKeys.map((key) =>
    Array.from(
      key === "custom" ? state.customChars || " ." : CHARSETS[key],
    ).slice(0, 64),
  );
  const contourStudy = media?.dataset.tunnelStudy === "true" && selected === "linework";
  const edgeCharacters = contourStudy ? ["-", "|", "/", String.fromCharCode(92)] : [];
  const studyLetters = ["+", "#", "@"];
  const characters = banks.flat().concat(edgeCharacters, studyLetters);
  $("charset-preview").setAttribute("aria-busy", "true");
  $("charset-note").textContent = "Loading character material…";
  try {
    const families = new Set(
      characters.filter((c) => c !== " ").map(glyphFamily),
    );
    await Promise.all(
      [...families].map((family) =>
        document.fonts.load(`48px ${family}`, characters.join("")),
      ),
    );
    if (revision !== atlasRevision) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.direction = "ltr";
    characters.forEach((c, i) => paintGlyph(ctx, c, i));
    let startIndex = 0;
    for (let bankIndex = 0; bankIndex < banks.length; bankIndex++) {
      const bank = banks[bankIndex];
      if (CHARSET_INFO[paletteKeys[bankIndex]]?.autoOrder) {
        const ordered = bank
          .map((char, index) => {
            const cell = index + startIndex;
            const data = ctx.getImageData(
              (cell % 16) * 64,
              Math.floor(cell / 16) * 64,
              64,
              64,
            ).data;
            let coverage = 0;
            for (let i = 3; i < data.length; i += 4) coverage += data[i];
            return { char, coverage };
          })
          .sort((a, b) => a.coverage - b.coverage);
        bank.splice(0, bank.length, ...ordered.map((entry) => entry.char));
      }
      startIndex += bank.length;
    }
    characters.splice(0, characters.length, ...banks.flat(), ...edgeCharacters, ...studyLetters);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    characters.forEach((c, i) => paintGlyph(ctx, c, i));
    primaryRamp = { start: 0, length: banks[0].length };
    secondaryRamp = {
      start: banks[0].length,
      length: banks[1]?.length || banks[0].length,
    };
    if (banks.length === 1) secondaryRamp.start = 0;
    chars = characters;
    atlas?.dispose();
    atlas = new THREE.CanvasTexture(canvas);
    atlas.minFilter = THREE.LinearFilter;
    atlas.magFilter = THREE.LinearFilter;
    atlas.generateMipmaps = false;
    if (material) material.uniforms.atlas.value = atlas;
    showCharacterPreview(banks.flat());
    $("charset-preview").setAttribute("aria-busy", "false");
    $("charset-note").textContent = state.mixEnabled
      ? `${CHARSET_INFO[selected]?.label || "Custom"} + ${CHARSET_INFO[state.mixCharset].label} · separate tonal ramps.`
      : selected === "custom"
        ? "Your sequence, preserved. Dark → light · up to 64 glyphs."
        : CHARSET_INFO[selected].note;
    dirty = true;
  } catch (error) {
    if (revision !== atlasRevision) return;
    $("charset-preview").setAttribute("aria-busy", "false");
    $("charset-note").textContent =
      "Glyph font unavailable. Choose another set or reload.";
    toast("Could not load the local glyph font.");
    console.error(error);
  }
}
const charsetGroups = new Map();
$("charset").replaceChildren();
for (const [key, info] of Object.entries(CHARSET_INFO)) {
  let group = charsetGroups.get(info.group);
  if (!group) {
    group = document.createElement("optgroup");
    group.label = info.group;
    charsetGroups.set(info.group, group);
    $("charset").append(group);
  }
  const option = document.createElement("option");
  option.value = key;
  option.textContent = info.label;
  group.append(option);
}
const customOption = document.createElement("option");
customOption.value = "custom";
customOption.textContent = "Custom sequence";
$("charset").append(customOption);
for (const [key, info] of Object.entries(CHARSET_INFO)) {
  const option = document.createElement("option");
  option.value = key;
  option.textContent = info.label;
  $("mix-charset").append(option);
}
$("mix-charset").value = state.mixCharset;
function init() {
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x111413);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  viewport.append(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, 1, 0.05, 250);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 0.3;
  controls.maxDistance = 90;
  controls.autoRotateSpeed = 0.5;
  home();
  createAtlas();
  material = new THREE.ShaderMaterial({
    uniforms: {
      atlas: { value: atlas },
      glyphSize: { value: state.glyphSize },
      crispGlyphs: { value: 0 },
    },
    vertexShader: `attribute vec3 offset;attribute float glyph;attribute vec3 tint;attribute float glyphScale;uniform float glyphSize;varying vec2 glyphUV;varying vec3 vTint;varying float distanceFade;void main(){vec4 mv=modelViewMatrix*vec4(offset,1.0);mv.xy+=position.xy*glyphSize*glyphScale;gl_Position=projectionMatrix*mv;glyphUV=vec2((mod(glyph,16.0)+uv.x)/16.0,(7.0-floor(glyph/16.0)+uv.y)/8.0);vTint=tint;distanceFade=1.0-smoothstep(45.0,110.0,-mv.z);}`,
    fragmentShader: `uniform sampler2D atlas;uniform float crispGlyphs;varying vec2 glyphUV;varying vec3 vTint;varying float distanceFade;void main(){float a=texture2D(atlas,glyphUV).a;if(crispGlyphs>.5){
      vec2 px=1.45/vec2(1024.0,512.0);
      a=max(a,max(max(texture2D(atlas,glyphUV+vec2(px.x,0.)).a,texture2D(atlas,glyphUV-vec2(px.x,0.)).a),max(texture2D(atlas,glyphUV+vec2(0.,px.y)).a,texture2D(atlas,glyphUV-vec2(0.,px.y)).a)));
      a=smoothstep(.16,.56,a);
    }if(a<.12)discard;gl_FragColor=vec4(vTint,a*distanceFade);}`,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
  field = new THREE.Mesh(new THREE.InstancedBufferGeometry(), material);
  field.frustumCulled = false;
  scene.add(field);
  grid = new THREE.GridHelper(70, 70, 0x46503e, 0x35402e);
  grid.position.y = -8;
  grid.material.transparent = true;
  grid.material.opacity = 0.22;
  scene.add(grid);
  rebuild();
  new ResizeObserver(resize).observe(viewport);
  resize();
  renderer.domElement.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    setPlaying(false);
    toast("Graphics context lost. Reload this page to restore the renderer.");
  });
  renderer.domElement.addEventListener("pointerdown", (e) => {
    viewport.focus();
    if (fly) {
      dragging = true;
      renderer.domElement.setPointerCapture(e.pointerId);
    }
  });
  renderer.domElement.addEventListener("pointerup", () => (dragging = false));
  renderer.domElement.addEventListener(
    "pointercancel",
    () => (dragging = false),
  );
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (!fly || !dragging) return;
    const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, "YXZ");
    euler.y -= e.movementX * 0.004;
    euler.x = THREE.MathUtils.clamp(euler.x - e.movementY * 0.004, -1.55, 1.55);
    camera.quaternion.setFromEuler(euler);
  });
  textScene = new THREE.Scene();
  textCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  textCamera.position.z = 1;
  textMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  textMesh.visible = false;
  textScene.add(textMesh);
  spatialTextMesh = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      alphaTest: 0.02,
    }),
  );
  spatialTextMesh.visible = false;
  spatialTextMesh.frustumCulled = false;
  scene.add(spatialTextMesh);
  updateTextLayer();
  requestAnimationFrame(animate);
}
function resize() {
  const { width, height } = viewport.getBoundingClientRect();
  if (!width || !height) return;
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  updateTextLayer();
}
function home() {
  if (state.source === "media" && media) {
    const halfHeight = Math.max(10 / aspect(), 10 / camera.aspect);
    camera.position.set(0, 0, halfHeight * 1.15 / Math.tan(Math.PI / 8));
  } else {
    camera.position.set(15, 9, 24);
  }
  camera.lookAt(0, 0, 0);
  if (controls) {
    controls.target.set(0, 0, 0);
    controls.update();
  }
  if (fly) setFly(false);
}
function aspect() {
  if (state.source === "media" && media)
    return (
      (media.videoWidth || media.naturalWidth) /
      (media.videoHeight || media.naturalHeight)
    );
  return 20 / 13;
}
function rebuild() {
  if (!field) return;
  cols = state.density;
  rows = Math.max(2, Math.min(220, Math.round(cols / aspect())));
  count = cols * rows;
  luminanceGrid = new Float32Array(count).fill(0.5);
  const withDetail = !!detailRegion && state.source === "media" && media instanceof HTMLImageElement;
  if (withDetail) {
    const {left, right, top, bottom} = detailRegion;
    const area = Math.max(1, cols * rows * (right - left) * (bottom - top));
    detailFactor = Math.min(4, Math.sqrt(36000 / area));
    detailCanvas.width = Math.max(1, Math.ceil(cols * (right - left) * detailFactor));
    detailCanvas.height = Math.max(1, Math.ceil(rows * (bottom - top) * detailFactor));
  } else detailCanvas.width = detailCanvas.height = 1;
  const instanceCount = count + (withDetail ? detailCanvas.width * detailCanvas.height : 0);
  positions = new Float32Array(instanceCount * 3);
  indices = new Float32Array(instanceCount);
  colors = new Float32Array(instanceCount * 3);
  glyphScales = new Float32Array(instanceCount).fill(1);
  const plane = new THREE.PlaneGeometry(1, 1);
  geometry = new THREE.InstancedBufferGeometry();
  geometry.index = plane.index.clone();
  geometry.attributes.position = plane.attributes.position.clone();
  geometry.attributes.uv = plane.attributes.uv.clone();
  plane.dispose();
  geometry.setAttribute(
    "offset",
    new THREE.InstancedBufferAttribute(positions, 3).setUsage(
      THREE.DynamicDrawUsage,
    ),
  );
  geometry.setAttribute(
    "glyph",
    new THREE.InstancedBufferAttribute(indices, 1).setUsage(
      THREE.DynamicDrawUsage,
    ),
  );
  geometry.setAttribute(
    "tint",
    new THREE.InstancedBufferAttribute(colors, 3).setUsage(
      THREE.DynamicDrawUsage,
    ),
  );
  geometry.setAttribute("glyphScale", new THREE.InstancedBufferAttribute(glyphScales, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.instanceCount = instanceCount;
  field.geometry.dispose();
  field.geometry = geometry;
  sampleCanvas.width = cols * 2;
  sampleCanvas.height = rows * 2;
  $("glyph-count").textContent = instanceCount.toLocaleString() + " GLYPHS";
  dirty = true;
}
function sample() {
  if (!chars.length) return;
  let pixels = null;
  if (state.source === "media") {
    if (!media) return;
    if (media instanceof HTMLVideoElement && media.readyState < 2) return;
    const width = sampleCanvas.width, height = sampleCanvas.height;
    sampleCtx.clearRect(0, 0, width, height);
    sampleCtx.drawImage(media, 0, 0, width, height);
    pixels = sampleCtx.getImageData(0, 0, width, height).data;
  }
  const cell = new Float32Array(4);
  const tunnel = pixels && media.dataset.tunnelStudy === "true";
  const refine = pixels && detailRegion && media instanceof HTMLImageElement;
  const copperOnly = false;
  const contourStudy = tunnel && state.charset === "linework";
  const edgeIndices = contourStudy ? ["-", "|", "/", String.fromCharCode(92)].map(char => chars.indexOf(char)) : null;
  const tones = contourStudy ? new Float32Array(count) : null;
  if (tones) {
    for (let i = 0; i < count; i++) {
      sampleMediaCell(pixels, cols, i, cell);
      tones[i] = cell[3];
    }
  }
  for (let i = 0; i < count; i++) {
    const u = (i % cols) / (cols - 1),
      v = Math.floor(i / cols) / (rows - 1);
    let x, y, z, l;
    let r = 1,
      g = 1,
      b = 1;
    if (pixels) {
      sampleMediaCell(pixels, cols, i, cell);
      [r, g, b] = cell;
      const light = cell[3];
      const contrastTone = Math.pow(light, 1 / state.contrast);
      l = Math.max(0, Math.min(1, contrastTone + state.brightness * Math.sqrt(light)));
      x = (u - 0.5) * 20;
      y = ((0.5 - v) * 20) / aspect();
      z = mediaRelief(l, state);
    } else {
      [x, y, z, l] = sampleShape(state.shape, u, v, time, state.depth);
      l = Math.max(
        0,
        Math.min(1, (l - 0.5) * state.contrast + 0.5 + state.brightness),
      );
    }
    luminanceGrid[i] = l;
    const glyphTone = pixels ? Math.pow(l, 0.72) : l;
    if (!pixels)
      z += Math.sin(x * 0.7 + y * 0.55 + time) * state.displacement;
    const inDetail = refine && u >= detailRegion.left && u <= detailRegion.right
      && v >= detailRegion.top && v <= detailRegion.bottom
      && (!copperOnly || (r - b > 0.075 && r - g > 0.032));
    if (pixels && (cell[3] < (tunnel ? 0.021 : 0.013) || inDetail)) {
      positions.set([0, 0, 10000], i * 3);
      continue;
    }
    positions.set([x, y, z], i * 3);
    const useSecond =
      state.mixEnabled &&
      paletteChoice(
        u,
        v,
        state.shiftEnabled ? time : 0,
        state.mixBalance,
        state.shiftRate,
      );
    const ramp = useSecond ? secondaryRamp : primaryRamp;
    indices[i] =
      ramp.start +
      Math.min(ramp.length - 1, Math.floor(glyphTone * (ramp.length - 0.001)));
    if (tones && !useSecond) {
      const col = i % cols;
      const left = tones[col > 0 ? i - 1 : i], right = tones[col < cols - 1 ? i + 1 : i];
      const above = tones[i >= cols ? i - cols : i], below = tones[i + cols < count ? i + cols : i];
      const dx = right - left, dy = below - above;
      const ax = Math.abs(dx), ay = Math.abs(dy);
      const strength = Math.max(ax, ay);
      if (strength >= 0.075 && cell[3] >= 0.035) {
        const direction = ax > ay * 2 ? 1 : ay > ax * 2 ? 0 : dx * dy > 0 ? 2 : 3;
        if (edgeIndices[direction] >= 0) indices[i] = edgeIndices[direction];
      }
    }
    const intensity = 0.3 + l * 0.7;
    if (state.colorMode === "source" && pixels) {
      const peak = Math.max(r, g, b);
      const gain = peak > 0 ? Math.min(8, Math.pow(peak, -0.67) * 1.26, 1 / peak) : 1;
      colors.set([r * gain, g * gain, b * gain], i * 3);
    }
    else if (state.colorMode === "white")
      colors.set([intensity * 0.93, intensity * 0.96, intensity], i * 3);
    else
      colors.set([intensity * 0.76, intensity * 0.88, intensity * 0.59], i * 3);
  }
  if (refine) renderImageDetail(copperOnly);
  for (const name of ["offset", "glyph", "tint", "glyphScale"])
    geometry.attributes[name].needsUpdate = true;
  updateSpatialText();
  dirty = false;
}
function renderImageDetail(copperOnly) {
  const {left, right, top, bottom} = detailRegion;
  const sourceWidth = media.naturalWidth, sourceHeight = media.naturalHeight;
  const width = detailCanvas.width, height = detailCanvas.height;
  detailCtx.clearRect(0, 0, width, height);
  detailCtx.imageSmoothingQuality = "high";
  detailCtx.drawImage(media, left * sourceWidth, top * sourceHeight,
    (right - left) * sourceWidth, (bottom - top) * sourceHeight, 0, 0, width, height);
  const rgba = detailCtx.getImageData(0, 0, width, height).data;
  const fieldHeight = 20 / aspect();
  const choices = ["+", "#", "@"].map(char => chars.lastIndexOf(char));
  for (let i = 0; i < width * height; i++) {
    const index = i + count;
    const p = i * 4;
    const r = rgba[p] / 255, g = rgba[p + 1] / 255, b = rgba[p + 2] / 255;
    const light = (r * 0.2126 + g * 0.7152 + b * 0.0722) * rgba[p + 3] / 255;
    const copper = Math.max(0, Math.min(1, (r - b - 0.04) / 0.25));
    const tone = Math.pow(light, 0.68);
    const adjusted = Math.max(0, Math.min(1, light ** (1 / state.contrast) + state.brightness * Math.sqrt(light)));
    const glyph = copperOnly ? choices[light > 0.45 ? 2 : light > 0.22 ? 1 : 0]
      : primaryRamp.start + Math.min(primaryRamp.length - 1, Math.floor(Math.pow(adjusted, 0.72) * primaryRamp.length));
    if (light < (copperOnly ? 0.06 : 0.013) || (copperOnly && (r - b <= 0.075 || r - g <= 0.032)) || glyph < 0) {
      positions.set([0, 0, 10000], index * 3);
      continue;
    }
    const x = left + (i % width + 0.5) / width * (right - left);
    const y = top + (Math.floor(i / width) + 0.5) / height * (bottom - top);
    const strength = (0.57 + 0.43 * copper) * (0.66 + tone * 0.9);
    const peak = Math.max(r, g, b);
    const gain = copperOnly ? Math.min(1 / peak, strength / Math.max(light, 0.035))
      : Math.min(8, Math.pow(peak, -0.67) * 1.26, 1 / peak);
    positions.set([(x - 0.5) * 20, (0.5 - y) * fieldHeight, mediaRelief(adjusted, state)], index * 3);
    const intensity = 0.3 + adjusted * 0.7;
    if (state.colorMode === "source") colors.set([r * gain, g * gain, b * gain], index * 3);
    else if (state.colorMode === "white") colors.set([intensity * 0.93, intensity * 0.96, intensity], index * 3);
    else colors.set([intensity * 0.76, intensity * 0.88, intensity * 0.59], index * 3);
    indices[index] = glyph;
    glyphScales[index] = (copperOnly ? 1.22 : 1) / detailFactor;
  }
}

function updateTransform() {
  field.scale.setScalar(state.scale);
  field.rotation.set(
    ...["X", "Y", "Z"].map((a) =>
      THREE.MathUtils.degToRad(state["rotation" + a]),
    ),
  );
  field.position.set(state.positionX, state.positionY, state.positionZ);
  const isMedia = state.source === "media";
  material.uniforms.glyphSize.value = state.scale * (isMedia
    ? mediaGlyphSize(cols, rows, aspect(), state.glyphSize)
    : state.glyphSize);
  material.uniforms.crispGlyphs.value = isMedia ? 1 : 0;
  field.visible = state.source !== "media" || !!media;
  if (spatialTextMesh) {
    spatialTextMesh.position.copy(field.position);
    spatialTextMesh.rotation.copy(field.rotation);
    spatialTextMesh.scale.copy(field.scale);
  }
  grid.visible = state.grid;
  controls.autoRotate = state.autoOrbit && playing && !fly;
}
function formatTime(t) {
  const m = Math.floor(t / 60),
    s = Math.floor(t % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(Math.floor((t % 1) * 100)).padStart(2, "0")}`;
}
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;
  if (playing) {
    if (media instanceof HTMLVideoElement && state.source === "media") {
      time = media.currentTime;
      if (state.speed === 0) media.pause();
      else if (media.paused && !media.ended) media.play().catch(() => {});
    } else time += dt * state.speed;
    if (time >= duration) {
      if (loop) time %= duration;
      else {
        time = duration;
        setPlaying(false);
      }
    }
  }
  if (fly) {
    const speed = dt * (keys.has("Shift") ? 15 : 5),
      direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    const right = new THREE.Vector3()
      .crossVectors(direction, camera.up)
      .normalize();
    if (keys.has("w")) camera.position.addScaledVector(direction, speed);
    if (keys.has("s")) camera.position.addScaledVector(direction, -speed);
    if (keys.has("a")) camera.position.addScaledVector(right, -speed);
    if (keys.has("d")) camera.position.addScaledVector(right, speed);
    if (keys.has("e")) camera.position.y += speed;
    if (keys.has("q")) camera.position.y -= speed;
  } else controls.update();
  if (dirty || (playing && now - lastSample > 1000 / 30)) {
    try {
      sample();
    } catch (error) {
      toast("This media could not be sampled: " + error.message);
      setPlaying(false);
      dirty = false;
    }
    lastSample = now;
  }
  updateTransform();
  renderScene();
  $("timecode").textContent = formatTime(time);
  $("timeline").value = time;
  frameCount++;
  if (now - fpsStart > 1000) {
    $("fps").textContent =
      Math.round((frameCount * 1000) / (now - fpsStart)) + " FPS";
    fpsStart = now;
    frameCount = 0;
  }
}
// Screen-space text is composited into the same WebGL canvas as the field,
// so PNG and video exports contain it. Whole lines preserve browser shaping/Bidi.
function renderScene() {
  renderer.autoClear = true;
  renderer.render(scene, camera);
  if (textMesh?.visible) {
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(textScene, textCamera);
    renderer.autoClear = true;
  }
}
async function updateTextLayer() {
  if (!textMesh) return;
  const revision = ++textRevision;
  const content = state.textContent;
  const spatial = state.textMode === "spatial";
  if (!state.textEnabled || !content.trim()) {
    textMesh.visible = false;
    if (spatialTextMesh) spatialTextMesh.visible = false;
    $("text-note").textContent =
      "Written as entered · Arabic, Chinese, or mixed scripts.";
    return;
  }
  try {
    $("text-note").textContent = "Preparing text…";
    const families = new Set(
      Array.from(content)
        .filter((char) => char.trim())
        .map(glyphFamily),
    );
    await Promise.all([
      document.fonts.load('36px "Space Grotesk"', content),
      ...[...families].map((font) =>
        document.fonts.load(`36px ${font}`, content),
      ),
    ]);
    if (revision !== textRevision) return;
    const viewportSize = viewport.getBoundingClientRect();
    const width = spatial ? 1024 : viewportSize.width;
    const height = spatial
      ? Math.min(2048, Math.max(256, 1024 / aspect()))
      : viewportSize.height;
    const dpr = spatial ? 1.5 : Math.min(devicePixelRatio, 2);
    textCanvas.width = Math.max(1, Math.round(width * dpr));
    textCanvas.height = Math.max(1, Math.round(height * dpr));
    textCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    textCtx.clearRect(0, 0, width, height);
    const maxWidth = Math.max(20, width * 0.84);
    let size = state.textSize,
      lines;
    do {
      textCtx.font = `${size}px "Space Grotesk", "Glyph Arabic", "Glyph Han", "Glyph Symbols", sans-serif`;
      lines = wrapTextLines(
        content,
        maxWidth,
        (text) => textCtx.measureText(text).width,
      );
      if (lines.length * size * 1.65 <= height * 0.74 || size <= 12) break;
      size--;
    } while (size >= 12);
    const lineHeight = size * 1.65,
      blockHeight = lines.length * lineHeight;
    const widest = Math.max(
      ...lines.map((line) => textCtx.measureText(line).width),
    );
    const x = THREE.MathUtils.clamp(
      (width * state.textX) / 100,
      widest / 2 + 8,
      width - widest / 2 - 8,
    );
    const y = THREE.MathUtils.clamp(
      (height * state.textY) / 100,
      blockHeight / 2 + 8,
      Math.max(blockHeight / 2 + 8, height - blockHeight / 2 - 8),
    );
    textCtx.fillStyle = "#edf3e5";
    textCtx.textAlign = "center";
    textCtx.textBaseline = "middle";
    textCtx.shadowColor = "rgba(0,0,0,.95)";
    textCtx.shadowBlur = spatial ? 0 : 5;
    textCtx.shadowOffsetY = spatial ? 0 : 1;
    lines.forEach((line, index) => {
      textCtx.direction = textDirection(line, state.textDirection);
      textCtx.fillText(
        line,
        x,
        y - blockHeight / 2 + lineHeight * (index + 0.5),
      );
    });
    textTexture?.dispose();
    textTexture = new THREE.CanvasTexture(textCanvas);
    textTexture.colorSpace = THREE.SRGBColorSpace;
    textTexture.minFilter = THREE.LinearFilter;
    textTexture.generateMipmaps = false;
    textMesh.material.map = textTexture;
    textMesh.material.opacity = state.textOpacity;
    textMesh.material.needsUpdate = true;
    textMesh.visible = !spatial;
    spatialTextMesh.visible = spatial;
    if (spatial) {
      spatialTextMesh.material.map = textTexture;
      spatialTextMesh.material.opacity = state.textOpacity;
      spatialTextMesh.material.needsUpdate = true;
      buildSpatialText();
    }
    $("text-note").textContent =
      blockHeight > height - 16
        ? "Text exceeds the viewport. Use fewer lines or a larger view."
        : size < state.textSize
          ? `Fitted to ${size}px · text included in PNG and video exports.`
          : spatial
            ? "Spatial text follows the field · included in exports."
            : "Text included in PNG and video exports.";
  } catch (error) {
    if (revision !== textRevision) return;
    textMesh.visible = false;
    if (spatialTextMesh) spatialTextMesh.visible = false;
    $("text-note").textContent =
      "Could not prepare text. Try reloading the local fonts.";
    console.error(error);
  }
}
// A shaped phrase is cut into textured tiles. Adjacent vertices coincide at
// zero dispersion, preserving joined scripts; the tiles share field deformation.
function buildSpatialText() {
  const nx = 128,
    ny = Math.max(16, Math.min(256, Math.round(nx / aspect())));
  const pixels = textCtx.getImageData(
    0,
    0,
    textCanvas.width,
    textCanvas.height,
  ).data;
  textFragments = [];
  const uv = [],
    index = [];
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const x0 = Math.floor((x * textCanvas.width) / nx),
        x1 = Math.ceil(((x + 1) * textCanvas.width) / nx);
      const y0 = Math.floor((y * textCanvas.height) / ny),
        y1 = Math.ceil(((y + 1) * textCanvas.height) / ny);
      let ink = false;
      for (let py = y0; py < y1 && !ink; py++)
        for (let px = x0; px < x1; px++)
          if (pixels[(py * textCanvas.width + px) * 4 + 3] > 8) {
            ink = true;
            break;
          }
      if (!ink) continue;
      const corners = [
        [x / nx, 1 - (y + 1) / ny],
        [(x + 1) / nx, 1 - (y + 1) / ny],
        [(x + 1) / nx, 1 - y / ny],
        [x / nx, 1 - y / ny],
      ];
      const start = textFragments.length * 4;
      textFragments.push({ id: y * nx + x, corners });
      corners.forEach((point) => uv.push(...point));
      index.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    "position",
    new THREE.BufferAttribute(
      new Float32Array((uv.length / 2) * 3),
      3,
    ).setUsage(THREE.DynamicDrawUsage),
  );
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  spatialTextMesh.geometry.dispose();
  spatialTextMesh.geometry = geo;
  updateSpatialText();
}
function updateSpatialText() {
  if (!spatialTextMesh?.visible || !textFragments.length) return;
  const buffer = spatialTextMesh.geometry.attributes.position;
  let vertex = 0;
  for (const fragment of textFragments) {
    const drift = textFragmentOffset(fragment.id, time, state.textDispersion);
    for (const [u, v] of fragment.corners) {
      const light = sampleGrid(luminanceGrid, cols, rows, u, 1 - v);
      const point = spatialTextPoint(u, v, time, state, light, aspect());
      buffer.setXYZ(
        vertex++,
        point[0] + drift[0],
        point[1] + drift[1],
        point[2] + drift[2],
      );
    }
  }
  buffer.needsUpdate = true;
}
function syncTextMode() {
  const spatial = state.textMode === "spatial";
  $("text-mode").value = state.textMode;
  $("spatial-text-options").hidden = !spatial;
  $("text-mode-note").textContent = spatial
    ? "Writing is inside the scene. Orbit or fly through it; the field transforms move it too."
    : "Overlay stays with the camera. Your writing is independent of the glyph palettes.";
}
function syncPlayButton() {
  $("play").setAttribute(
    "aria-label",
    playing ? "Pause animation" : "Play animation",
  );
  $("play").innerHTML = playing
    ? '<svg viewBox="0 0 20 20"><path d="M7 5v10M13 5v10"/></svg>'
    : '<svg viewBox="0 0 20 20"><path d="m7 4 9 6-9 6z"/></svg>';
}
function setPlaying(val) {
  if (val && time >= duration) {
    time = 0;
    if (media instanceof HTMLVideoElement) media.currentTime = 0;
    dirty = true;
  }
  playing = val;
  if (media instanceof HTMLVideoElement) {
    if (val && state.source === "media" && state.speed > 0) {
      media.playbackRate = Math.max(0.0625, state.speed);
      media.play().catch(() => toast("Press play to start this video."));
    } else media.pause();
  }
  syncPlayButton();
}
function setFly(val) {
  if (!val && fly) {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    controls.target.copy(camera.position).addScaledVector(dir, 10);
  }
  fly = val;
  controls.enabled = !fly;
  keys.clear();
  $("orbit-mode").classList.toggle("active", !fly);
  $("fly-mode").classList.toggle("active", fly);
  $("navigation-hint").textContent = fly
    ? "DRAG TO LOOK · WASD TO MOVE · Q / E DOWN / UP · SHIFT FASTER"
    : "DRAG TO ORBIT · SCROLL TO ZOOM · RIGHT-DRAG TO PAN";
  viewport.style.cursor = fly ? "crosshair" : "grab";
}
function syncSource() {
  const imported = state.source === "media";
  renderer.setClearColor(imported ? 0x000000 : 0x111413);
  grid.material.opacity = imported ? 0.11 : 0.22;

  const isMedia = state.source === "media";
  $("generated-tab").classList.toggle("active", !isMedia);
  $("media-tab").classList.toggle("active", isMedia);
  $("shape").disabled = isMedia;
  $("source-badge").textContent = isMedia
    ? media instanceof HTMLVideoElement
      ? "VIDEO FIELD"
      : "IMAGE FIELD"
    : "PROCEDURAL FIELD";
  $("field-title").textContent = isMedia
    ? media
      ? "Media field"
      : "Import a source"
    : titleMap[state.shape];
  $("field-description").textContent = isMedia
    ? media
      ? sourceName
      : "Image or video → characters in space"
    : "Characters as spatial material.";
  $("stage-empty").hidden = !isMedia || !!media;
  $("stage-empty").textContent =
    "Import an image or video to build a character field.";
  if (isMedia && !media) {
    const btn = document.createElement("button");
    btn.textContent = "Choose media";
    btn.onclick = () => $("file").click();
    $("stage-empty").append(btn);
  }
  duration =
    isMedia && media instanceof HTMLVideoElement
      ? Number(media.dataset.duration) || media.duration
      : 30;
  $("timeline").max = duration;
  $("duration").textContent = formatTime(duration).slice(0, 5);
  $("media-info").hidden = !media;
  syncDetailControls();
  $("filename").textContent = sourceName;
  updateTextLayer();
  if (media instanceof HTMLVideoElement) {
    media.loop = loop;
    if (isMedia && playing && state.speed > 0) media.play().catch(() => {});
    else media.pause();
  }
  rebuild();
}
function syncDetailControls() {
  const hasImage = state.source === "media" && media instanceof HTMLImageElement;
  $("detail-controls").hidden = !hasImage;
  $("detail-clear").disabled = !detailRegion;
  $("detail-select").textContent = detailRegion ? "Edit detail region" : "Select detail region";
}
function setDetailRegion(region) {
  detailRegion = region;
  syncDetailControls();
  rebuild();
}
const detailDialog = $("detail-dialog");
const detailImage = $("detail-image");
const detailBox = $("detail-box");
let detailStart = null, candidateRegion = null;
function selectionPoint(event) {
  const bounds = detailImage.getBoundingClientRect();
  return {
    x: THREE.MathUtils.clamp((event.clientX - bounds.left) / bounds.width, 0, 1),
    y: THREE.MathUtils.clamp((event.clientY - bounds.top) / bounds.height, 0, 1),
  };
}
function drawSelection(region) {
  detailBox.hidden = !region;
  if (!region) return;
  Object.assign(detailBox.style, {
    left: region.left * 100 + "%",
    top: region.top * 100 + "%",
    width: (region.right - region.left) * 100 + "%",
    height: (region.bottom - region.top) * 100 + "%",
  });
}
$("detail-select").onclick = () => {
  if (!(media instanceof HTMLImageElement) || state.source !== "media") return;
  detailImage.src = media.src;
  candidateRegion = detailRegion;
  drawSelection(candidateRegion);
  $("detail-apply").disabled = !candidateRegion;
  detailDialog.showModal();
};
$("detail-clear").onclick = () => setDetailRegion(null);
$("detail-cancel").onclick = () => detailDialog.close();
$("detail-apply").onclick = () => {
  if (candidateRegion) setDetailRegion(candidateRegion);
  detailDialog.close();
};
detailDialog.onclose = () => { detailStart = null; candidateRegion = null; };
detailImage.onpointerdown = event => {
  if (!event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  detailStart = selectionPoint(event);
  detailImage.setPointerCapture(event.pointerId);
  $("detail-apply").disabled = true;
};
detailImage.onpointermove = event => {
  if (!detailStart || !detailImage.hasPointerCapture(event.pointerId)) return;
  const end = selectionPoint(event);
  candidateRegion = {
    left: Math.min(detailStart.x, end.x), right: Math.max(detailStart.x, end.x),
    top: Math.min(detailStart.y, end.y), bottom: Math.max(detailStart.y, end.y),
  };
  drawSelection(candidateRegion);
};
detailImage.onpointerup = event => {
  if (!detailStart || !detailImage.hasPointerCapture(event.pointerId)) return;
  detailImage.onpointermove(event);
  detailStart = null;
  const valid = candidateRegion && candidateRegion.right - candidateRegion.left >= 0.015
    && candidateRegion.bottom - candidateRegion.top >= 0.015;
  $("detail-apply").disabled = !valid;
};
detailImage.onpointercancel = () => {
  detailStart = null;
  candidateRegion = detailRegion;
  drawSelection(candidateRegion);
  $("detail-apply").disabled = !candidateRegion;
};

function releaseMedia() {
  detailRegion = null;
  if ($("detail-dialog").open) $("detail-dialog").close();
  if (media instanceof HTMLVideoElement) {
    media.pause();
    media.removeAttribute("src");
    media.load();
  }
  if (mediaURL) URL.revokeObjectURL(mediaURL);
  media = null;
  mediaURL = null;
  sourceName = "";
}
async function resolveVideoDuration(video) {
  if (Number.isFinite(video.duration) && video.duration > 0)
    return video.duration;
  // Browser recordings may omit a WebM duration header; seeking indexes the final frame.
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(
        Error("Could not index this video. Try an MP4 with duration metadata."),
      );
    }, 8000);
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener("seeked", done);
    };
    const done = () => {
      cleanup();
      resolve();
    };
    video.addEventListener("seeked", done);
    video.currentTime = 1e10;
  });
  const length = Number.isFinite(video.duration)
    ? video.duration
    : video.currentTime;
  if (!Number.isFinite(length) || length <= 0 || length >= 1e9)
    throw Error("This video has no usable duration.");
  await new Promise((resolve) => {
    video.addEventListener("seeked", resolve, { once: true });
    video.currentTime = 0;
  });
  return length;
}
async function importFile(file) {
  if (!file) return;
  const isVideo = file.type.startsWith("video/"),
    isImage = file.type.startsWith("image/");
  if (!isVideo && !isImage) {
    toast("Choose an image or video file supported by your browser.");
    return;
  }
  const id = ++importID,
    url = URL.createObjectURL(file),
    next = isVideo ? document.createElement("video") : new Image();
  if (isVideo) {
    next.muted = true;
    next.playsInline = true;
    next.preload = "auto";
  }
  try {
    await new Promise((resolve, reject) => {
      next[isVideo ? "onloadeddata" : "onload"] = resolve;
      next.onerror = () =>
        reject(
          Error(
            "The browser could not decode this file. Try PNG, JPEG, WebP, MP4, or WebM.",
          ),
        );
      next.src = url;
    });
    if (id !== importID) {
      if (isVideo) {
        next.pause();
        next.removeAttribute("src");
        next.load();
      }
      URL.revokeObjectURL(url);
      return;
    }
    if (isVideo)
      next.dataset.duration = String(await resolveVideoDuration(next));
    if (id !== importID) {
      if (isVideo) {
        next.pause();
        next.removeAttribute("src");
        next.load();
      }
      URL.revokeObjectURL(url);
      return;
    }
    releaseMedia();
    media = next;
    mediaURL = url;
    sourceName = file.name;
    state.source = "media";
    state.colorMode = "source";
    if (state.density === DEFAULTS.density) state.density = 84;
    $("color-mode").value = "source";
    $("density").paint();
    time = 0;
    next.onended = () => {
      if (!loop) setPlaying(false);
    };
    next.onseeked = () => {
      dirty = true;
    };
    syncSource();
    home();
    toast("Imported " + file.name);
  } catch (error) {
    URL.revokeObjectURL(url);
    toast(error.message);
  } finally {
    $("file").value = "";
  }
}
function syncUI() {
  for (const id of Object.keys(LIMITS)) $(id).paint();
  $("shape").value = state.shape;
  $("charset").value = state.charset;
  $("custom-chars").value = state.customChars;
  $("custom-chars").hidden = state.charset !== "custom";
  $("mix-enabled").checked = state.mixEnabled;
  $("mix-options").hidden = !state.mixEnabled;
  $("mix-charset").value = state.mixCharset;
  $("shift-enabled").checked = state.shiftEnabled;
  syncTextMode();
  $("text-enabled").checked = state.textEnabled;
  $("text-content").value = state.textContent;
  $("text-direction").value = state.textDirection;
  updateTextLayer();
  $("color-mode").value = state.colorMode;
  $("auto-orbit").checked = state.autoOrbit;
  $("grid").checked = state.grid;
  createAtlas();
  syncSource();
}
function download(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
}
function saveProject() {
  const data = {
    format: "ascii-field",
    version: 1,
    parameters: state,
    time,
    animation: { loop, playing },
    navigation: fly ? "fly" : "orbit",
    camera: {
      position: camera.position.toArray(),
      quaternion: camera.quaternion.toArray(),
      target: controls.target.toArray(),
    },
    media: media
      ? {
          name: sourceName,
          type: media instanceof HTMLVideoElement ? "video" : "image",
        }
      : null,
  };
  download(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    "ascii-field-" + stamp() + ".json",
  );
  toast("Experiment saved. Keep the original media alongside this JSON.");
}
function stopRecording() {
  if (recorder?.state === "recording") recorder.stop();
}
function record() {
  if (recorder?.state === "recording") {
    stopRecording();
    return;
  }
  if (!renderer.domElement.captureStream || !window.MediaRecorder) {
    toast(
      "Viewport recording is unavailable in this browser. PNG export is available.",
    );
    return;
  }
  try {
    const mime = [
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
      "video/mp4",
    ].find((t) => MediaRecorder.isTypeSupported(t));
    if (!mime) throw Error("No supported video recording format.");
    recordStream = renderer.domElement.captureStream(30);
    const chunks = [];
    recorder = new MediaRecorder(recordStream, {
      mimeType: mime,
      videoBitsPerSecond: 10000000,
    });
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onstop = () => {
      clearTimeout(recordTimer);
      recordStream.getTracks().forEach((t) => t.stop());
      download(
        new Blob(chunks, { type: mime }),
        "ascii-field-" + stamp() + (mime.includes("mp4") ? ".mp4" : ".webm"),
      );
      $("record-description").textContent =
        "Record up to 30 seconds. Click again to finish.";
      $("export").firstChild.textContent = "Export ";
      toast("Viewport recording saved.");
    };
    recorder.onerror = () => {
      clearTimeout(recordTimer);
      recordStream?.getTracks().forEach((t) => t.stop());
      toast("Recording failed. Try exporting a PNG instead.");
    };
    recorder.start(1000);
    $("record-description").textContent = "Recording… click to stop and save.";
    $("export").firstChild.textContent = "Stop recording ";
    $("export-dialog").close();
    recordTimer = setTimeout(stopRecording, 30000);
    toast("Recording started · Export stops and saves · 30-second maximum.");
  } catch (error) {
    toast(error.message);
  }
}
$("import").onclick = () => $("file").click();
$("file").onchange = (e) => importFile(e.target.files[0]);
$("remove-media").onclick = () => {
  ++importID;
  releaseMedia();
  state.source = "generated";
  time = 0;
  syncSource();
};
$("generated-tab").onclick = () => {
  state.source = "generated";
  time = 0;
  syncSource();
};
$("media-tab").onclick = () => {
  state.source = "media";
  time = 0;
  if (media instanceof HTMLVideoElement) media.currentTime = 0;
  syncSource();
};
$("shape").onchange = (e) => {
  state.shape = e.target.value;
  time = 0;
  syncSource();
};
$("charset").onchange = (e) => {
  state.charset = e.target.value;
  $("custom-chars").hidden = state.charset !== "custom";
  createAtlas();
};
$("custom-chars").oninput = (e) => {
  state.customChars = e.target.value;
  createAtlas();
};
$("mix-enabled").onchange = (e) => {
  state.mixEnabled = e.target.checked;
  $("mix-options").hidden = !state.mixEnabled;
  createAtlas();
};
$("mix-charset").onchange = (e) => {
  state.mixCharset = e.target.value;
  createAtlas();
};
$("shift-enabled").onchange = (e) => {
  state.shiftEnabled = e.target.checked;
  dirty = true;
};
$("text-mode").onchange = (e) => {
  state.textMode = e.target.value;
  syncTextMode();
  updateTextLayer();
};
$("text-content").oninput = (e) => {
  state.textContent = Array.from(e.target.value).slice(0, 1000).join("");
  if (state.textContent.trim()) {
    state.textEnabled = true;
    $("text-enabled").checked = true;
  }
  updateTextLayer();
};
$("text-enabled").onchange = (e) => {
  state.textEnabled = e.target.checked;
  updateTextLayer();
};
$("text-direction").onchange = (e) => {
  state.textDirection = e.target.value;
  updateTextLayer();
};
$("color-mode").onchange = (e) => {
  state.colorMode = e.target.value;
  dirty = true;
};
$("grid").onchange = (e) => (state.grid = e.target.checked);
$("auto-orbit").onchange = (e) => (state.autoOrbit = e.target.checked);
$("play").onclick = () => setPlaying(!playing);
$("restart").onclick = () => {
  time = 0;
  if (media instanceof HTMLVideoElement) media.currentTime = 0;
  dirty = true;
};
$("timeline").oninput = (e) => {
  time = Number(e.target.value);
  if (state.source === "media" && media instanceof HTMLVideoElement)
    media.currentTime = time;
  dirty = true;
};
$("loop").onclick = () => {
  loop = !loop;
  $("loop").classList.toggle("active", loop);
  $("loop").setAttribute("aria-pressed", String(loop));
  if (media instanceof HTMLVideoElement) media.loop = loop;
};
$("home").onclick = home;
$("orbit-mode").onclick = () => setFly(false);
$("fly-mode").onclick = () => {
  setFly(true);
  viewport.focus();
  toast("Fly mode · drag to look · WASD to move · Q/E for height.");
};
$("fullscreen").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $("stage").requestFullscreen();
  } catch {
    toast("Fullscreen is unavailable in this browser.");
  }
};
$("reset").onclick = () => {
  state = { ...DEFAULTS };
  time = 0;
  syncUI();
  home();
  toast("Field parameters reset.");
};
$("export").onclick = () => {
  if (recorder?.state === "recording") stopRecording();
  else $("export-dialog").showModal();
};
$("help").onclick = () => $("help-dialog").showModal();
document
  .querySelectorAll(".close-dialog")
  .forEach((btn) => (btn.onclick = () => btn.closest("dialog").close()));
$("save-png").onclick = () => {
  renderScene();
  renderer.domElement.toBlob((blob) => {
    if (blob) {
      download(blob, "ascii-field-" + stamp() + ".png");
      toast("PNG saved.");
    } else toast("Image export failed.");
  }, "image/png");
};
$("record").onclick = record;
$("save-project").onclick = saveProject;
$("load-project").onclick = () => $("project-file").click();
$("project-file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    state = validateProject(data);
    if (data.media && sourceName !== data.media.name) releaseMedia();
    if (typeof data.animation?.loop === "boolean") {
      loop = data.animation.loop;
      $("loop").classList.toggle("active", loop);
      $("loop").setAttribute("aria-pressed", String(loop));
    }
    time = Number.isFinite(data.time) ? Math.max(0, data.time) : 0;
    syncUI();
    time = Math.min(time, duration);
    const c = data.camera,
      valid = (v, n) =>
        Array.isArray(v) &&
        v.length === n &&
        v.every(
          (x) =>
            typeof x === "number" && Number.isFinite(x) && Math.abs(x) < 10000,
        );
    if (
      c &&
      valid(c.position, 3) &&
      valid(c.quaternion, 4) &&
      valid(c.target, 3)
    ) {
      setFly(false);
      camera.position.fromArray(c.position);
      camera.quaternion.fromArray(c.quaternion).normalize();
      controls.target.fromArray(c.target);
      controls.update();
    }
    if (media instanceof HTMLVideoElement && state.source === "media")
      media.currentTime = Math.min(
        time,
        Number(media.dataset.duration) || media.duration,
      );
    if (data.navigation === "fly") setFly(true);
    setPlaying(data.animation?.playing ?? false);
    $("export-dialog").close();
    toast(
      state.source === "media" && !media
        ? "Experiment restored. Reimport its original media to continue."
        : "Experiment restored.",
    );
  } catch (error) {
    toast(error.message);
  }
  e.target.value = "";
};
window.addEventListener("keydown", (e) => {
  if (
    /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) ||
    document.querySelector("dialog[open]")
  )
    return;
  if (e.code === "Space") {
    e.preventDefault();
    setPlaying(!playing);
  }
  if (e.key.toLowerCase() === "h") home();
  if (
    fly &&
    ["w", "a", "s", "d", "q", "e", "Shift"].includes(
      e.key === "Shift" ? e.key : e.key.toLowerCase(),
    )
  ) {
    e.preventDefault();
    keys.add(e.key === "Shift" ? e.key : e.key.toLowerCase());
  }
});
window.addEventListener("keyup", (e) =>
  keys.delete(e.key === "Shift" ? e.key : e.key.toLowerCase()),
);
window.addEventListener("blur", () => {
  keys.clear();
  dragging = false;
});
let dragDepth = 0;
window.addEventListener("dragenter", (e) => {
  if (e.dataTransfer.types.includes("Files")) {
    e.preventDefault();
    dragDepth++;
    $("drop-overlay").hidden = false;
  }
});
window.addEventListener("dragover", (e) => {
  e.preventDefault();
});
window.addEventListener("dragleave", () => {
  if (--dragDepth <= 0) {
    dragDepth = 0;
    $("drop-overlay").hidden = true;
  }
});
window.addEventListener("drop", (e) => {
  e.preventDefault();
  dragDepth = 0;
  $("drop-overlay").hidden = true;
  importFile(e.dataTransfer.files[0]);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    keys.clear();
    if (media instanceof HTMLVideoElement) media.pause();
  }
});
window.addEventListener("pagehide", () => {
  stopRecording();
  releaseMedia();
});
try {
  init();
  syncPlayButton();
} catch (error) {
  console.error(error);
  $("stage-empty").hidden = false;
  $("stage-empty").textContent =
    "The 3D renderer could not start. Please use a browser with WebGL 2 enabled.";
  toast(error.message);
}





