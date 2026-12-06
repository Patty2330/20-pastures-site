#!/usr/bin/env node
"use strict";

/**
 * Store each preset's opposite color mode (dark for light presets, light for
 * dark presets) as color_modes.<mode> in design/presets/<slug>.json and in
 * design/presets.json.
 *
 *   node scripts/derive-modes.js          check only, exit 1 when stale
 *   node scripts/derive-modes.js --write  update the preset files
 *
 * Run --write after changing any palette hex or cta_text, then npm test.
 * A preset with "color_modes_locked": true keeps its hand-set color_modes
 * (taken from a design spec); this script only re-checks its contrast.
 */

const fs = require("node:fs");
const path = require("node:path");
const { root, listPresetSlugs, loadPreset, loadMap } = require("./lib/niche");
const { deriveMode, failures, modePalette, nativeMode, otherMode } = require("./lib/modes");

function withModes(preset, surface) {
  let color_modes;
  if (preset.color_modes_locked) {
    // Hand-set from a design spec (for example farm, from idea 4a). Keep the
    // stored mode as written and only re-check its contrast.
    color_modes = preset.color_modes;
    const schemes = Object.keys(color_modes || {});
    if (schemes.length !== 1 || schemes[0] !== otherMode(nativeMode(surface))) {
      throw new Error(`${preset.slug}: a locked preset needs exactly color_modes.${otherMode(nativeMode(surface))}`);
    }
    const bad = failures(modePalette(preset, surface, schemes[0]));
    if (bad.length) {
      throw new Error(`${preset.slug} ${schemes[0]}: ${bad.map((p) => p.name).join(", ")}`);
    }
    return preset;
  }
  const { scheme, colors } = deriveMode(preset, surface);
  const bad = failures(colors);
  if (bad.length) {
    throw new Error(`${preset.slug} ${scheme}: ${bad.map((p) => p.name).join(", ")}`);
  }
  color_modes = { [scheme]: colors };
  // Keep color_modes right after cta_text so the colors read together.
  const out = {};
  for (const [key, value] of Object.entries(preset)) {
    if (key === "color_modes") continue;
    out[key] = value;
    if (key === "cta_text") out.color_modes = color_modes;
  }
  if (!out.color_modes) out.color_modes = color_modes;
  return out;
}

function serialize(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function main(argv) {
  const write = argv.includes("--write");
  const map = loadMap();
  const stale = [];

  const updated = new Map();
  for (const slug of listPresetSlugs()) {
    const surface = (map.variants[slug] || {}).surface;
    const preset = loadPreset(slug);
    const next = withModes(preset, surface);
    updated.set(slug, next);
    const file = path.join(root, "design", "presets", `${slug}.json`);
    if (fs.readFileSync(file, "utf8") !== serialize(next)) {
      stale.push(`design/presets/${slug}.json`);
      if (write) fs.writeFileSync(file, serialize(next));
    }
  }

  const libFile = path.join(root, "design", "presets.json");
  const library = JSON.parse(fs.readFileSync(libFile, "utf8"));
  library.presets = library.presets.map((entry) => {
    const next = updated.get(entry.slug);
    if (!next) return entry;
    const surface = (map.variants[entry.slug] || {}).surface;
    return withModes(entry, surface);
  });
  if (fs.readFileSync(libFile, "utf8") !== serialize(library)) {
    stale.push("design/presets.json");
    if (write) fs.writeFileSync(libFile, serialize(library));
  }

  if (!stale.length) {
    process.stdout.write("color modes are up to date\n");
    return 0;
  }
  process.stdout.write(`${write ? "updated" : "stale"}:\n  ${stale.join("\n  ")}\n`);
  return write ? 0 : 1;
}

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}

module.exports = { withModes };
