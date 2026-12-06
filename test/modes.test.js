"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { contrastRatio, passes, normalizeHex, paletteMap } = require("../scripts/lib/contrast");
const { listPresetSlugs, loadPreset, loadLibrary, loadMap } = require("../scripts/lib/niche");
const {
  MODE_ROLES,
  hexToHsl,
  nativeMode,
  otherMode,
  deriveMode,
  modePalette,
  modePairs,
} = require("../scripts/lib/modes");

const map = loadMap();
const slugs = listPresetSlugs();
const surfaceOf = (slug) => (map.variants[slug] || {}).surface;

function hueDistance(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

describe("color modes", () => {
  it("covers all 19 presets", () => {
    assert.equal(slugs.length, 19);
  });

  for (const slug of slugs) {
    for (const mode of ["light", "dark"]) {
      it(`${slug} ${mode} mode passes WCAG AA for text, buttons, links, UI, and focus`, () => {
        const preset = loadPreset(slug);
        const colors = modePalette(preset, surfaceOf(slug), mode);
        for (const pair of modePairs(colors)) {
          const ratio = contrastRatio(pair.fg, pair.bg);
          assert.ok(
            passes(ratio, pair.min),
            `${slug} ${mode} ${pair.name}: ${ratio.toFixed(2)} < ${pair.min} (${pair.fg} on ${pair.bg})`
          );
        }
      });
    }
  }

  it("stores only the opposite mode, with every role as a hex", () => {
    for (const slug of slugs) {
      const preset = loadPreset(slug);
      const native = nativeMode(surfaceOf(slug));
      const modes = preset.color_modes || {};
      assert.deepEqual(Object.keys(modes), [otherMode(native)], slug);
      const stored = modes[otherMode(native)];
      assert.deepEqual(Object.keys(stored).sort(), [...MODE_ROLES].sort(), slug);
      for (const role of MODE_ROLES) normalizeHex(stored[role]);
    }
  });

  // A locked preset (farm) stores a hand-set mode from its design spec. It is
  // still checked for contrast above; only the derivation checks skip it.
  const derived = slugs.filter((slug) => !loadPreset(slug).color_modes_locked);

  it("locks only presets that carry a design note", () => {
    for (const slug of slugs.filter((s) => !derived.includes(s))) {
      assert.match(loadPreset(slug).color_modes_note || "", /spec/, slug);
    }
    assert.ok(derived.length >= 18);
  });

  it("is up to date with the palette (run scripts/derive-modes.js --write)", () => {
    for (const slug of derived) {
      const preset = loadPreset(slug);
      const { scheme, colors } = deriveMode(preset, surfaceOf(slug));
      assert.deepEqual(preset.color_modes[scheme], colors, slug);
    }
  });

  it("matches the combined library", () => {
    const bySlug = new Map(loadLibrary().presets.map((p) => [p.slug, p]));
    for (const slug of slugs) {
      assert.deepEqual(bySlug.get(slug).color_modes, loadPreset(slug).color_modes, slug);
    }
  });

  it("keeps the brand: dark pages are tinted, not pure black, and primary keeps its hue", () => {
    for (const slug of derived) {
      const preset = loadPreset(slug);
      const pal = paletteMap(preset);
      const surface = surfaceOf(slug);
      const alt = modePalette(preset, surface, otherMode(nativeMode(surface)));
      assert.notEqual(alt.background, "#000000", slug);
      assert.notEqual(alt.background, "#FFFFFF", slug);
      for (const role of ["primary", "cta"]) {
        const from = hexToHsl(pal[role]);
        const to = hexToHsl(alt[role]);
        if (from.s >= 0.08) {
          assert.ok(hueDistance(from.h, to.h) <= 8, `${slug} ${role} hue ${from.h} -> ${to.h}`);
        }
      }
    }
  });

  it("keeps the original button label color where it still reads", () => {
    for (const slug of derived) {
      const preset = loadPreset(slug);
      const { colors } = deriveMode(preset, surfaceOf(slug));
      assert.equal(colors.cta_text, normalizeHex(preset.cta_text), slug);
    }
  });

  it("derives a passing dark mode for a palette outside the library", () => {
    const preset = {
      slug: "sample",
      cta_text: "#FFFFFF",
      palette: [
        { role: "primary", hex: "#2B2B6B" },
        { role: "background", hex: "#FFFFFF" },
        { role: "text", hex: "#111111" },
        { role: "cta", hex: "#C2410C" },
        { role: "secondary", hex: "#777777" },
        { role: "accent", hex: "#777777" },
      ],
    };
    const { scheme, colors } = deriveMode(preset, "light");
    assert.equal(scheme, "dark");
    for (const pair of modePairs(colors)) {
      assert.ok(passes(contrastRatio(pair.fg, pair.bg), pair.min), pair.name);
    }
  });
});
