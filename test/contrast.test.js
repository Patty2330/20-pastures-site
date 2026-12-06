"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  contrastRatio,
  paletteMap,
  themePairs,
  passes,
  normalizeHex,
} = require("../scripts/lib/contrast");
const { listPresetSlugs, loadPreset, loadLibrary } = require("../scripts/lib/niche");

describe("contrast math", () => {
  it("rates black on white at 21:1 and a color on itself at 1:1", () => {
    assert.ok(Math.abs(contrastRatio("#000000", "#FFFFFF") - 21) < 0.01);
    assert.ok(Math.abs(contrastRatio("#112233", "#112233") - 1) < 0.001);
  });
});

describe("preset contrast", () => {
  const slugs = listPresetSlugs();

  it("covers all 18 presets", () => {
    assert.equal(slugs.length, 18);
  });

  it("matches the combined library palettes", () => {
    const library = loadLibrary();
    assert.equal(library.preset_count, 18);
    assert.equal(library.presets.length, 18);
    const bySlug = new Map(library.presets.map((preset) => [preset.slug, preset]));
    for (const slug of slugs) {
      const file = loadPreset(slug);
      const entry = bySlug.get(slug);
      assert.ok(entry, `missing ${slug} in presets.json`);
      assert.deepEqual(paletteMap(file), paletteMap(entry));
      assert.equal(normalizeHex(file.cta_text), normalizeHex(entry.cta_text));
    }
  });

  for (const slug of slugs) {
    it(`${slug} passes WCAG AA for text, buttons, links, and UI`, () => {
      const preset = loadPreset(slug);
      for (const pair of themePairs(preset)) {
        const ratio = contrastRatio(pair.fg, pair.bg);
        assert.ok(
          passes(ratio, pair.min),
          `${slug} ${pair.name}: ${ratio.toFixed(2)} < ${pair.min} (${pair.fg} on ${pair.bg})`
        );
      }
    });
  }

  it("loads Google Fonts with font-display swap", () => {
    for (const slug of slugs) {
      const preset = loadPreset(slug);
      assert.match(preset.fonts.google_fonts_css, /display=swap/);
    }
  });
});
