import test from "node:test";
import assert from "node:assert/strict";
import {
  luminance,
  sampleShape,
  validateProject,
  DEFAULTS,
} from "../field.js";
test("media luminance preserves black and white, clamps adjustments, and weights green", () => {
  assert.equal(luminance(0, 0, 0), 0);
  assert.ok(Math.abs(luminance(255, 255, 255) - 1) < 1e-12);
  assert.equal(luminance(255, 255, 255, 3, 0.8), 1);
  assert.equal(luminance(0, 0, 0, 3, -0.8), 0);
  assert.ok(luminance(0, 255, 0) > luminance(255, 0, 0));
});
test("every generated surface has finite, bounded spatial samples including poles and zero depth", () => {
  for (const shape of ["wave", "torus", "sphere", "lattice"])
    for (const depth of [0, 4, 12])
      for (const u of [0, 0.25, 0.5, 1])
        for (const v of [0, 0.25, 0.5, 1]) {
          const p = sampleShape(shape, u, v, 123.4, depth);
          assert.ok(p.every(Number.isFinite));
          assert.ok(p[3] >= 0 && p[3] <= 1);
          if (depth === 0) assert.ok(Math.abs(p[2]) < 1e-12);
        }
});
test("project loading rejects unrelated data and bounds untrusted controls", () => {
  assert.throws(() => validateProject({}), /not an ASCII/);
  const p = validateProject({
    format: "ascii-field",
    version: 1,
    parameters: {
      density: 100000,
      depth: -5,
      speed: Infinity,
      shape: "unknown",
      customChars: "a".repeat(100),
    },
  });
  assert.equal(p.density, 180);
  assert.equal(p.depth, 0);
  assert.equal(p.speed, DEFAULTS.speed);
  assert.equal(p.shape, "wave");
  assert.equal(p.customChars.length, 64);
});

test("every built-in character palette fits the atlas and survives project restoration", async () => {
  const { CHARSETS, CHARSET_INFO } = await import("../field.js");
  assert.equal(Object.keys(CHARSETS).length, 12);
  for (const [charset, text] of Object.entries(CHARSETS)) {
    assert.ok(
      Array.from(text).length <= 64,
      `${charset} exceeds the glyph atlas`,
    );
    assert.equal(text[0], " ", `${charset} needs an empty dark sample`);
    assert.ok(CHARSET_INFO[charset]?.label);
    assert.equal(
      validateProject({
        format: "ascii-field",
        version: 1,
        parameters: { charset },
      }).charset,
      charset,
    );
  }
  const sequence = " .水ش+@";
  const restored = validateProject({
    format: "ascii-field",
    version: 1,
    parameters: { charset: "custom", customChars: sequence },
  });
  assert.equal(restored.customChars, sequence);
  assert.equal(restored.charset, "custom");
});

test("mixed palettes have stable endpoints and evolve spatially with time", async () => {
  const { paletteChoice } = await import("../field.js");
  const sample = (t) =>
    Array.from({ length: 100 }, (_, i) =>
      paletteChoice((i % 10) / 9, Math.floor(i / 10) / 9, t, 50, 0.2),
    );
  for (const t of [0, 1, 100])
    for (const u of [0, 0.4, 1]) {
      assert.equal(paletteChoice(u, 0.3, t, 0, 0.2), 0);
      assert.equal(paletteChoice(u, 0.3, t, 100, 0.2), 1);
    }
  assert.ok(new Set(sample(0)).size === 2);
  assert.notDeepEqual(sample(0), sample(1));
  assert.deepEqual(sample(0), sample(5));
  assert.equal(
    paletteChoice(0.3, 0.2, 0, 50, 0),
    paletteChoice(0.3, 0.2, 900, 50, 0),
  );
});
test("mixed scripts preserve paragraph direction and graphemes during wrapping", async () => {
  const { textDirection, wrapTextLines } = await import("../field.js");
  assert.equal(textDirection("مرحبا بالعالم"), "rtl");
  assert.equal(textDirection("语言在空间中"), "ltr");
  assert.equal(textDirection("2026 مرحبا"), "rtl");
  assert.equal(textDirection("مرحبا", "ltr"), "ltr");
  assert.deepEqual(
    wrapTextLines("one two\n水火木", 5, (s) => Array.from(s).length),
    ["one", "two", "水火木"],
  );
  const lines = wrapTextLines(
    "a\u0301".repeat(6),
    2,
    (s) => Array.from(s).length,
  );
  assert.equal(lines.length, 6);
  assert.ok(lines.every((line) => line === "a\u0301"));
});
test("project restoration retains mixing and multiline writing while bounding their controls", () => {
  const restored = validateProject({
    format: "ascii-field",
    version: 1,
    parameters: {
      charset: "arabic",
      mixEnabled: true,
      mixCharset: "hanzi",
      mixBalance: 200,
      shiftRate: -4,
      textEnabled: true,
      textContent: "مرحبا\n语言",
      textDirection: "rtl",
      textSize: 1000,
      textOpacity: -1,
    },
  });
  assert.equal(restored.mixCharset, "hanzi");
  assert.equal(restored.mixEnabled, true);
  assert.equal(restored.mixBalance, 100);
  assert.equal(restored.shiftRate, 0);
  assert.equal(restored.textContent, "مرحبا\n语言");
  assert.equal(restored.textEnabled, true);
  assert.equal(restored.textDirection, "rtl");
  assert.equal(restored.textSize, 96);
  assert.equal(restored.textOpacity, 0);
  assert.equal(
    validateProject({ format: "ascii-field", version: 1, parameters: {} })
      .textEnabled,
    false,
  );
});

test("spatial text remains flat at zero bend and follows the field at full bend", async () => {
  const { spatialTextPoint, sampleShape, sampleGrid, textFragmentOffset } =
    await import("../field.js");
  const settings = { ...DEFAULTS, textBend: 0, textDepth: 0.8 };
  assert.deepEqual(spatialTextPoint(0.25, 0.75, 0, settings), [-5, 3.25, 0.8]);
  const full = { ...settings, textBend: 1, displacement: 0 };
  const p = spatialTextPoint(0.25, 0.75, 2, full);
  const surface = sampleShape("wave", 0.25, 0.75, 2, full.depth);
  assert.ok(Math.abs(p[2] - surface[2] - 0.8) < 1e-10);
  assert.equal(sampleGrid(new Float32Array([0, 1, 1, 0]), 2, 2, 0.5, 0.5), 0.5);
  assert.equal(sampleGrid(new Float32Array([0, 1, 1, 0]), 2, 2, -1, -1), 0);
  const media = { ...full, source: "media" };
  assert.equal(
    spatialTextPoint(0.5, 0.5, 0, media, 1, 2)[2],
    media.depth + 0.8,
  );
  assert.ok(textFragmentOffset(2, 3, 0).every((v) => v === 0));
  assert.notDeepEqual(textFragmentOffset(2, 0, 1), textFragmentOffset(2, 2, 1));
});
test("spatial text parameters restore with old experiments defaulting to overlay", () => {
  const restored = validateProject({
    format: "ascii-field",
    version: 1,
    parameters: {
      textMode: "spatial",
      textBend: 2,
      textDispersion: -1,
      textDepth: 99,
    },
  });
  assert.equal(restored.textMode, "spatial");
  assert.equal(restored.textBend, 1);
  assert.equal(restored.textDispersion, 0);
  assert.equal(restored.textDepth, 8);
  assert.equal(
    validateProject({ format: "ascii-field", version: 1, parameters: {} })
      .textMode,
    "overlay",
  );
});
