"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { loadMap, listPresetSlugs, matchNiche, resolveNiche } = require("../scripts/lib/niche");

const README_PAIRS = [
  ["Landscaping / lawn care", "lawn-care"],
  ["Landscaping", "lawn-care"],
  ["Plumbing", "plumbing"],
  ["Plumbing / home repair", "plumbing"],
  ["Restaurant", "restaurant"],
  ["Restaurant / cafe", "restaurant"],
  ["Restaurant / bakery", "restaurant"],
  ["Food truck", "food-truck"],
  ["Food truck / catering", "food-truck"],
  ["Salon / barbershop", "salon"],
  ["Barbershop", "barbershop"],
  ["Nail salon", "nail-salon"],
  ["Remodeling / general contractor", "contractor"],
  ["Remodeling / decks", "remodeling"],
  ["Daycare / preschool", "preschool"],
  ["Church", "church"],
  ["Auto repair", "auto-repair"],
  ["Auto repair / tires", "auto-repair"],
  ["Tattoo", "tattoo"],
  ["Cleaning", "cleaning"],
  ["Auto detailing", "auto-detailing"],
  ["Electrician", "electrician"],
  ["Pressure washing", "pressure-washing"],
  ["HVAC", "hvac"],
  ["Farm / farm shop", "farm"],
];

describe("niche mapping", () => {
  const slugs = listPresetSlugs();
  const map = loadMap();

  it("resolves every preset slug to itself", () => {
    assert.equal(slugs.length, 19);
    for (const slug of slugs) {
      assert.equal(matchNiche(slug, map, slugs), slug);
      assert.equal(resolveNiche(slug, map, slugs), slug);
      assert.equal(resolveNiche(slug.toUpperCase(), map, slugs), slug);
    }
  });

  it("resolves every lead category from PRESETS-README", () => {
    for (const [label, slug] of README_PAIRS) {
      assert.equal(resolveNiche(label), slug, label);
    }
  });

  it("falls back when the niche is unknown or blank", () => {
    assert.equal(map.default, "contractor");
    assert.equal(matchNiche("dentist"), null);
    assert.equal(matchNiche(""), null);
    assert.equal(resolveNiche("dentist"), "contractor");
    assert.equal(resolveNiche(""), "contractor");
    assert.equal(resolveNiche("   "), "contractor");
  });

  it("gives every preset a layout and hero", () => {
    const layouts = new Set(["service", "studio", "hospitality", "community"]);
    const heroes = new Set(["panel", "split", "poster", "editorial", "showroom"]);
    for (const slug of slugs) {
      const variant = map.variants[slug];
      assert.ok(variant, slug);
      assert.ok(layouts.has(variant.layout), slug);
      assert.ok(heroes.has(variant.hero), slug);
      assert.ok(variant.surface === "light" || variant.surface === "dark", slug);
    }
    assert.equal(map.variants["auto-detailing"].surface, "dark");
    assert.equal(map.variants.tattoo.surface, "dark");
  });

  it("points every alias at a real preset", () => {
    for (const [label, slug] of Object.entries(map.aliases)) {
      assert.ok(slugs.includes(slug), `${label} -> ${slug}`);
    }
    assert.ok(slugs.includes(map.default));
  });
});
