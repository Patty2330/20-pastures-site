"use strict";

// Builds the site (JEKYLL_ENV=production) into a temp folder and checks the
// HTML a visitor gets: preview markers, facts-only output, the six tabs, the
// theme toggle, order links, photos, and that every internal link carries the
// baseurl and resolves to a built file. Business details come from _data, so
// no name or number is written into this test.

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { loadYamlFile } = require("../scripts/lib/yaml");
const { telHref } = require("../scripts/lib/phone");

const root = path.join(__dirname, "..");
const data = (name) => loadYamlFile(path.join(root, "_data", `${name}.yml`));
const config = loadYamlFile(path.join(root, "_config.yml"));
const baseurl = config.baseurl || "";
const site = data("site");
const farm = data("farm");
const tabs = data("tabs");
const tel = telHref(site.phone);
const sms = tel.replace(/^tel:/, "sms:");

const PAGES = {
  "index.html": "/",
  "shop/index.html": "/shop/",
  "events/index.html": "/events/",
  "about/index.html": "/about/",
  "pickup-delivery/index.html": "/pickup-delivery/",
  "contact/index.html": "/contact/",
  "thanks/index.html": null,
  "404.html": null,
};

let dest;
const html = {};

function decode(text) {
  return text.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

function walk(dir, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, found);
    else found.push(full);
  }
  return found;
}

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
  it("builds exactly the expected pages (no sitemap, policies, or admin)", () => {
    const pages = walk(dest)
      .filter((f) => f.endsWith(".html") || f.endsWith(".xml"))
      .map((f) => path.relative(dest, f))
      .sort();
    assert.deepEqual(pages, Object.keys(PAGES).sort());
  });

  it("marks every page noindex and shows the preview credit and Facebook link", () => {
    assert.equal(farm.preview.enabled, true, "this repo is a preview");
    const credit = `${farm.preview.credit} · <a href="${farm.preview.credit_link_url}">${farm.preview.credit_link_label}</a>`;
    for (const [rel, page] of Object.entries(html)) {
      const head = page.slice(0, page.indexOf("</head>"));
      assert.match(head, /<meta name="robots" content="noindex, nofollow">/, rel);
      assert.doesNotMatch(head, /rel="canonical"/, rel);
      const footer = page.slice(page.indexOf("<footer"));
      assert.ok(footer.includes(credit), `${rel}: preview credit`);
      assert.ok(
        footer.includes(`href="${farm.facebook_url}" target="_blank" rel="noopener"`),
        `${rel}: Facebook link`
      );
    }
  });

  it("keeps out invented places, email, prices, form services, analytics, and outside requests", () => {
    for (const file of walk(dest).filter((f) => /\.(html|css|js)$/.test(f))) {
      const rel = path.relative(dest, file);
      const text = fs.readFileSync(file, "utf8");
      assert.doesNotMatch(text, /Clarksville|Tennessee|\bTN\b/i, rel);
      assert.doesNotMatch(text, /mailto:/i, rel);
      assert.doesNotMatch(text, /web3forms/i, rel);
      assert.doesNotMatch(text, /\$\s?\d/, `${rel}: price`);
      assert.doesNotMatch(text, /googletagmanager|google-analytics|goatcounter|plausible/i, rel);
      assert.doesNotMatch(text, /fonts\.googleapis|fonts\.gstatic|unsplash|picsum/i, rel);
      assert.doesNotMatch(text, /ld\+json|schema\.org/i, rel);
      if (rel.endsWith(".html")) {
        assert.doesNotMatch(text, /\$/, `${rel}: dollar sign`);
        assert.doesNotMatch(text, /<form[^>]*\saction=/i, `${rel}: form action`);
        assert.doesNotMatch(text, /<(script|link|img)[^>]*\s(src|href)="(https?:)?\/\//i, `${rel}: outside asset`);
        assert.doesNotMatch(text, /\b(organic|grass-fed|pasture-raised|certified|awards?|since \d{4}|followers|reviews?|testimonials?)\b/i, rel);
      }
    }
  });

  it("has the six tabs on every page and marks the current one", () => {
    assert.equal(tabs.length, 6);
    for (const [rel, page] of Object.entries(html)) {
      const nav = page.match(/<nav class="tabs" aria-label="Main">([\s\S]*?)<\/nav>/);
      assert.ok(nav, `${rel}: tab nav`);
      const links = [...nav[1].matchAll(/<a href="([^"]+)" aria-label="([^"]+)"( aria-current="page")?>/g)];
      assert.deepEqual(
        links.map((m) => [m[1], decode(m[2])]),
        tabs.map((t) => [baseurl + t.url, t.title]),
        rel
      );
      const current = links.filter((m) => m[3]).map((m) => m[1]);
      assert.deepEqual(current, PAGES[rel] ? [baseurl + PAGES[rel]] : [], `${rel}: aria-current`);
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

  it("prefixes every internal link with the baseurl, and each one resolves", () => {
    assert.match(baseurl, /^\/[a-z0-9-]+$/);
    for (const [rel, page] of Object.entries(html)) {
      const refs = [...page.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((m) => decode(m[1]));
      refs.push(...[...page.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]));
      for (const ref of refs) {
        if (/^(https?:|tel:|sms:|#)/.test(ref)) continue;
        assert.ok(ref.startsWith(`${baseurl}/`), `${rel}: ${ref} has no baseurl`);
        let target = ref.slice(baseurl.length).split("#")[0].split("?")[0];
        if (target.endsWith("/")) target += "index.html";
        assert.ok(fs.existsSync(path.join(dest, target)), `${rel}: ${ref} does not resolve`);
      }
    }
  });

  it("offers text and call as the way to order on Shop, Contact, and Pickup & Delivery", () => {
    for (const rel of ["shop/index.html", "contact/index.html", "pickup-delivery/index.html"]) {
      const page = html[rel];
      const card = page.slice(page.indexOf('<section class="order-card"'));
      assert.ok(card.includes(`href="${sms}"`), `${rel}: text link`);
      assert.ok(card.includes(`href="${tel}"`), `${rel}: call link`);
      assert.ok(card.includes(farm.order_line), `${rel}: order line`);
    }
    for (const page of Object.values(html)) {
      assert.ok(page.includes(`href="${sms}"`) && page.includes(`href="${tel}"`));
    }
  });

  it("shows four product cards that ask for prices and text to order", () => {
    const shop = html["shop/index.html"];
    const cards = [...shop.matchAll(/<li class="product" id="product-([a-z0-9-]+)">([\s\S]*?)<\/li>/g)];
    const products = data("products").products;
    assert.deepEqual(cards.map((c) => c[1]), products.map((p) => p.name.toLowerCase()));
    for (const [, id, card] of cards) {
      assert.match(card, /class="chip chip--ask"[\s\S]*Ask us/, id);
      assert.match(card, /Ask for current prices/, id);
      assert.ok(card.includes(`href="${sms}?&amp;body=`), `${id}: text to order`);
      assert.doesNotMatch(card, /body=[^"]*\+/, `${id}: spaces as %20, not +`);
    }
    assert.match(shop, /id="order"/);
    assert.match(shop, /data-order-send data-sms="sms:\d+"/);
  });

  it("switches the contact form off with the preview note", () => {
    const contact = html["contact/index.html"];
    const digits = tel.slice(4);
    assert.ok(
      contact.includes(`<strong>This is a preview.</strong> Forms go live at launch. For now, text or call <a href="tel:${digits}">${site.phone}</a>.`)
    );
    assert.match(contact, /<fieldset class="contact-form__fields" disabled>/);
    assert.doesNotMatch(contact, /botcheck|access_key/);
  });

  it("shows the coming-soon state while there are no events", () => {
    assert.deepEqual(data("events").events, []);
    const events = html["events/index.html"];
    assert.match(events, /Events coming soon\./);
    assert.ok(events.includes(`href="${farm.facebook_url}"`));
    assert.doesNotMatch(events, /class="event"/);
  });

  it("uses only the farm's own photos, with alt text, sizes, and lazy loading below the fold", () => {
    const allowed = new Set(["cattle.jpg", "eggs.jpg", "logo.jpg", "piglets.jpg", "rooster.jpg"]);
    const onDisk = fs.readdirSync(path.join(root, "images")).filter((f) => !f.startsWith("."));
    assert.deepEqual(new Set(onDisk), allowed);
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
        // Above the fold: header logo, home hero photo, About logo. All else lazy.
        const aboveFold =
          i === 0 || /fetchpriority="high"/.test(img) || (rel === "about/index.html" && file === "logo.jpg");
        if (!aboveFold) assert.match(img, /loading="lazy"/, `${rel}: lazy ${file}`);
      });
    }
    // Chicken has no photo of its own: it shows the logo, never another animal.
    assert.match(html["shop/index.html"], /id="product-chicken">[\s\S]*?images\/logo\.jpg/);
  });
});
