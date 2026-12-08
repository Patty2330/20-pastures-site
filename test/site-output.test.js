"use strict";

// Builds the site (JEKYLL_ENV=production) into a temp folder and checks the
// HTML a visitor gets: preview markers, facts-only output (no unconfirmed
// phone, place, or social link; no chicken; no delivery or shipping; no
// prices or payments), the seven tabs, the theme toggle, the placeholder
// pages, stock-photo labels and credits, the pinned farm photos, and that
// every internal link carries the baseurl and resolves to a built file.
// Business details come from _data, so no business name is written here.

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { loadYamlFile } = require("../scripts/lib/yaml");

const root = path.join(__dirname, "..");
const data = (name) => loadYamlFile(path.join(root, "_data", `${name}.yml`));
const config = loadYamlFile(path.join(root, "_config.yml"));
const baseurl = config.baseurl || "";
const site = data("site");
const farm = data("farm");
const tabs = data("tabs");
const products = data("products").products;

// Built page -> its tab URL (null when the page is not a tab).
const PAGES = {
  "index.html": "/",
  "shop/index.html": "/shop/",
  "kids-program/index.html": "/kids-program/",
  "events/index.html": "/events/",
  "about/index.html": "/about/",
  "pickup/index.html": "/pickup/",
  "contact/index.html": "/contact/",
  "privacy/index.html": null,
  "terms/index.html": null,
  "credits/index.html": null,
  "thanks/index.html": null,
  "404.html": null,
  // Old link only: forwards to /pickup/.
  "pickup-delivery/index.html": null,
};

const TAB_ORDER = [
  ["Home", "/"],
  ["Shop", "/shop/"],
  ["Kids Program", "/kids-program/"],
  ["Events", "/events/"],
  ["About", "/about/"],
  ["Pickup", "/pickup/"],
  ["Contact", "/contact/"],
];

// The farm's own photos stay byte-for-byte unchanged. These match
// /workspace/20p-4a/farm-photos.sha256 on the build box (checked when present).
const FARM_PHOTOS = {
  "cattle.jpg": "e19b365629f68190cb41912a7c7683c8e0f131c534877e0565d911e58a170ede",
  "eggs.jpg": "6838817063e5aed0867eea8e3216e565669e4b7eecc17fc7a92951d65feed90c",
  "logo.jpg": "9e791be978e3196a3b6fdb2fe9c0bb3f8e5375b852d7a94af5345e5432231a09",
  "piglets.jpg": "5ea9e0f424fc143ef4e88f3d467dc96f522f810d138505cd97abef14f6cf690d",
  "rooster.jpg": "f5f7bec68086f7752f3ea35c999c055ec4d7fdb884c1918af665675daf7041be",
};
const FARM_PIN_FILE = "/workspace/20p-4a/farm-photos.sha256";
const STUDIO_URL = "https://twoforksstudio.com";

let dest;
const html = {};

function decode(text) {
  return text.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

function escapeRe(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function walk(dir, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, found);
    else found.push(full);
  }
  return found;
}

const textFiles = () => walk(dest).filter((f) => /\.(html|css|js|xml|txt|json)$/.test(f));

before(() => {
  dest = fs.mkdtempSync(path.join(os.tmpdir(), "site-output-"));
  execFileSync("bundle", ["exec", "jekyll", "build", "--quiet", "--destination", dest], {
    cwd: root,
    env: { ...process.env, JEKYLL_ENV: "production" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (const rel of Object.keys(PAGES)) {
    html[rel] = fs.readFileSync(path.join(dest, rel), "utf8");
  }
});

after(() => {
  if (dest) fs.rmSync(dest, { recursive: true, force: true });
});

describe("built site", () => {
  it("builds exactly the expected pages (no sitemap or admin)", () => {
    const pages = walk(dest)
      .filter((f) => f.endsWith(".html") || f.endsWith(".xml"))
      .map((f) => path.relative(dest, f))
      .sort();
    assert.deepEqual(pages, Object.keys(PAGES).sort());
  });

  it("marks every page noindex and puts the studio credit and policy links in the footer", () => {
    assert.equal(farm.preview.enabled, true, "this repo is a preview");
    for (const [rel, page] of Object.entries(html)) {
      const head = page.slice(0, page.indexOf("</head>"));
      assert.match(head, /<meta name="robots" content="noindex, nofollow">/, rel);
      assert.doesNotMatch(head, /rel="canonical"/, rel);
      const footer = page.slice(page.indexOf("<footer"));
      assert.ok(footer.includes(`<a href="${STUDIO_URL}">Built by Two Forks Studio</a>`), `${rel}: studio credit`);
      assert.doesNotMatch(page, /Preview site by/, `${rel}: old credit wording`);
      for (const slug of ["privacy", "terms", "credits"]) {
        assert.ok(footer.includes(`href="${baseurl}/${slug}/"`), `${rel}: footer ${slug} link`);
      }
      assert.match(footer, /Stock photos from Unsplash/, `${rel}: stock photo note`);
    }
  });

  it("keeps out invented places, email, prices, form services, analytics, and outside requests", () => {
    for (const file of walk(dest).filter((f) => /\.(html|css|js)$/.test(f))) {
      const rel = path.relative(dest, file);
      const text = fs.readFileSync(file, "utf8");
      assert.doesNotMatch(text, /Clarksville|Tennessee|\bTN\b/i, rel);
      assert.doesNotMatch(text, /web3forms/i, rel);
      assert.doesNotMatch(text, /\$\s?\d/, `${rel}: price`);
      assert.doesNotMatch(text, /googletagmanager|google-analytics|goatcounter|plausible/i, rel);
      assert.doesNotMatch(text, /fonts\.googleapis|fonts\.gstatic|images\.unsplash|picsum/i, rel);
      assert.doesNotMatch(text, /ld\+json|schema\.org/i, rel);
      if (rel.endsWith(".html")) {
        assert.doesNotMatch(text, /\$/, `${rel}: dollar sign`);
        assert.doesNotMatch(text, /<form[^>]*\saction=/i, `${rel}: form action`);
        assert.doesNotMatch(text, /<(script|link|img|iframe)[^>]*\s(src|href)="(https?:)?\/\//i, `${rel}: outside asset`);
        assert.doesNotMatch(text, /\b(organic|grass-fed|pasture-raised|certified|awards?|since \d{4}|followers|reviews?|testimonials?)\b/i, rel);
      }
    }
  });

  it("publishes no unconfirmed contact details: phone, place, Facebook, or email", () => {
    for (const file of textFiles()) {
      const rel = path.relative(dest, file);
      const text = fs.readFileSync(file, "utf8");
      assert.doesNotMatch(text, /tel:/i, `${rel}: tel link`);
      assert.doesNotMatch(text, /sms:/i, `${rel}: sms link`);
      assert.doesNotMatch(text, /mailto:/i, `${rel}: mailto link`);
      assert.doesNotMatch(text, /612[\s.)-]*405/, `${rel}: unconfirmed phone`);
      assert.doesNotMatch(text, /Minnesota/i, `${rel}: unconfirmed state`);
      assert.doesNotMatch(text, /facebook\.com/i, `${rel}: Facebook link`);
    }
    assert.equal(site.phone, "", "phone stays empty until the owner confirms it");
    assert.equal(site.address.region, "", "region stays empty until the owner confirms it");
    assert.equal(site.email, "", "no email until the owner gives one");
    assert.equal(farm.facebook_url, "", "Facebook stays empty until the owner confirms it");
    assert.match(farm.contact_placeholder, /coming soon/i);
    assert.match(html["contact/index.html"], new RegExp(escapeRe(farm.contact_placeholder)));
    for (const rel of Object.keys(PAGES)) {
      assert.doesNotMatch(html[rel], /class="order-strip"|class="order-card"/, `${rel}: no phone order blocks`);
    }
  });

  it("says nothing about chicken anywhere on the built site", () => {
    for (const file of walk(dest)) {
      const rel = path.relative(dest, file);
      assert.doesNotMatch(rel, /chicken/i, rel);
    }
    for (const file of textFiles()) {
      assert.doesNotMatch(fs.readFileSync(file, "utf8"), /chicken/i, path.relative(dest, file));
    }
    assert.ok(products.every((p) => !/chicken/i.test(JSON.stringify(p))), "products.yml");
  });

  it("mentions no delivery or shipping on any public page", () => {
    for (const file of textFiles()) {
      const rel = path.relative(dest, file);
      // The old /pickup-delivery/ slug is only a folder name; ignore it if it shows up in a URL.
      const text = fs.readFileSync(file, "utf8").replace(/\/pickup-delivery\//g, "/");
      assert.doesNotMatch(text, /deliver(y|ies)|shipping|\bship(ped|s)?\b/i, rel);
    }
  });

  it("takes no payments and links to no payment or donation service", () => {
    for (const file of walk(dest).filter((f) => /\.(html|js)$/.test(f))) {
      const rel = path.relative(dest, file);
      const text = fs.readFileSync(file, "utf8");
      assert.doesNotMatch(text, /\bstripe\b|stripe\.com|paypal|venmo|cash\.app|gofundme|givebutter|donorbox|square\.link/i, rel);
      for (const [, href] of text.matchAll(/\s(?:href|action|formaction)="([^"]*)"/g)) {
        assert.doesNotMatch(href, /checkout|donat|\bpay/i, `${rel}: ${href}`);
      }
      assert.doesNotMatch(text, /\$500|care plan/i, `${rel}: studio pricing`);
    }
  });

  it("has the seven tabs in order on every page and marks the current one", () => {
    assert.deepEqual(tabs.map((t) => [t.title, t.url]), TAB_ORDER);
    assert.equal(tabs.find((t) => t.url === "/kids-program/").short, "Kids");
    for (const [rel, page] of Object.entries(html)) {
      const nav = page.match(/<nav class="tabs" aria-label="Main">([\s\S]*?)<\/nav>/);
      assert.ok(nav, `${rel}: tab nav`);
      const links = [...nav[1].matchAll(/<a href="([^"]+)" aria-label="([^"]+)"( aria-current="page")?>/g)];
      assert.deepEqual(
        links.map((m) => [m[1], decode(m[2])]),
        TAB_ORDER.map(([title, url]) => [baseurl + url, title]),
        rel
      );
      const current = links.filter((m) => m[3]).map((m) => m[1]);
      assert.deepEqual(current, PAGES[rel] ? [baseurl + PAGES[rel]] : [], `${rel}: aria-current`);
      assert.equal((nav[1].match(/<svg class="icon"/g) || []).length, 7, `${rel}: tab icons`);
      assert.equal((page.match(/<h1[\s>]/g) || []).length, 1, `${rel}: one h1`);
      assert.match(page, /<a class="skip" href="#content">/, `${rel}: skip link`);
      assert.match(page, /<main id="content"/, `${rel}: skip target`);
    }
  });

  it("puts the light/dark toggle in the header and the theme script in the head on every page", () => {
    for (const [rel, page] of Object.entries(html)) {
      const header = page.slice(page.indexOf("<header"), page.indexOf("</header>"));
      assert.match(header, /<button type="button" class="theme-toggle" data-theme-toggle aria-label="Switch to dark mode">/, rel);
      const head = page.slice(0, page.indexOf("</head>"));
      assert.ok(head.indexOf('localStorage.getItem("theme")') > 0, rel);
      assert.ok(head.indexOf('localStorage.getItem("theme")') < head.indexOf(`${baseurl}/assets/css/site.css`), rel);
      assert.ok(page.includes(`<script src="${baseurl}/assets/js/theme.js" defer></script>`), rel);
    }
  });

  it("opts in to view transitions inline at the top of <head> and keeps forwarding pages out of them", () => {
    // From site.css the opt-in lost a race with the stylesheet load on
    // phones, and Chrome aborted the transition with a page error. Both
    // pages of a navigation must opt in, so a forwarding page opts out and
    // every other page skips its transition when leaving for one.
    // test/view-transition-browser.test.js checks the behavior in Chromium.
    const css = fs.readFileSync(path.join(dest, "assets", "css", "site.css"), "utf8");
    assert.ok(!/@view-transition/.test(css), "site.css has a @view-transition rule; keep the opt-in in the layout");
    const forwards = Object.keys(html).filter((rel) => html[rel].includes('http-equiv="refresh"'));
    assert.deepEqual(forwards, ["pickup-delivery/index.html"]);
    const forwardUrls = forwards.map((rel) => `${baseurl}/${rel.slice(0, -"index.html".length)}`);
    for (const [rel, page] of Object.entries(html)) {
      const head = page.slice(0, page.indexOf("</head>"));
      const rules = head.match(/@view-transition \{[^}]*\}/g) || [];
      if (forwards.includes(rel)) {
        assert.deepEqual(rules, ["@view-transition { navigation: none; }"], `${rel}: forwarding page opts out`);
        assert.doesNotMatch(head, /pageswap/, rel);
        continue;
      }
      assert.deepEqual(rules, ["@view-transition { navigation: auto; }"], `${rel}: one opt-in`);
      const optIn = head.indexOf(
        "<style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>"
      );
      assert.ok(optIn > 0, `${rel}: opts in only when motion is allowed`);
      assert.ok(optIn < head.indexOf('<meta name="viewport"'), `${rel}: opt-in before the viewport meta`);
      assert.ok(optIn < head.indexOf(`${baseurl}/assets/css/site.css`), `${rel}: opt-in before site.css`);
      const skip = head.match(/addEventListener\("pageswap"[\s\S]*?skipTransition\(\);[\s\S]*?\}\)\((\[[^\]]*\])\);/);
      assert.ok(skip, `${rel}: skips the transition when leaving for a forwarding page`);
      assert.deepEqual(JSON.parse(skip[1]), forwardUrls, `${rel}: forwarding page list`);
    }
  });

  it("asks for order-list quantities in text fields the script can read", () => {
    // A number field hid a typed "." from the script ("1.5" read as 15).
    // assets/js/site.js accepts only whole numbers; the rest falls back.
    const shop = html["shop/index.html"];
    const fields = [...shop.matchAll(/<input[^>]*data-order-qty="([a-z0-9-]+)"[^>]*>/g)];
    assert.deepEqual(fields.map((m) => m[1]), ["pork", "beef", "eggs"]);
    for (const [tag] of fields) {
      assert.match(tag, /type="text"/, tag);
      assert.match(tag, /inputmode="numeric"/, tag);
      assert.match(tag, /pattern="\[0-9\]\*"/, tag);
    }
    assert.doesNotMatch(shop, /type="number"/);
  });

  it("prefixes every internal link with the baseurl, and each one resolves", () => {
    assert.match(baseurl, /^\/[a-z0-9-]+$/);
    for (const [rel, page] of Object.entries(html)) {
      const refs = [...page.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((m) => decode(m[1]));
      refs.push(...[...page.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]));
      refs.push(...[...page.matchAll(/http-equiv="refresh" content="\d+; url=([^"]+)"/g)].map((m) => m[1]));
      for (const ref of refs) {
        if (/^(https?:|#)/.test(ref)) continue;
        assert.ok(ref.startsWith(`${baseurl}/`), `${rel}: ${ref} has no baseurl`);
        let target = ref.slice(baseurl.length).split("#")[0].split("?")[0];
        if (target.endsWith("/")) target += "index.html";
        assert.ok(fs.existsSync(path.join(dest, target)), `${rel}: ${ref} does not resolve`);
      }
    }
  });

  it("has a Kids Program page with a placeholder donate button that cannot pay", () => {
    const kids = html["kids-program/index.html"];
    assert.match(kids, /<title>Kids Program — /);
    assert.match(kids, /<h1>Kids Program<\/h1>/);
    assert.match(kids, /coming soon/i);
    const buttons = [...kids.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].filter((m) => /Donat/i.test(m[1]));
    assert.equal(buttons.length, 1, "one donate button");
    const [button, label] = buttons[0];
    assert.equal(label, "Donations coming soon");
    assert.match(button, /type="button"/);
    assert.match(button, /aria-disabled="true"/);
    assert.doesNotMatch(button, /onclick|formaction|data-/);
    assert.doesNotMatch(kids, /<form/i, "no form on the kids page");
    assert.doesNotMatch(kids, /<a\b[^>]*>[^<]*Donat/i, "donate is not a link");
    assert.ok(kids.includes(`src="${baseurl}/images/stock/stock-kids-goat.jpg"`));
    assert.match(kids, /<span class="sample-label">Sample photo<\/span>/);
    assert.match(kids, /Photo: [^<]+ \/ Unsplash/);
    // Visible copy (not the photo credit) has no numbers beyond the business name.
    const main = kids.slice(kids.indexOf("<main"), kids.indexOf("</main>"));
    const copy = main
      .replace(/<figure[\s\S]*?<\/figure>/, "")
      .replace(/<[^>]+>/g, " ")
      .split(site.name)
      .join(" ");
    assert.doesNotMatch(copy, /\d/, "no invented dates, ages, prices, or counts");
  });

  it("names the Pickup page and says pickups are as scheduled, with times to come", () => {
    const pickup = html["pickup/index.html"];
    assert.match(pickup, /<title>Pickup — /);
    assert.match(pickup, /<h1>Pickup<\/h1>/);
    assert.ok(pickup.includes("Pickups are as scheduled."));
    assert.match(pickup, /Pickup days and times:<\/strong> coming soon\./);
    assert.doesNotMatch(pickup, /maps\.google|<iframe|class="hours"/i, "no map or invented hours");
    const stub = html["pickup-delivery/index.html"];
    assert.ok(stub.includes(`<meta http-equiv="refresh" content="0; url=${baseurl}/pickup/">`));
    assert.ok(stub.includes(`href="${baseurl}/pickup/"`));
  });

  it("shows Pork, Beef, and Eggs as placeholder cards with labeled stock photos", () => {
    const shop = html["shop/index.html"];
    assert.match(shop, /Products and prices coming soon\./);
    assert.deepEqual(products.map((p) => p.name), ["Pork", "Beef", "Eggs"]);
    const cards = [...shop.matchAll(/<li class="product" id="product-([a-z0-9-]+)">([\s\S]*?)<\/li>/g)];
    assert.deepEqual(cards.map((c) => c[1]), ["pork", "beef", "eggs"]);
    for (const [, id, card] of cards) {
      assert.match(card, /class="chip chip--ask"[\s\S]*Coming soon/, id);
      assert.match(card, /Price coming soon/, id);
      assert.match(card, new RegExp(`src="${baseurl}/images/stock/stock-${id}\\.jpg"`), `${id}: stock photo`);
      assert.match(card, /<span class="sample-label">Sample photo<\/span>/, `${id}: sample label`);
      assert.match(card, /Photo: [^<]+ \/ Unsplash/, `${id}: photo credit`);
      assert.doesNotMatch(card, /Text to order/, `${id}: no text link`);
    }
    assert.match(shop, /id="order"/);
    const send = shop.match(/<button[^>]*>Online ordering coming soon<\/button>/);
    assert.ok(send, "send step is a placeholder");
    assert.match(send[0], /aria-disabled="true"/);
    assert.doesNotMatch(shop, /data-order-send|data-sms/);
  });

  it("switches the contact form off with the preview note and contact placeholder", () => {
    const contact = html["contact/index.html"];
    assert.ok(
      contact.includes(`<strong>This is a preview.</strong> Forms go live at launch. ${farm.contact_placeholder}</p>`)
    );
    assert.match(contact, /<fieldset class="contact-form__fields" disabled>/);
    assert.doesNotMatch(contact, /botcheck|access_key/);
  });

  it("shows the coming-soon state while there are no events", () => {
    assert.deepEqual(data("events").events, []);
    const events = html["events/index.html"];
    assert.match(events, /Events coming soon\./);
    assert.doesNotMatch(events, /class="event"/);
  });

  it("has draft Privacy and Terms pages that describe browser-only storage", () => {
    for (const rel of ["privacy/index.html", "terms/index.html"]) {
      assert.match(html[rel], /Draft — to be reviewed before launch\./, rel);
      assert.match(html[rel], /coming soon/i, rel);
    }
    const privacy = html["privacy/index.html"];
    assert.match(privacy, /no tracking cookies, no advertising cookies/);
    assert.match(privacy, /local storage/);
    assert.match(privacy, /<b>theme<\/b>/);
    assert.match(privacy, /<b>order-list<\/b>/);
  });

  it("credits every stock photo on /credits/ and in IMAGE-CREDITS.md", () => {
    const stock = fs.readdirSync(path.join(root, "images", "stock")).filter((f) => !f.startsWith(".")).sort();
    assert.ok(stock.length >= 4, "stock photos");
    const md = fs.readFileSync(path.join(root, "IMAGE-CREDITS.md"), "utf8");
    const credits = data("photo_credits");
    const page = html["credits/index.html"];
    for (const file of stock) {
      const row = md.split("\n").find((line) => line.includes(`images/stock/${file}`));
      assert.ok(row, `IMAGE-CREDITS.md lists ${file}`);
      assert.match(row, /https:\/\/unsplash\.com\/photos\//, `${file}: source URL`);
      assert.match(row, /Unsplash License, https:\/\/unsplash\.com\/license/, `${file}: license`);
      const entry = credits.photos.find((c) => c.file === `/images/stock/${file}`);
      assert.ok(entry, `_data/photo_credits.yml lists ${file}`);
      assert.ok(page.includes(`href="${entry.source}"`), `/credits/ links ${file}`);
      assert.ok(page.includes(entry.photographer.split(" (")[0]), `/credits/ names the photographer of ${file}`);
    }
    assert.equal(credits.photos.length, stock.length, "no credit for a missing file");
    assert.match(md, /pending the owner's written OK/);
    for (const file of Object.keys(FARM_PHOTOS)) assert.ok(md.includes(`images/${file}`), `IMAGE-CREDITS.md notes ${file}`);
    assert.ok(page.includes('href="https://unsplash.com/license"'));
    assert.equal(fs.existsSync(path.join(dest, "IMAGE-CREDITS.md")), false, "credits file is not published");
  });

  it("keeps the farm's own photos byte-for-byte unchanged and off the product cards", () => {
    for (const [file, sum] of Object.entries(FARM_PHOTOS)) {
      const actual = crypto.createHash("sha256").update(fs.readFileSync(path.join(root, "images", file))).digest("hex");
      assert.equal(actual, sum, file);
    }
    if (fs.existsSync(FARM_PIN_FILE)) {
      const pins = {};
      for (const line of fs.readFileSync(FARM_PIN_FILE, "utf8").trim().split("\n")) {
        const [hash, file] = line.trim().split(/\s+/);
        pins[path.basename(file)] = hash;
      }
      assert.deepEqual(pins, FARM_PHOTOS, "pins match the box file");
    }
    const cards = html["shop/index.html"].match(/<ul class="products">[\s\S]*?<\/ul>/)[0];
    for (const file of Object.keys(FARM_PHOTOS)) assert.ok(!cards.includes(`/images/${file}`), `${file} on a product card`);
  });

  it("uses only the farm's photos and the credited stock photos, each with alt text and sizes", () => {
    const stock = fs.readdirSync(path.join(root, "images", "stock")).map((f) => `stock/${f}`);
    const allowed = new Set([...Object.keys(FARM_PHOTOS), ...stock]);
    const onDisk = fs.readdirSync(path.join(root, "images")).filter((f) => !f.startsWith(".") && f !== "stock");
    assert.deepEqual(new Set(onDisk), new Set(Object.keys(FARM_PHOTOS)));
    for (const [rel, page] of Object.entries(html)) {
      const imgs = [...page.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
      imgs.forEach((img, i) => {
        assert.match(img, /\salt="[^"]*"/, `${rel}: alt on ${img}`);
        assert.match(img, /\swidth="\d+" height="\d+"/, `${rel}: size on ${img}`);
        const file = img.match(/src="[^"]*\/images\/([^"]+)"/)[1];
        assert.ok(allowed.has(file), `${rel}: ${file}`);
        // The header logo is decorative next to the name; thumbnails sit in a
        // link that names the product. Every other photo describes itself.
        const decorative = i === 0 || /width="144"/.test(img);
        if (!decorative) assert.match(img, /\salt="[^"]{12,}"/, `${rel}: describe ${file}`);
        // Above the fold: header logo, home hero, About logo, Kids photo. All else lazy.
        const aboveFold =
          i === 0 ||
          /fetchpriority="high"/.test(img) ||
          (rel === "about/index.html" && file === "logo.jpg") ||
          (rel === "kids-program/index.html" && file.startsWith("stock/"));
        if (!aboveFold) assert.match(img, /loading="lazy"/, `${rel}: lazy ${file}`);
      });
    }
  });
});
