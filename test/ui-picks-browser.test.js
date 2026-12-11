"use strict";

// The UI picks in a real browser (see test/ui-picks.test.js for the markup):
// - No steps while the phone is empty; with a test phone (a temp copy of
//   the site), the steps stack on phones and sit in one row on desktop.
// - The squiggle arrow shows only at 64rem and up, stays inside the
//   viewport, and overlaps no text, link, button, or field.
// - The hero swash stroke has at least 3:1 against the hero block in light
//   and dark mode, sits under the phrase, and does not animate when the
//   visitor asks for reduced motion.
// - The Kids Program split: photo beside the text on desktop, stacked on
//   phones; the donate button is a disabled placeholder.
// - Home, Shop, Pickup, and Kids Program have no horizontal overflow at 320
//   and 390px.
//
// Builds the site into a temp folder and serves it on 127.0.0.1 under the
// baseurl. Needs Playwright with Chromium, which is not a dependency of this
// repo: set PLAYWRIGHT_MODULE to a playwright package folder (and
// PLAYWRIGHT_CHROMIUM_PATH to a Chrome binary if that package has no browser
// download). Without one the suite is skipped (CI has none).

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { loadYamlFile } = require("../scripts/lib/yaml");
const { contrastRatio } = require("../scripts/lib/contrast");

const root = path.join(__dirname, "..");
const baseurl = loadYamlFile(path.join(root, "_config.yml")).baseurl || "";

let playwright = null;
let skip = false;
for (const candidate of [
  process.env.PLAYWRIGHT_MODULE,
  "/workspace/verify-20-pastures/tools/node_modules/playwright",
].filter(Boolean)) {
  try {
    playwright = require(candidate);
    break;
  } catch {
    // try the next one
  }
}
if (!playwright) skip = "Playwright not found (set PLAYWRIGHT_MODULE)";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

let dest;
const servers = [];
let browser;
let origin;
let phoneSrc;
let phoneDest;
let phoneOrigin;

// A test-only number in the 555 range (as in test/phone.test.js), written
// only into a temp copy of the site.
const TEST_PHONE = "(555) 555-0100";
const SKIP_COPY = new Set([".git", "vendor", "node_modules", "_site", ".jekyll-cache", ".bundle"]);

function hex(rgb) {
  const m = rgb.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
  return `#${m.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;
}

describe("UI picks in a browser", { skip }, () => {
  function build(source, out) {
    execFileSync(
      "bundle",
      ["exec", "jekyll", "build", "--quiet", "--disable-disk-cache", "--source", source, "--destination", out],
      { cwd: root, env: { ...process.env, JEKYLL_ENV: "production" }, stdio: ["ignore", "ignore", "inherit"] },
    );
  }

  /** Serve a built folder on 127.0.0.1 under the baseurl; resolves to its origin. */
  async function serve(dir) {
    const srv = http.createServer((req, res) => {
      const rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (!rel.startsWith(`${baseurl}/`)) {
        res.writeHead(404);
        return res.end();
      }
      let file = path.join(dir, rel.slice(baseurl.length));
      if (!file.startsWith(dir)) {
        res.writeHead(403);
        return res.end();
      }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
      if (!fs.existsSync(file)) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    });
    servers.push(srv);
    await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));
    return `http://127.0.0.1:${srv.address().port}`;
  }

  before(async () => {
    dest = fs.mkdtempSync(path.join(os.tmpdir(), "ui-picks-browser-"));
    build(root, dest);
    origin = await serve(dest);
    // A temp copy with a test phone, so the steps (phone only) really render.
    // The repo's _data is never touched.
    phoneSrc = fs.mkdtempSync(path.join(os.tmpdir(), "ui-picks-browser-src-"));
    fs.cpSync(root, phoneSrc, { recursive: true, filter: (from) => !SKIP_COPY.has(path.basename(from)) });
    const sitePath = path.join(phoneSrc, "_data", "site.yml");
    const yml = fs.readFileSync(sitePath, "utf8");
    const withPhone = yml.replace(/^phone: ""$/m, `phone: "${TEST_PHONE}"`);
    assert.notEqual(withPhone, yml, "site.yml has an empty phone line");
    fs.writeFileSync(sitePath, withPhone);
    phoneDest = fs.mkdtempSync(path.join(os.tmpdir(), "ui-picks-browser-phone-"));
    build(phoneSrc, phoneDest);
    phoneOrigin = await serve(phoneDest);
    const chrome = process.env.PLAYWRIGHT_CHROMIUM_PATH;
    browser = await playwright.chromium.launch(chrome ? { executablePath: chrome, args: ["--no-sandbox"] } : {});
  });

  after(async () => {
    if (browser) await browser.close();
    for (const srv of servers) await new Promise((resolve) => srv.close(resolve));
    for (const dir of [dest, phoneSrc, phoneDest]) if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  async function open(url, { width, height = 900, theme = "light", motion = "reduce", at = origin }) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: motion });
    await context.addInitScript((t) => {
      try {
        localStorage.setItem("theme", t);
      } catch (e) {
        /* ignore */
      }
    }, theme);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const response = await page.goto(at + baseurl + url);
    assert.equal(response.status(), 200, url);
    return { page, context, errors };
  }

  it("has no horizontal overflow on the changed pages at 320 and 390px", async () => {
    for (const width of [320, 390]) {
      for (const url of ["/", "/shop/", "/pickup/", "/kids-program/"]) {
        const { page, context, errors } = await open(url, { width, height: 700 });
        const [sw, cw] = await page.evaluate(() => [
          document.documentElement.scrollWidth,
          document.documentElement.clientWidth,
        ]);
        assert.ok(sw <= cw, `${url} at ${width}px: scrollWidth ${sw} > ${cw}`);
        assert.deepEqual(errors, [], `${url} at ${width}px: page errors`);
        await context.close();
      }
    }
  });

  it("shows no steps on Pickup or Shop while the phone is empty", async () => {
    for (const url of ["/pickup/", "/shop/"]) {
      for (const width of [390, 1280]) {
        const { page, context } = await open(url, { width });
        const found = await page.evaluate(() => ({
          steps: document.querySelectorAll(".order-steps, .steps, .step").length,
          text: document.body.innerText,
        }));
        assert.equal(found.steps, 0, `${url} ${width}: steps rendered`);
        assert.doesNotMatch(found.text, /How ordering works|Get in touch to order/i, `${url} ${width}`);
        await context.close();
      }
    }
  });

  it("stacks the steps on phones and lines them up in a row on desktop (test phone set)", async () => {
    for (const url of ["/pickup/", "/shop/"]) {
      for (const [width, row] of [
        [390, false],
        [1280, true],
      ]) {
        const { page, context } = await open(url, { width, at: phoneOrigin });
        const [sw, cw] = await page.evaluate(() => [
          document.documentElement.scrollWidth,
          document.documentElement.clientWidth,
        ]);
        assert.ok(sw <= cw, `${url} ${width}: no horizontal overflow`);
        const boxes = await page.$$eval(".order-steps .step", (els) =>
          els.map((el) => {
            const r = el.getBoundingClientRect();
            return { top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right) };
          })
        );
        assert.equal(boxes.length, 3, url);
        if (row) {
          assert.ok(boxes.every((b) => b.top === boxes[0].top), `${url} ${width}: one row`);
          assert.ok(boxes[0].right < boxes[1].left && boxes[1].right < boxes[2].left, `${url} ${width}: side by side`);
        } else {
          assert.ok(boxes[0].top < boxes[1].top && boxes[1].top < boxes[2].top, `${url} ${width}: stacked`);
          assert.ok(boxes.every((b) => b.left === boxes[0].left), `${url} ${width}: one column`);
        }
        const badge = await page.$eval(".order-steps .step", (el) => getComputedStyle(el, "::before").content);
        assert.equal(badge, "counter(step)", `${url}: CSS counter badge`);
        await context.close();
      }
    }
  });

  it("shows the squiggle arrow only on desktop, in the viewport, clear of every control and text", async () => {
    for (const width of [390, 768, 1000]) {
      const { page, context } = await open("/shop/", { width });
      const display = await page.$eval(".squiggle-arrow", (el) => getComputedStyle(el).display);
      assert.equal(display, "none", `${width}px: hidden`);
      await context.close();
    }
    for (const theme of ["light", "dark"]) {
      for (const width of [1024, 1280, 1600]) {
        const { page, context } = await open("/shop/", { width, theme });
        const result = await page.evaluate(() => {
          const arrow = document.querySelector(".squiggle-arrow");
          const a = arrow.getBoundingClientRect();
          const cs = getComputedStyle(arrow);
          const overlaps = [];
          const hit = (r) => r.width > 0 && r.height > 0 && r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top;
          for (const el of document.querySelectorAll("a, button, input, textarea, label, h1, h2, h3, p, li, .card")) {
            if (el.closest(".squiggle-arrow") || el.closest(".site-header")) continue;
            if (hit(el.getBoundingClientRect())) overlaps.push(el.tagName + "." + el.className);
          }
          return {
            display: cs.display,
            pointer: cs.pointerEvents,
            color: cs.color,
            bg: getComputedStyle(document.body).backgroundColor,
            box: [a.left, a.right, a.width],
            card: (() => {
              const c = document.querySelector(".order-list").getBoundingClientRect();
              return [c.right, c.top, c.bottom, a.top];
            })(),
            vw: document.documentElement.clientWidth,
            overlaps,
            sw: document.documentElement.scrollWidth,
          };
        });
        assert.equal(result.display, "block", `${width}: shown`);
        assert.equal(result.pointer, "none");
        assert.ok(result.box[2] > 0 && result.box[0] >= 0 && result.box[1] <= result.vw, `${width}: inside the viewport`);
        assert.ok(result.sw <= result.vw, `${width}: no overflow`);
        assert.deepEqual(result.overlaps, [], `${width} ${theme}: overlaps`);
        const [cardRight, cardTop, cardBottom, arrowTop] = result.card;
        assert.ok(result.box[0] > cardRight, `${width}: arrow sits right of the order list`);
        assert.ok(arrowTop >= cardTop && arrowTop < cardBottom, `${width}: arrow beside the card, not below it`);
        const ratio = contrastRatio(hex(result.color), hex(result.bg));
        assert.ok(ratio >= 3, `${theme}: arrow ${ratio.toFixed(2)}:1`);
        await context.close();
      }
    }
  });

  it("draws the hero swash under the phrase with 3:1 against the hero block in both modes", async () => {
    for (const theme of ["light", "dark"]) {
      for (const width of [320, 1280]) {
        const { page, context } = await open("/", { width, theme });
        const r = await page.evaluate(() => {
          const span = document.querySelector("#hero-title .swash");
          const path = span.querySelector(".swash__line path");
          const line = span.querySelector(".swash__line").getBoundingClientRect();
          const s = span.getBoundingClientRect();
          // Glyph bottom: the baseline (a zero-height inline-block probe)
          // plus the ink descent the canvas measures for the phrase.
          const probe = document.createElement("span");
          probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
          span.insertBefore(probe, span.querySelector(".swash__line"));
          const baseline = probe.getBoundingClientRect().bottom;
          probe.remove();
          const ctx = document.createElement("canvas").getContext("2d");
          const st = getComputedStyle(span);
          ctx.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
          const descent = ctx.measureText(span.firstChild.textContent).actualBoundingBoxDescent;
          const text = { bottom: baseline + descent };
          return {
            stroke: getComputedStyle(path).stroke,
            block: getComputedStyle(document.querySelector(".hero__block")).backgroundColor,
            heading: getComputedStyle(document.querySelector("#hero-title")).color,
            animation: getComputedStyle(path).animationName,
            dash: getComputedStyle(path).strokeDashoffset,
            lineTop: line.top,
            textBottom: text.bottom,
            spanLeft: s.left,
            spanRight: s.right,
            lineLeft: line.left,
            lineRight: line.right,
            name: document.querySelector("#hero-title").textContent,
          };
        });
        const ratio = contrastRatio(hex(r.stroke), hex(r.block));
        assert.ok(ratio >= 3, `${theme} ${width}: swash ${ratio.toFixed(2)}:1`);
        assert.ok(contrastRatio(hex(r.heading), hex(r.block)) >= 4.5, `${theme}: heading text`);
        assert.ok(r.lineTop >= r.textBottom - 1, `${theme} ${width}: stroke under the letters (${r.lineTop} < ${r.textBottom})`);
        assert.ok(Math.abs(r.lineLeft - r.spanLeft) < 4 && Math.abs(r.lineRight - r.spanRight) < 4, "spans the phrase");
        assert.equal(r.animation, "none", `${theme}: no animation with reduced motion`);
        assert.ok(r.dash === "0" || r.dash === "0px", `${theme}: stroke fully drawn with reduced motion (${r.dash})`);
        await context.close();
      }
    }
    const { page, context } = await open("/", { width: 1280, motion: "no-preference" });
    const anim = await page.$eval("#hero-title .swash__line path", (el) => {
      const cs = getComputedStyle(el);
      return [cs.animationName, cs.animationIterationCount];
    });
    assert.deepEqual(anim, ["swash-draw", "1"], "draws once when motion is allowed");
    await context.close();
  });

  it("splits the Kids Program card side by side on desktop and stacks it on phones", async () => {
    for (const [width, side] of [
      [1280, true],
      [390, false],
    ]) {
      const { page, context } = await open("/kids-program/", { width });
      const r = await page.evaluate(() => {
        const t = document.querySelector(".split__text").getBoundingClientRect();
        const p = document.querySelector(".split__photo").getBoundingClientRect();
        const b = document.querySelector(".split__cta button");
        return {
          t: [t.left, t.right, t.top, t.bottom],
          p: [p.left, p.right, p.top, p.bottom],
          label: b.textContent.trim(),
          disabled: b.getAttribute("aria-disabled"),
          h: b.getBoundingClientRect().height,
        };
      });
      if (side) {
        assert.ok(r.t[1] <= r.p[0] + 4, "text left of the photo");
        assert.ok(Math.abs(r.t[2] - r.p[2]) < 4, "same top");
      } else {
        assert.ok(r.t[3] <= r.p[2] + 4, "text above the photo");
      }
      assert.equal(r.label, "Donations coming soon");
      assert.equal(r.disabled, "true");
      assert.ok(r.h >= 44, `donate button ${r.h}px tall`);
      await context.close();
    }
  });
});
