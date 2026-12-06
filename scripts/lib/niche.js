"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");

function loadMap() {
  const file = path.join(root, "_data", "niche_map.json");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function listPresetSlugs() {
  const dir = path.join(root, "design", "presets");
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -5))
    .sort();
}

function loadPreset(slug) {
  if (!/^[a-z0-9-]+$/.test(slug)) {
    throw new Error(`Invalid preset slug: ${slug}`);
  }
  const file = path.join(root, "design", "presets", `${slug}.json`);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function loadLibrary() {
  const file = path.join(root, "design", "presets.json");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function normalizeNiche(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Return a preset slug, or null when nothing matches. */
function matchNiche(value, map = loadMap(), slugs = listPresetSlugs()) {
  const key = normalizeNiche(value);
  if (!key) return null;
  const alias = map.aliases[key];
  if (alias && slugs.includes(alias)) return alias;
  if (slugs.includes(key)) return key;
  const hyphenated = key.replace(/\s*\/\s*/g, "-").replace(/\s+/g, "-");
  if (slugs.includes(hyphenated)) return hyphenated;
  return null;
}

/** Preset slug for a niche label, falling back to the map default. */
function resolveNiche(value, map = loadMap(), slugs = listPresetSlugs()) {
  return matchNiche(value, map, slugs) || map.default;
}

module.exports = {
  root,
  loadMap,
  listPresetSlugs,
  loadPreset,
  loadLibrary,
  normalizeNiche,
  matchNiche,
  resolveNiche,
};
