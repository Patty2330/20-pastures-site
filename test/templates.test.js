"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.join(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

/** Render the services include with real Liquid, one service per call. */
function renderService(service) {
  const script = [
    'require "liquid"',
    'require "json"',
    'source = File.read("_includes/services.html", encoding: "UTF-8")',
    'data = JSON.parse(STDIN.read.force_encoding("UTF-8"))',
    "print Liquid::Template.parse(source).render!(data)",
  ].join("\n");
  return execFileSync("bundle", ["exec", "ruby", "-e", script], {
    cwd: root,
    input: JSON.stringify({ biz: { services: [service] }, include: {} }),
    encoding: "utf8",
    stdio: ["pipe", "pipe", "ignore"],
  });
}

function walk(dir, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === ".git" ||
      entry.name === "design" ||
      entry.name === "_site" ||
      entry.name === "node_modules" ||
      entry.name === "vendor" ||
      entry.name === ".jekyll-cache" ||
      entry.name === ".bundle"
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, found);
    } else if (/\.(html|css|js|yml|yaml|json|md|rb)$/.test(entry.name)) {
      found.push(full);
    }
  }
  return found;
}

describe("templates", () => {
  it("keeps agency names out of the site and the builder", () => {
    const hits = [];
    for (const file of walk(root)) {
      const text = fs.readFileSync(file, "utf8");
      const agency = ["Gate", "way Web"].join("");
      const river = ["Red", " River"].join("");
      if (new RegExp(agency, "i").test(text) || new RegExp(river, "i").test(text)) {
        hits.push(path.relative(root, file));
      }
    }
    assert.deepEqual(hits, []);
  });

  it("wires the quote form to Web3Forms with a honeypot and a fallback", () => {
    const quote = read("_includes/quote.html");
    assert.match(quote, /api\.web3forms\.com\/submit/);
    assert.match(quote, /name="botcheck"/);
    assert.match(quote, /access_key/);
    assert.match(quote, /form_key\.size > 0/);
    assert.match(quote, /Contact details are coming soon/);
  });

  it("builds the sticky bar from the phone and the quote label", () => {
    const bar = read("_includes/sticky-bar.html");
    assert.match(bar, /call_href/);
    assert.match(bar, /quote_href/);
    assert.match(bar, />\s*Call/);
    assert.match(bar, /quote_label/);
    const css = read("assets/css/site.css");
    assert.match(css, /a\.header-quote\s*\{[^}]*display:\s*none/);
    assert.match(css, /max-width:\s*47\.99rem/);
    assert.match(css, /safe-area-inset-bottom/);
    assert.match(css, /--sticky-offset/);
    assert.match(css, /min-height:\s*48px/);
    assert.match(css, /:focus-visible/);
    assert.doesNotMatch(css, /var\(--color-secondary\)/);
    assert.doesNotMatch(css, /var\(--color-accent\)/);
  });

  it("renders a service price only when one is filled in", () => {
    const base = { name: "Repairs", summary: "Fixes.", image: "" };
    for (const price of [undefined, null, "", "   "]) {
      const html = renderService({ ...base, price });
      assert.match(html, /Repairs/);
      assert.doesNotMatch(html, /card__price/, `price ${JSON.stringify(price)}`);
    }
    assert.match(renderService({ ...base, price: "From $40" }), /<p class="card__price">From \$40<\/p>/);
    assert.match(renderService({ ...base, price: 40 }), /<p class="card__price">40<\/p>/);
    const hostile = renderService({ ...base, price: "<script>x</script>" });
    assert.doesNotMatch(hostile, /<script>/);
    assert.match(hostile, /&lt;script&gt;/);
  });

  it("styles the price without the unchecked color roles", () => {
    const css = read("assets/css/site.css");
    const rule = css.match(/\.card__price\s*\{([^}]*)\}/);
    assert.ok(rule, ".card__price rule");
    assert.doesNotMatch(rule[1], /color/);
  });

  it("applies preset colors and fonts from the resolved niche", () => {
    const layout = read("_layouts/default.html");
    for (const mode of ["light", "dark"]) {
      assert.match(layout, new RegExp(`--color-bg:\\s*\\{\\{\\s*${mode}_bg\\s*\\}\\}`));
      assert.match(layout, new RegExp(`--color-text:\\s*\\{\\{\\s*${mode}_text\\s*\\}\\}`));
      assert.match(layout, new RegExp(`--color-cta:\\s*\\{\\{\\s*${mode}_cta\\s*\\}\\}`));
      assert.match(layout, new RegExp(`--color-cta-text:\\s*\\{\\{\\s*${mode}_cta_text\\s*\\}\\}`));
      assert.match(layout, new RegExp(`--color-link:\\s*\\{\\{\\s*${mode}_primary\\s*\\}\\}`));
    }
    assert.match(layout, /google_fonts_css/);
    assert.match(layout, /data-niche=/);
    assert.match(layout, /data-hero=/);
    const resolve = read("_includes/resolve.html");
    assert.match(resolve, /niche_map\.default/);
    assert.match(resolve, /tel_href/);
  });
});
