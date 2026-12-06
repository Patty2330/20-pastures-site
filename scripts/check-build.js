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

const publicPages = ["index.html", "contact/index.html", "thanks/index.html", "404.html"];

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
  assert.ok(script < head.indexOf("/assets/css/site.css"), `${where}: theme script before CSS`);
  assert.match(head, /<meta name="color-scheme" content="light dark">/, where);
  assert.equal((head.match(/<meta name="theme-color"/g) || []).length, 2, `${where}: theme-color`);
  assert.match(html, /<script src="\/assets\/js\/theme\.js" defer><\/script>/, where);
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
  const phone = field(data, "phone");
  const niche = field(data, "niche");
  let html = readSite("index.html");
  const preset = JSON.parse(
    fs.readFileSync(path.join(root, "design", "presets", `${niche}.json`), "utf8")
  );
  const pal = paletteMap(preset);

  assert.match(html, new RegExp(`data-niche="${niche}"`));
  assert.match(html, /data-layout="service"/);
  assert.match(html, /data-hero="panel"/);
  assert.ok(html.includes(telHref(phone)), "home tel link");
  assert.ok(html.includes(name));
  assert.ok(html.includes("sticky-bar"));
  assert.ok(html.includes("Get a quote"));
  assert.ok(html.includes(`Call ${name} and tell us what you need.`));
  assert.ok(!html.includes("api.web3forms.com"));
  assert.ok(!html.includes("botcheck"));
  assert.ok(!html.includes("footer-credit"));
  assert.ok(html.toLowerCase().includes(pal.background.toLowerCase()));
  assert.ok(html.toLowerCase().includes(pal.text.toLowerCase()));
  assert.ok(html.toLowerCase().includes(pal.cta.toLowerCase()));
  assert.ok(html.includes("fonts.googleapis.com"));
  assert.ok(html.includes("display=swap"));
  assertNoAgency(html, "home");
  const surface = map.variants[niche].surface;
  for (const rel of publicPages) {
    assertTheme(readSite(rel), rel, preset, surface);
  }
  assert.ok(built("assets/js/theme.js"), "theme script is published");
  const priced = (data.services || []).filter((service) => String(service.price ?? "").trim());
  assert.equal((html.match(/class="card__price"/g) || []).length, priced.length, "price lines");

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
  assert.match(contact, /id="quote"/);
  assert.ok(contact.includes(telHref(phone)));
  assertNoAgency(contact, "contact");
  assert.ok(fs.existsSync(path.join(root, "_site", "404.html")));

  const css = readSite("assets/css/site.css");
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /--sticky-offset/);
  assert.match(css, /min-height:\s*48px/);
  assert.match(css, /max-width:\s*47\.99rem/);

  execFileSync(
    "node",
    [
      "scripts/new-site.js",
      "--niche",
      "auto-detailing",
      "--name",
      "Night Shift Detail",
      "--phone",
      "(555) 555-0199",
      "--out",
      sitePath,
    ],
    { cwd: root }
  );
  build();
  html = readSite("index.html");
  const dark = JSON.parse(
    fs.readFileSync(path.join(root, "design", "presets", "auto-detailing.json"), "utf8")
  );
  const darkPal = paletteMap(dark);
  assert.match(html, /data-niche="auto-detailing"/);
  assert.match(html, /data-hero="showroom"/);
  assert.match(html, /data-layout="studio"/);
  assert.match(html, /surface-dark/);
  assert.ok(html.includes("tel:5555550199"));
  assert.ok(html.toLowerCase().includes(darkPal.background.toLowerCase()));
  assert.ok(html.toLowerCase().includes(dark.cta_text.toLowerCase()));
  assert.ok(html.includes("display=swap"));
  assertNoAgency(html, "detailing");
  for (const rel of publicPages) {
    assertTheme(readSite(rel), `detailing ${rel}`, dark, "dark");
  }

  const withKey = fs
    .readFileSync(sitePath, "utf8")
    .replace('access_key: ""', 'access_key: "REPLACE_WITH_WEB3FORMS_KEY"')
    .replace('price: ""', 'price: "PRICE_SENTINEL"');
  fs.writeFileSync(sitePath, withKey);
  build();
  html = readSite("index.html");
  assert.ok(html.includes("https://api.web3forms.com/submit"));
  assert.ok(html.includes('name="botcheck"'));
  assert.ok(html.includes("REPLACE_WITH_WEB3FORMS_KEY"));
  assert.ok(html.includes('type="checkbox"'));
  assert.ok(html.includes('<p class="card__price">PRICE_SENTINEL</p>'));
} finally {
  fs.writeFileSync(sitePath, original);
  build();
}

const restored = readSite("index.html");
assert.ok(!restored.includes("REPLACE_WITH_WEB3FORMS_KEY"));
assert.ok(!restored.includes("Night Shift Detail"));
assert.ok(!restored.includes("PRICE_SENTINEL"));
assert.equal(status(root), editorAtStart);
process.stdout.write("check-build ok\n");
