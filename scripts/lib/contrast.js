"use strict";

/** WCAG 2.x relative luminance and contrast ratio. */

function normalizeHex(hex) {
  let h = String(hex ?? "").trim().replace(/^#/, "");
  if (h.length === 3) {
    h = h.split("").map((c) => c + c).join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(h)) {
    throw new Error(`Bad color: ${hex}`);
  }
  return `#${h.toUpperCase()}`;
}

function channel(value) {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const h = normalizeHex(hex).slice(1);
  const r = Number.parseInt(h.slice(0, 2), 16);
  const g = Number.parseInt(h.slice(2, 4), 16);
  const b = Number.parseInt(h.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(foreground, background) {
  const lighter = Math.max(luminance(foreground), luminance(background));
  const darker = Math.min(luminance(foreground), luminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

function paletteMap(preset) {
  const map = {};
  for (const swatch of preset.palette) {
    map[swatch.role] = normalizeHex(swatch.hex);
  }
  return map;
}

/**
 * Pairs the templates actually paint.
 * secondary and accent are not text, link, or button colors.
 */
function themePairs(preset) {
  const pal = paletteMap(preset);
  const ctaText = normalizeHex(preset.cta_text);
  return [
    {
      name: "body text on background",
      fg: pal.text,
      bg: pal.background,
      min: 4.5,
    },
    {
      name: "button text on button",
      fg: ctaText,
      bg: pal.cta,
      min: 4.5,
    },
    {
      name: "links and headings on background",
      fg: pal.primary,
      bg: pal.background,
      min: 4.5,
    },
    {
      name: "large heading on background",
      fg: pal.primary,
      bg: pal.background,
      min: 3,
    },
    {
      name: "button fill against the page",
      fg: pal.cta,
      bg: pal.background,
      min: 3,
    },
    {
      name: "focus outline against the page",
      fg: pal.text,
      bg: pal.background,
      min: 3,
    },
  ];
}

function passes(ratio, min) {
  return ratio + 1e-9 >= min;
}

module.exports = {
  normalizeHex,
  luminance,
  contrastRatio,
  paletteMap,
  themePairs,
  passes,
};
