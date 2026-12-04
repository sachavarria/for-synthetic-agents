// Renderer-independent sampling and project parameters. Coordinates are world units.
export const DEFAULTS = Object.freeze({
  density: 110,
  contrast: 1.15,
  brightness: 0,
  depth: 4,
  displacement: 0.45,
  glyphSize: 0.19,
  scale: 1,
  rotationX: 0,
  rotationY: 0,
  rotationZ: 0,
  positionX: 0,
  positionY: 0,
  positionZ: 0,
  speed: 0.65,
  shape: "wave",
  charset: "classic",
  customChars: " .:-=+*#%@",
  colorMode: "mono",
  autoOrbit: false,
  grid: true,
  source: "generated",
  mixEnabled: false,
  mixCharset: "hanzi",
  mixBalance: 50,
  shiftEnabled: true,
  shiftRate: 0.2,
  textMode: "overlay",
  textBend: 1,
  textDepth: 0.8,
  textDispersion: 0,
  textEnabled: false,
  textContent: "",
  textDirection: "auto",
  textSize: 36,
  textOpacity: 1,
  textX: 50,
  textY: 78,
});
export const LIMITS = {
  density: [30, 180, 1],
  contrast: [0.2, 3, 0.01],
  brightness: [-0.8, 0.8, 0.01],
  depth: [0, 12, 0.1],
  displacement: [0, 3, 0.01],
  glyphSize: [0.06, 0.4, 0.01],
  scale: [0.25, 3, 0.01],
  rotationX: [-180, 180, 1],
  rotationY: [-180, 180, 1],
  rotationZ: [-180, 180, 1],
  positionX: [-15, 15, 0.1],
  positionY: [-15, 15, 0.1],
  positionZ: [-15, 15, 0.1],
  speed: [0, 2, 0.01],
  mixBalance: [0, 100, 1],
  shiftRate: [0, 2, 0.01],
  textBend: [0, 1, 0.01],
  textDepth: [-8, 8, 0.1],
  textDispersion: [0, 10, 0.01],
  textSize: [12, 96, 1],
  textOpacity: [0, 1, 0.01],
  textX: [0, 100, 1],
  textY: [0, 100, 1],
};
export const CHARSETS = {
  classic: " .,:;i1tfLCG08@",
  binary: " 01",
  minimal: " .+",
  blocks: " ░▒▓█",
  arabic: " ءاردولحجيكفقسشصضطظعغمنهبتثزذخ",
  hanzi: " 一丨二十人入口山川土木火水日月田目中生石立永光字空雨风电森晶器密",
  katakana:
    " ノハヘイトリニシツソメカヤサキホネモヌアスヨミセヲラタマムユウエケコ",
  braille: " ⠁⠂⠃⠇⠏⠟⠿⡿⣿",
  geometry: " ·∘○◯△▽◇□◊◐◑◒◓●▲▼◆■",
  linework: " ╴╵─│┌┐└┘┬┴├┤┼═║╬",
  mathematical: " .−+×÷=≠<>≤≥∈∉∩∪∑∏∫√∞∂∇",
  stipple: " .·:∴∵⁙⁘*✦✳✶✺",
};
// Script presets are material palettes of isolated glyphs, not translated text.
export const CHARSET_INFO = {
  classic: {
    label: "Classic",
    group: "Tonal",
    note: "A familiar tonal ramp. Dark → light.",
  },
  minimal: {
    label: "Minimal",
    group: "Tonal",
    note: "Space, dot, cross. Three levels of density.",
  },
  binary: { label: "Binary", group: "Tonal", note: "Two digits and a space." },
  blocks: {
    label: "Blocks",
    group: "Tonal",
    note: "From open texture to a solid cell.",
  },
  arabic: {
    label: "Arabic · العربية",
    group: "Scripts",
    note: "Isolated letters · ordered by ink coverage.",
    autoOrder: true,
  },
  hanzi: {
    label: "Chinese · 汉字",
    group: "Scripts",
    note: "Individual Hanzi · ordered by ink coverage.",
    autoOrder: true,
  },
  katakana: {
    label: "Katakana · カタカナ",
    group: "Scripts",
    note: "Individual Katakana · ordered by ink coverage.",
    autoOrder: true,
  },
  braille: {
    label: "Braille · ⠿",
    group: "Spatial & symbolic",
    note: "Dot patterns · ordered by ink coverage.",
    autoOrder: true,
  },
  geometry: {
    label: "Geometric · ◇",
    group: "Spatial & symbolic",
    note: "Open and solid forms · ordered by ink coverage.",
    autoOrder: true,
  },
  linework: {
    label: "Linework · ┼",
    group: "Spatial & symbolic",
    note: "Strokes and junctions · ordered by ink coverage.",
    autoOrder: true,
  },
  mathematical: {
    label: "Mathematical · ∑",
    group: "Spatial & symbolic",
    note: "Operators and relations · ordered by ink coverage.",
    autoOrder: true,
  },
  stipple: {
    label: "Stipple · ∴",
    group: "Spatial & symbolic",
    note: "Punctuation and marks · ordered by ink coverage.",
    autoOrder: true,
  },
};
export function luminance(r, g, b, contrast = 1, brightness = 0) {
  return Math.max(
    0,
    Math.min(
      1,
      ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 - 0.5) * contrast +
        0.5 +
        brightness,
    ),
  );
}
export function sampleShape(shape, u, v, t, depth) {
  const a = u * Math.PI * 2,
    b = v * Math.PI * 2;
  let x, y, z, l;
  if (shape === "torus") {
    const r = 5.1 + 1.9 * Math.cos(b);
    x = r * Math.cos(a);
    y = r * Math.sin(a);
    z = (1.9 * Math.sin(b) * depth) / 4;
    l = 0.28 + 0.72 * (0.5 + 0.5 * Math.cos(a - b + t * 0.3));
  } else if (shape === "sphere") {
    const lat = v * Math.PI;
    const r = 6;
    x = r * Math.sin(lat) * Math.cos(a);
    y = r * Math.cos(lat);
    z = (r * Math.sin(lat) * Math.sin(a) * depth) / 4;
    l = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(a + lat * 3 + t * 0.3));
  } else if (shape === "lattice") {
    const n = 22,
      ix = Math.floor(u * n),
      iy = Math.floor(v * n);
    const layer = ((ix * 7 + iy * 11) % 7) - 3;
    x = (u - 0.5) * 16;
    y = (v - 0.5) * 12;
    z = (layer * depth) / 3;
    l = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(ix * 0.6 + iy * 0.4 + t));
  } else {
    x = (u - 0.5) * 20;
    y = (v - 0.5) * 13;
    z =
      (Math.sin(x * 0.44 + t * 0.5) * Math.cos(y * 0.37 + t * 0.25) +
        0.3 * Math.sin(y * 0.7 - x * 0.2 - t * 0.6)) *
      depth;
    l =
      0.18 +
      0.82 * (0.5 + 0.5 * Math.sin(x * 0.4 + y * 0.37 + z * 0.3 + t * 0.25));
  }
  return [x, y, z, l];
}
export function validateProject(data) {
  if (data?.format !== "ascii-field" || data.version !== 1 || !data.parameters)
    throw Error("This is not an ASCII Field v1 experiment.");
  const s = { ...DEFAULTS };
  for (const [key, [min, max]] of Object.entries(LIMITS)) {
    const val = data.parameters[key];
    if (typeof val === "number" && Number.isFinite(val))
      s[key] = Math.max(min, Math.min(max, val));
  }
  for (const [key, values] of Object.entries({
    shape: ["wave", "torus", "sphere", "lattice"],
    charset: [...Object.keys(CHARSETS), "custom"],
    mixCharset: Object.keys(CHARSETS),
    textDirection: ["auto", "ltr", "rtl"],
    textMode: ["overlay", "spatial"],
    colorMode: ["mono", "white", "source"],
    source: ["generated", "media"],
  })) {
    if (values.includes(data.parameters[key])) s[key] = data.parameters[key];
  }
  if (typeof data.parameters.customChars === "string")
    s.customChars = Array.from(data.parameters.customChars)
      .slice(0, 64)
      .join("");
  if (typeof data.parameters.textContent === "string")
    s.textContent = Array.from(data.parameters.textContent)
      .slice(0, 1000)
      .join("");
  for (const key of [
    "grid",
    "autoOrbit",
    "mixEnabled",
    "shiftEnabled",
    "textEnabled",
  ])
    if (typeof data.parameters[key] === "boolean")
      s[key] = data.parameters[key];
  return s;
}

// Coherent spatial thresholds select each palette without combining their tonal ramps.
export function paletteChoice(u, v, time, balance, rate) {
  if (balance <= 0) return 0;
  if (balance >= 100) return 1;
  const phase = (((time * rate) % 1) + 1) % 1;
  const signal = 0.5 + 0.5 * Math.sin(u * 11.3 + v * 7.1 + phase * Math.PI * 2);
  return signal < balance / 100 ? 1 : 0;
}
export function textDirection(text, requested = "auto") {
  if (requested !== "auto") return requested;
  const firstLetter = text.match(/\p{Letter}/u)?.[0] || "";
  return /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(firstLetter)
    ? "rtl"
    : "ltr";
}
export function wrapTextLines(text, width, measure) {
  const output = [];
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const token of paragraph.split(/(\s+)/u).filter(Boolean)) {
      if (measure(line + token) <= width) {
        line += token;
        continue;
      }
      if (line.trim()) {
        output.push(line.trimEnd());
        line = "";
      }
      if (!token.trim()) continue;
      if (measure(token) <= width) {
        line = token;
        continue;
      }
      for (const { segment } of segmenter.segment(token)) {
        if (line && measure(line + segment) > width) {
          output.push(line);
          line = "";
        }
        line += segment;
      }
    }
    output.push(line.trimEnd());
  }
  return output;
}

// Bilinear sampling aligns text surface depth with the same luminance grid as media glyphs.
export function sampleGrid(grid, width, height, u, v) {
  if (!grid || !width || !height) return 0.5;
  const x = Math.max(0, Math.min(1, u)) * (width - 1);
  const y = Math.max(0, Math.min(1, v)) * (height - 1);
  const x0 = Math.floor(x),
    y0 = Math.floor(y),
    x1 = Math.min(x0 + 1, width - 1),
    y1 = Math.min(y0 + 1, height - 1);
  const tx = x - x0,
    ty = y - y0;
  return (
    (grid[y0 * width + x0] * (1 - tx) + grid[y0 * width + x1] * tx) * (1 - ty) +
    (grid[y1 * width + x0] * (1 - tx) + grid[y1 * width + x1] * tx) * ty
  );
}
export function sampleMediaCell(pixels, columns, index, result) {
  const stride = columns * 8;
  const start = Math.floor(index / columns) * stride * 2 + index % columns * 8;
  let red = 0, green = 0, blue = 0, peak = -1, peakIndex = start;
  for (let i = 0; i < 4; i++) {
    const pixel = start + (i >> 1) * stride + (i % 2) * 4;
    const alpha = pixels[pixel + 3] / 255;
    const r = pixels[pixel] * alpha, g = pixels[pixel + 1] * alpha, b = pixels[pixel + 2] * alpha;
    red += r;
    green += g;
    blue += b;
    const light = r * 0.2126 + g * 0.7152 + b * 0.0722;
    if (light > peak) { peak = light; peakIndex = pixel; }
  }
  const peakWeight = 0.42 * pixels[peakIndex + 3] / 255;
  result[0] = (red * 0.145 + pixels[peakIndex] * peakWeight) / 255;
  result[1] = (green * 0.145 + pixels[peakIndex + 1] * peakWeight) / 255;
  result[2] = (blue * 0.145 + pixels[peakIndex + 2] * peakWeight) / 255;
  result[3] = result[0] * 0.2126 + result[1] * 0.7152 + result[2] * 0.0722;
}

export function mediaRelief(light, settings) {
  return (light - 0.5) * settings.depth * settings.displacement * 0.65;
}

export function mediaGlyphSize(cols, rows, aspect, size) {
  const horizontal = 20 / Math.max(1, cols - 1);
  const vertical = 20 / (aspect * Math.max(1, rows - 1));
  return Math.min(horizontal, vertical) * Math.min(1.46, 1.31 * size / DEFAULTS.glyphSize);
}

export function spatialTextPoint(
  u,
  v,
  time,
  settings,
  light = 0.5,
  mediaAspect = 20 / 13,
) {
  const isMedia = settings.source === "media";
  const flat = [
    (u - 0.5) * 20,
    (v - 0.5) * (isMedia ? 20 / mediaAspect : 13),
    0,
  ];
  let surface;
  if (isMedia) surface = [flat[0], flat[1], mediaRelief(light, settings)];
  else
    surface = sampleShape(
      settings.shape,
      u,
      ["sphere", "torus"].includes(settings.shape) ? 1 - v : v,
      time,
      settings.depth,
    );
  if (!isMedia) surface[2] +=
    Math.sin(surface[0] * 0.7 + surface[1] * 0.55 + time) *
    settings.displacement;
  return [
    flat[0] + (surface[0] - flat[0]) * settings.textBend,
    flat[1] + (surface[1] - flat[1]) * settings.textBend,
    surface[2] * settings.textBend + settings.textDepth,
  ];
}
export function textFragmentOffset(id, time, amount) {
  const phase = id * 2.399963229728653;
  return [
    Math.sin(phase + time * 0.23) * amount,
    Math.cos(phase * 1.73 + time * 0.19) * amount,
    Math.sin(phase * 0.71 + time * 0.31) * amount,
  ];
}

