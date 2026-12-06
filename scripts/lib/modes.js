"use strict";

/**
 * Light and dark color modes for a preset.
 *
 * Each preset has one native mode: its palette. The other mode is derived from
 * the same brand colors and stored in the preset as color_modes.<mode>, so
 * Jekyll can read it without color math. deriveMode() is the generator;
 * modePalette() reads either mode back for tests and the build check.
 *
 * Derived roles: background, text, primary, cta, cta_text. secondary and accent
 * are not painted as text, so they are not part of a mode.
 */

const { normalizeHex, contrastRatio, paletteMap, passes } = require("./contrast");

const MODE_ROLES = ["background", "text", "primary", "cta", "cta_text"];

function hexToRgb(hex) {
  const h = normalizeHex(hex).slice(1);
  return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16) / 255);
}

function rgbToHex(rgb) {
  return normalizeHex(
    rgb
      .map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, "0"))
      .join("")
  );
}

function hexToHsl(hex) {
  const [r, g, b] = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
}

function hslToHex({ h, s, l }) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex([f(0), f(8), f(4)]);
}

/** Native mode of a preset, from the niche map surface. */
function nativeMode(surface) {
  return surface === "dark" ? "dark" : "light";
}

function otherMode(mode) {
  return mode === "dark" ? "light" : "dark";
}

/**
 * Walk lightness from the brand color toward the target mode until test()
 * passes. Returns the first passing hex, closest to the original color.
 */
function walk(hex, direction, test, maxSaturation = 1) {
  const hsl = hexToHsl(hex);
  const s = Math.min(hsl.s, maxSaturation);
  for (let step = 0; step <= 100; step += 1) {
    const l = direction === "up" ? hsl.l + (1 - hsl.l) * (step / 100) : hsl.l * (1 - step / 100);
    const candidate = hslToHex({ h: hsl.h, s, l });
    if (test(candidate)) return candidate;
  }
  return null;
}

/** Hue source for a tinted page: primary unless it is near gray, then cta. */
function tintSource(pal) {
  return hexToHsl(pal.primary).s >= 0.08 ? pal.primary : pal.cta;
}

/**
 * Derive the opposite mode from a preset palette.
 * Light preset -> dark page tinted with the brand hue, light text, lighter
 * primary and cta in the same hue family. Dark preset -> the reverse.
 */
function deriveMode(preset, surface) {
  const pal = paletteMap(preset);
  const ctaText = normalizeHex(preset.cta_text);
  const target = otherMode(nativeMode(surface));
  const up = target === "dark" ? "up" : "down";

  let background;
  let text;
  if (target === "dark") {
    const tint = hexToHsl(tintSource(pal));
    background = hslToHex({ h: tint.h, s: Math.min(tint.s, 0.3), l: 0.1 });
    text = pal.background;
  } else {
    background = pal.text;
    text = pal.background;
  }

  const primary = walk(
    pal.primary,
    up,
    (c) => contrastRatio(c, background) >= 7,
    target === "dark" ? 0.75 : 1
  );

  // Keep the original label color when it still reads; otherwise flip it.
  const labels = [...new Set([ctaText, background, text])];
  let cta = null;
  let label = null;
  walk(pal.cta, up, (c) => {
    if (contrastRatio(c, background) < 3) return false;
    const found = labels.find((l) => contrastRatio(l, c) >= 4.5);
    if (!found) return false;
    cta = c;
    label = found;
    return true;
  });

  if (!primary || !cta) {
    throw new Error(`Could not derive a ${target} mode for ${preset.slug}`);
  }
  return { scheme: target, colors: { background, text, primary, cta, cta_text: label } };
}

/** Colors for one mode of a preset: the palette or the stored color_modes entry. */
function modePalette(preset, surface, mode) {
  if (mode === nativeMode(surface)) {
    const pal = paletteMap(preset);
    return {
      background: pal.background,
      text: pal.text,
      primary: pal.primary,
      cta: pal.cta,
      cta_text: normalizeHex(preset.cta_text),
    };
  }
  const stored = preset.color_modes && preset.color_modes[mode];
  if (!stored) throw new Error(`${preset.slug} has no color_modes.${mode}`);
  const out = {};
  for (const role of MODE_ROLES) out[role] = normalizeHex(stored[role]);
  return out;
}

/** Same pairs as contrast.themePairs, for a mode's colors. */
function modePairs(colors) {
  return [
    { name: "body text on background", fg: colors.text, bg: colors.background, min: 4.5 },
    { name: "button text on button", fg: colors.cta_text, bg: colors.cta, min: 4.5 },
    { name: "links and headings on background", fg: colors.primary, bg: colors.background, min: 4.5 },
    { name: "large heading on background", fg: colors.primary, bg: colors.background, min: 3 },
    { name: "button fill against the page", fg: colors.cta, bg: colors.background, min: 3 },
    { name: "focus outline against the page", fg: colors.text, bg: colors.background, min: 3 },
  ];
}

function failures(colors) {
  return modePairs(colors)
    .map((pair) => ({ ...pair, ratio: contrastRatio(pair.fg, pair.bg) }))
    .filter((pair) => !passes(pair.ratio, pair.min));
}

module.exports = {
  MODE_ROLES,
  hexToHsl,
  hslToHex,
  nativeMode,
  otherMode,
  deriveMode,
  modePalette,
  modePairs,
  failures,
};
