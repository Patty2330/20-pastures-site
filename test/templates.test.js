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

/** Render the product price include with real Liquid, one price per call. */
function renderPrice(price) {
  const script = [
    'require "liquid"',
    'require "json"',
    'source = File.read("_includes/price.html", encoding: "UTF-8")',
    'data = JSON.parse(STDIN.read.force_encoding("UTF-8"))',
    "print Liquid::Template.parse(source).render!(data)",
  ].join("\n");
  return execFileSync("bundle", ["exec", "ruby", "-e", script], {
    cwd: root,
    input: JSON.stringify({ include: price === undefined ? {} : { price } }),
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

  it("posts to Web3Forms only with a key, and never sends from a preview", () => {
    const form = read("_includes/contact-form.html");
    assert.match(form, /form_key\.size > 0/);
    const live = form.slice(0, form.indexOf("{%- elsif preview_on -%}"));
    const preview = form.slice(form.indexOf("{%- elsif preview_on -%}"), form.indexOf("{%- else -%}", form.indexOf("elsif preview_on")));
    assert.match(live, /api\.web3forms\.com\/submit/);
    assert.match(live, /name="botcheck"/);
    assert.match(live, /access_key/);
    assert.doesNotMatch(preview, /action=|web3forms|access_key/);
    assert.match(preview, /This is a preview\.<\/strong> Forms go live at launch\./);
    // The phone line shows only once a phone is confirmed.
    assert.match(preview, /\{% if call_href\.size > 0 %\} For now, text or call/);
    assert.match(preview, /<fieldset[^>]*disabled/);
    assert.match(preview, /data-preview-form/);
  });

  it("keeps the template free of the contractor sticky bar and local-business JSON-LD", () => {
    for (const gone of ["_includes/sticky-bar.html", "_includes/jsonld.html", "_includes/quote.html"]) {
      assert.equal(fs.existsSync(path.join(root, gone)), false, gone);
    }
    const layout = read("_layouts/default.html");
    assert.doesNotMatch(layout, /sticky-bar|jsonld|ld\+json/);
  });

  it("floats the phone tab bar above the safe area and pads the page for it", () => {
    const tabs = read("_includes/tabs.html");
    assert.match(tabs, /site\.data\.tabs/);
    assert.match(tabs, /aria-current="page"/);
    const css = read("assets/css/site.css");
    const base = css.match(/\n\.tabs\s*\{([^}]*)\}/)[1];
    assert.match(base, /position:\s*fixed/);
    assert.match(base, /safe-area-inset-bottom/);
    assert.match(css, /--bar-offset:\s*calc\([^;]*safe-area-inset-bottom/);
    assert.match(css, /\nbody\s*\{[^}]*padding-bottom:\s*var\(--bar-offset\)/);
    assert.match(css, /\n\.tabs a\s*\{[^}]*min-height:\s*56px/);
    assert.match(css, /min-height:\s*48px/);
    assert.match(css, /:focus-visible/);
    assert.doesNotMatch(css, /var\(--color-secondary\)/);
    assert.doesNotMatch(css, /var\(--color-accent\)/);
  });

  it("gives each of the seven phone tabs at least 44px of width at 320, 360, and 390px", () => {
    // Works out the tab width from the CSS: the viewport, less the bar's
    // left/right inset, its outline and padding, and the six gaps, split seven
    // ways. Under 22.4rem (358.4px) the narrow-phone block overrides the base.
    // test/tab-targets.test.js measures the same thing in a real browser.
    const css = read("assets/css/site.css");
    const px = (block, prop) => {
      const m = block.match(new RegExp(`(?:^|[;{\\s])${prop}:\\s*(-?[\\d.]+)(px|rem)?\\s*;`));
      if (!m) return null;
      return m[2] === "rem" ? Number(m[1]) * 16 : Number(m[1]);
    };
    const rule = (src, selector) => {
      const m = src.match(new RegExp(`(?:^|\\n)\\s*${selector.replace(/[.*[\]"=]/g, "\\$&")}\\s*\\{([^}]*)\\}`));
      return m ? m[1] : "";
    };
    const border = Number(css.match(/--line:\s*([\d.]+)px solid/)[1]);
    const narrowAt = css.indexOf("@media (max-width: 22.4rem) {");
    assert.ok(narrowAt > 0, "narrow-phone tab block");
    const narrowEnd = css.indexOf("\n}\n", narrowAt);
    const narrow = css.slice(narrowAt, narrowEnd);
    const base = {
      bar: rule(css.slice(0, narrowAt), ".tabs"),
      ul: rule(css.slice(0, narrowAt), ".tabs ul"),
      a: rule(css.slice(0, narrowAt), ".tabs a"),
    };
    const small = { bar: rule(narrow, ".tabs"), ul: rule(narrow, ".tabs ul"), a: rule(narrow, ".tabs a") };
    const pick = (useNarrow, part, prop) =>
      (useNarrow ? px(small[part], prop) : null) ?? px(base[part], prop) ?? 0;
    for (const vw of [320, 360, 390]) {
      const n = vw < 22.4 * 16;
      const inner =
        vw -
        pick(n, "bar", "left") -
        pick(n, "bar", "right") -
        2 * border -
        2 * pick(n, "bar", "padding") -
        6 * pick(n, "ul", "gap");
      const width = inner / 7;
      assert.ok(width >= 44, `${vw}px: each tab is ${width.toFixed(2)}px wide, under 44px`);
      assert.ok(pick(n, "a", "min-height") >= 44, `${vw}px: tab min-height under 44px`);
    }
    // Desktop pill targets stay at least 44px tall.
    assert.match(css, /@media \(min-width: [\d.]+rem\) \{[\s\S]*?\n  \.tabs a \{[^}]*min-height:\s*46px/);
  });

  it("draws an icon for every tab, including Kids Program", () => {
    const icons = read("_includes/icon.html");
    const tabs = require("../scripts/lib/yaml").loadYamlFile(path.join(root, "_data", "tabs.yml"));
    assert.equal(tabs.length, 7);
    for (const tab of tabs) {
      assert.match(icons, new RegExp(`when "${tab.icon}"`), tab.icon);
    }
    assert.equal(tabs.find((t) => t.url === "/kids-program/").icon, "kids");
    assert.doesNotMatch(icons, /when "truck"/, "no delivery truck icon");
  });

  it("keeps the order list and donate button from sending or paying", () => {
    const js = read("assets/js/site.js");
    assert.doesNotMatch(js, /sms:|tel:|mailto:|fetch\(|XMLHttpRequest|sendBeacon|\.submit\(/);
    const shop = read("shop.html");
    assert.doesNotMatch(shop, /sms_href|call_href \}\}|data-order-send/);
    assert.match(shop, /aria-disabled="true">Online ordering coming soon<\/button>/);
    const kids = read("kids-program.html");
    assert.match(kids, /<button[^>]*type="button"[^>]*aria-disabled="true"/);
    assert.doesNotMatch(kids, /<form|href="[^"]*donat/i);
  });

  it("renders a product price only when one is filled in", () => {
    for (const price of [undefined, null, "", "   "]) {
      const html = renderPrice(price);
      assert.match(html, /Price coming soon/, `price ${JSON.stringify(price)}`);
      assert.doesNotMatch(html, /class="product__price">/, `price ${JSON.stringify(price)}`);
    }
    assert.match(renderPrice("From $40"), /<p class="product__price">From \$40<\/p>/);
    assert.match(renderPrice(40), /<p class="product__price">40<\/p>/);
    const hostile = renderPrice("<script>x</script>");
    assert.doesNotMatch(hostile, /<script>/);
    assert.match(hostile, /&lt;script&gt;/);
  });

  it("styles the price without the unchecked color roles", () => {
    const css = read("assets/css/site.css");
    const rule = css.match(/\.product__price\s*\{([^}]*)\}/);
    assert.ok(rule, ".product__price rule");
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
    assert.match(layout, /preset\.fonts\.self_hosted/);
    assert.match(layout, /font-display: swap/);
    assert.match(layout, /data-niche=/);
    assert.match(layout, /data-hero=/);
    const resolve = read("_includes/resolve.html");
    assert.match(resolve, /niche_map\.default/);
    assert.match(resolve, /tel_href/);
  });
});
