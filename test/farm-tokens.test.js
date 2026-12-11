"use strict";

// Design 4a (Bold Pasture) tokens in assets/css/site.css. The five core roles
// come from the farm preset (checked in contrast/modes tests); the extra
// tokens live in the stylesheet. This test pins them to the creative spec
// (/workspace/web-business/creative/20-pastures/idea-4a-bold-pasture/spec.md)
// and checks every pair the stylesheet paints, in light and dark mode.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { contrastRatio, passes, normalizeHex } = require("../scripts/lib/contrast");
const { loadPreset, loadMap } = require("../scripts/lib/niche");
const { modePalette } = require("../scripts/lib/modes");

const root = path.join(__dirname, "..");
const css = fs.readFileSync(path.join(root, "assets", "css", "site.css"), "utf8");

const SPEC = {
  light: {
    background: "#F4F7F1", text: "#14231A", primary: "#146240", cta: "#1B6B47", cta_text: "#FFFFFF",
    surface: "#FFFFFF", muted: "#4A5B50", shadow: "#14231A", focus: "#0B57A6", tabbar: "#FFFFFF",
    "tab-inactive": "#4A5B50", "tab-active": "#0F4D32", pill: "#DDEFE3", "mint-text": "#0F4D32",
    soft: "#BFE0CB", "soft-text": "#14231A", "ok-bg": "#D9EFE1", "ok-text": "#0F4D32",
    "sold-bg": "#E6EAE7", "sold-text": "#46514A", "ask-bg": "#DCEAF6", "ask-text": "#12426E",
  },
  dark: {
    background: "#0E1712", text: "#EAF2EA", primary: "#7FD3A3", cta: "#62C690", cta_text: "#06130B",
    surface: "#16231B", muted: "#A9BBAE", shadow: "#000000", focus: "#8CC4FF", tabbar: "#16231B",
    "tab-inactive": "#A9BBAE", "tab-active": "#8DE0B0", pill: "#23402F", "mint-text": "#8DE0B0",
    soft: "#2C5A43", "soft-text": "#EAF2EA", "ok-bg": "#1F4A33", "ok-text": "#CFF3DD",
    "sold-bg": "#26322A", "sold-text": "#C3CFC7", "ask-bg": "#173B5C", "ask-text": "#CBE4FF",
  },
};

function block(selector) {
  const start = css.indexOf(selector);
  assert.ok(start >= 0, `missing ${selector}`);
  const open = css.indexOf("{", start);
  return css.slice(open + 1, css.indexOf("}", open));
}

function tokens(body) {
  const out = {};
  for (const [, name, value] of body.matchAll(/--([a-z-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)) {
    out[name] = normalizeHex(value);
  }
  return out;
}

const light = tokens(block(":root {"));
const dark = tokens(block(':root[data-theme="dark"] {'));
const darkMedia = tokens(block(':root:not([data-theme="light"]) {'));

const preset = loadPreset("farm");
const surface = loadMap().variants.farm.surface;

function colorsFor(mode) {
  const extras = mode === "light" ? light : dark;
  return { ...modePalette(preset, surface, mode), ...extras };
}

// fg, bg, minimum. Text 4.5:1; outlines, focus rings, and fills 3:1.
const PAIRS = [
  ["text", "background", 4.5], ["text", "surface", 4.5], ["text", "pill", 4.5],
  ["muted", "background", 4.5], ["muted", "surface", 4.5], ["muted", "pill", 4.5],
  ["primary", "background", 4.5], ["primary", "surface", 4.5],
  ["cta_text", "cta", 4.5], ["cta", "background", 3],
  ["text", "background", 3, "ink outline on page"], ["text", "surface", 3, "ink outline on card"],
  ["focus", "background", 3], ["focus", "surface", 3], ["focus", "pill", 3], ["focus", "tabbar", 3],
  ["cta_text", "cta", 3, "focus ring on the CTA green"],
  ["tab-inactive", "tabbar", 4.5], ["tab-active", "tabbar", 4.5], ["tab-active", "pill", 4.5],
  ["mint-text", "pill", 4.5], ["soft-text", "soft", 4.5],
  // UI picks: the hero swash (--swash is the pill) on the CTA green, the step
  // number badges, the squiggle arrow (ink on the page), and the kids support
  // panel (body text and the focus ring on the pill).
  ["pill", "cta", 3, "hero swash stroke on the CTA green"],
  ["cta_text", "cta", 4.5, "step number on its badge"], ["text", "surface", 3, "badge outline on a step card"],
  ["text", "background", 3, "squiggle arrow on the page"],
  ["ok-text", "ok-bg", 4.5], ["sold-text", "sold-bg", 4.5], ["ask-text", "ask-bg", 4.5],
];

describe("design 4a tokens", () => {
  for (const mode of ["light", "dark"]) {
    it(`${mode}: stylesheet and preset use the exact spec hexes`, () => {
      const colors = colorsFor(mode);
      for (const [name, hex] of Object.entries(SPEC[mode])) {
        assert.equal(colors[name], hex, `${mode} ${name}`);
      }
    });

    it(`${mode}: every painted pair passes WCAG AA`, () => {
      const colors = colorsFor(mode);
      for (const [fg, bg, min, label] of PAIRS) {
        const ratio = contrastRatio(colors[fg], colors[bg]);
        assert.ok(
          passes(ratio, min),
          `${mode} ${label || `${fg} on ${bg}`}: ${ratio.toFixed(2)} < ${min} (${colors[fg]} on ${colors[bg]})`
        );
      }
    });
  }

  it("draws the hero swash with the pill token, so the pinned pair is the painted one", () => {
    assert.match(block(":root {"), /--swash:\s*var\(--pill\);/);
    assert.doesNotMatch(block(':root[data-theme="dark"] {'), /--swash/, "no dark override to drift");
  });

  it("uses the same dark tokens with and without JavaScript", () => {
    assert.deepEqual(darkMedia, dark);
  });

  it("paints text only with checked tokens", () => {
    const allowed = new Set([
      "var(--color-text)", "var(--color-link)", "var(--color-cta-text)", "var(--muted)",
      "var(--tab-inactive)", "var(--tab-active)", "var(--mint-text)", "var(--soft-text)",
      "var(--ok-text)", "var(--sold-text)", "var(--ask-text)", "currentColor", "inherit",
    ]);
    for (const [, value] of css.matchAll(/(?:^|[\s;{])color:\s*([^;]+);/g)) {
      assert.ok(allowed.has(value.trim()), `unchecked text color ${value}`);
    }
  });
});
