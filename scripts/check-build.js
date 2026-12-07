"use strict";

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { paletteMap } = require("./lib/contrast");
const { telHref } = require("./lib/phone");
const { loadYaml } = require("./lib/yaml");
const { loadPin, status } = require("./lib/self-edit");
const { modePalette } = require("./lib/modes");

const root = path.join(__dirname, "..");
const map = JSON.parse(fs.readFileSync(path.join(root, "_data", "niche_map.json"), "utf8"));
const sitePath = path.join(root, "_data", "site.yml");
const original = fs.readFileSync(sitePath);
const productsPath = path.join(root, "_data", "products.yml");
const originalProducts = fs.readFileSync(productsPath);
const baseurl = loadYaml(fs.readFileSync(path.join(root, "_config.yml"), "utf8")).baseurl || "";

function build() {
  execFileSync("bundle", ["exec", "jekyll", "build"], {
    cwd: root,
    stdio: "inherit",
  });
}

function readSite(rel) {
  return fs.readFileSync(path.join(root, "_site", rel), "utf8");
}

function field(site, key) {
  if (!site[key]) throw new Error(`Missing ${key} in site.yml`);
  return String(site[key]);
}

function built(rel) {
  return fs.existsSync(path.join(root, "_site", rel));
}

function assertPrivateFolders() {
  assert.ok(!built("self-edit"), "_site/self-edit must not be published");
  assert.ok(!built("docs"), "_site/docs must not be published");
}

function selfEdit(...args) {
  execFileSync("node", ["scripts/self-edit.js", ...args], { cwd: root, stdio: "inherit" });
}

function assertEditor() {
  const page = readSite("admin/index.html");
  const pin = loadPin();
  assert.match(page, /<meta name="robots" content="noindex, nofollow">/);
  assert.ok(page.includes(`src="${pin.url}" integrity="${pin.integrity}" crossorigin="anonymous"`));
  assert.ok(!/theme\.js|data-theme|theme-toggle/.test(page), "editor page has no theme code");
  const config = loadYaml(readSite("admin/config.yml"));
  assert.equal(config.backend.name, "github");
  assert.equal(config.collections[0].files[0].file, "_data/site.yml");
  assertPrivateFolders();
}

const publicPages = [
  "index.html",
  "shop/index.html",
  "events/index.html",
  "about/index.html",
  "kids-program/index.html",
  "pickup/index.html",
  "pickup-delivery/index.html",
  "contact/index.html",
  "privacy/index.html",
  "terms/index.html",
  "credits/index.html",
  "thanks/index.html",
  "404.html",
];

/** Header toggle, no-flash head script, and both color modes on a built page. */
function assertTheme(html, where, preset, surface) {
  const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
  assert.match(
    header,
    /<button type="button" class="theme-toggle" data-theme-toggle aria-label="Switch to (dark|light) mode">/,
    `${where}: header toggle`
  );
  const head = html.slice(0, html.indexOf("</head>"));
  const script = head.indexOf('localStorage.getItem("theme")');
  assert.ok(script > 0, `${where}: inline theme script in head`);
  assert.ok(script < head.indexOf(`${baseurl}/assets/css/site.css`), `${where}: theme script before CSS`);
  assert.match(head, /<meta name="color-scheme" content="light dark">/, where);
  assert.equal((head.match(/<meta name="theme-color"/g) || []).length, 2, `${where}: theme-color`);
  assert.ok(html.includes(`<script src="${baseurl}/assets/js/theme.js" defer></script>`), `${where}: theme.js`);
  const lower = head.toLowerCase();
  for (const mode of ["light", "dark"]) {
    const colors = modePalette(preset, surface, mode);
    for (const role of ["background", "text", "primary", "cta", "cta_text"]) {
      assert.ok(lower.includes(colors[role].toLowerCase()), `${where}: ${mode} ${role}`);
    }
  }
  const darkBlock = head.match(/:root\[data-theme="dark"\] \{([^}]*)\}/);
  assert.ok(darkBlock, `${where}: dark block`);
  const dark = modePalette(preset, surface, "dark");
  assert.match(darkBlock[1], new RegExp(`--color-bg: ${dark.background}`, "i"), where);
  assert.match(darkBlock[1], new RegExp(`--color-cta-text: ${dark.cta_text}`, "i"), where);
  assert.ok(!/decap/i.test(html), `${where}: no editor script`);
}

function assertNoAgency(html, where) {
  const agency = ["Gate", "way Web"].join("");
  const river = ["Red", " River"].join("");
  assert.doesNotMatch(html, new RegExp(agency, "i"), where);
  assert.doesNotMatch(html, new RegExp(river, "i"), where);
}

// A client site may already have the editor on. Never overwrite or remove it.
const editorAtStart = status(root);

try {
  build();
  assertPrivateFolders();

  const data = loadYaml(original.toString("utf8"));
  const name = field(data, "name");
  // The phone may be empty while the owner has not confirmed it. Then no
  // call or text link may render anywhere.
  const phone = String(data.phone || "");
  const niche = field(data, "niche");
  let html = readSite("index.html");
  const preset = JSON.parse(
    fs.readFileSync(path.join(root, "design", "presets", `${niche}.json`), "utf8")
  );
  const pal = paletteMap(preset);

  const variant = map.variants[niche];
  assert.match(html, new RegExp(`data-niche="${niche}"`));
  assert.match(html, new RegExp(`data-layout="${variant.layout}"`));
  assert.match(html, new RegExp(`data-hero="${variant.hero}"`));
  if (phone) {
    assert.ok(html.includes(telHref(phone)), "home tel link");
    assert.ok(html.includes(telHref(phone).replace("tel:", "sms:")), "home sms link");
  } else {
    assert.ok(!/tel:|sms:/.test(html), "no call or text link without a confirmed phone");
  }
  assert.ok(html.includes(name));
  assert.ok(!html.includes("sticky-bar"), "no contractor sticky bar");
  assert.ok(!html.includes("Get a quote"), "no quote copy");
  assert.ok(!html.includes("ld+json"), "no local-business JSON-LD");
  assert.ok(!html.includes("api.web3forms.com"));
  assert.ok(!html.includes("botcheck"));
  assert.ok(!html.includes("footer-credit"));
  assert.ok(html.toLowerCase().includes(pal.background.toLowerCase()));
  assert.ok(html.toLowerCase().includes(pal.text.toLowerCase()));
  assert.ok(html.toLowerCase().includes(pal.cta.toLowerCase()));
  if (preset.fonts.google_fonts_css) {
    assert.ok(html.includes("fonts.googleapis.com"));
    assert.ok(html.includes("display=swap"));
  } else {
    assert.ok(!html.includes("fonts.googleapis.com"), "fonts are self-hosted");
    for (const face of preset.fonts.self_hosted) {
      assert.ok(html.includes(`url("${baseurl}${face.file}")`), face.file);
      assert.ok(built(face.file.slice(1)), `${face.file} is published`);
    }
    assert.match(html, /font-display: swap/);
  }
  assertNoAgency(html, "home");
  const surface = variant.surface;
  for (const rel of publicPages) {
    const page = readSite(rel);
    assertTheme(page, rel, preset, surface);
    assertNoAgency(page, rel);
    assert.match(page, /<meta name="robots" content="noindex, nofollow">/, `${rel}: noindex`);
    assert.match(page, /<nav class="tabs" aria-label="Main">/, `${rel}: tab bar`);
  }
  assert.ok(built("assets/js/theme.js"), "theme script is published");
  assert.ok(built("assets/js/site.js"), "order-list script is published");
  const shop = readSite("shop/index.html");
  const products = loadYaml(originalProducts.toString("utf8")).products || [];
  const priced = products.filter((product) => String(product.price ?? "").trim());
  assert.equal((shop.match(/<p class="product__price">/g) || []).length, priced.length, "price lines");

  if (editorAtStart === "off") {
    assert.ok(!built("admin"), "_site/admin must not exist while self-edit is off");
    try {
      selfEdit(
        "on",
        "--repo", "acme/site",
        "--branch", "main",
        "--site-url", "https://example.com",
        "--auth-url", "https://auth.example.com"
      );
      build();
      assertEditor();
    } finally {
      selfEdit("off");
    }
    build();
    assert.ok(!built("admin"), "_site/admin must be gone after off");
  } else if (editorAtStart === "on") {
    assertEditor();
  }

  const contact = readSite("contact/index.html");
  assert.match(contact, /id="message"/);
  assert.match(contact, /<fieldset class="contact-form__fields" disabled>/);
  assert.match(contact, /This is a preview\./);
  if (phone) assert.ok(contact.includes(telHref(phone)));
  else assert.ok(!/tel:|sms:/.test(contact), "contact has no call or text link");
  assert.ok(fs.existsSync(path.join(root, "_site", "404.html")));

  const css = readSite("assets/css/site.css");
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /--bar-offset/);
  assert.match(css, /min-height:\s*48px/);
  assert.match(css, /min-height:\s*56px/);

  // This repo is one client's site, so the template's second-niche rebuild
  // (auto-detailing) is not run here. A launch key and a real price still
  // have to render: switch both on, rebuild, then restore the files.
  const withKey = original
    .toString("utf8")
    .replace('access_key: ""', 'access_key: "REPLACE_WITH_WEB3FORMS_KEY"');
  assert.notEqual(withKey, original.toString("utf8"), "site.yml has an empty access_key");
  fs.writeFileSync(sitePath, withKey);
  const withPrice = originalProducts.toString("utf8").replace('price: ""', 'price: "PRICE_SENTINEL"');
  assert.notEqual(withPrice, originalProducts.toString("utf8"), "products.yml has an empty price");
  fs.writeFileSync(productsPath, withPrice);
  build();
  html = readSite("contact/index.html");
  assert.ok(html.includes("https://api.web3forms.com/submit"));
  assert.ok(html.includes('name="botcheck"'));
  assert.ok(html.includes("REPLACE_WITH_WEB3FORMS_KEY"));
  assert.ok(html.includes('type="checkbox"'));
  assert.ok(!html.includes("data-preview-form"));
  assert.ok(readSite("shop/index.html").includes('<p class="product__price">PRICE_SENTINEL</p>'));
} finally {
  fs.writeFileSync(sitePath, original);
  fs.writeFileSync(productsPath, originalProducts);
  build();
}

const restored = readSite("contact/index.html");
assert.ok(!restored.includes("REPLACE_WITH_WEB3FORMS_KEY"));
assert.ok(!readSite("shop/index.html").includes("PRICE_SENTINEL"));
assert.ok(restored.includes("data-preview-form"));
assert.equal(status(root), editorAtStart);
process.stdout.write("check-build ok\n");
