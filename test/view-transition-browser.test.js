"use strict";

// Cross-document view transitions in a real browser (Chromium) with motion
// allowed, on a phone (390x844 with mobile emulation, so the viewport meta
// applies) and a desktop (1280x800), each in light and dark:
//
// 1. A same-site link from /events/ to /pickup-delivery/ (the old address,
//    a forwarding page) lands on /pickup/ with no page error and no console
//    error, and neither page it reaches runs a transition. Chrome aborts a
//    transition whose other side has not opted in ("Transition was aborted
//    because of invalid state. ViewTransition opt-in disabled"), so the
//    forwarding page opts out and the page being left skips its transition
//    ("pageswap"). No built page links there; the test adds the link.
// 2. Loading /pickup-delivery/ directly does the same.
// 3. Other same-site links keep their transition, with no error: Events,
//    Shop, About, Pickup, and Contact through the tab bar, each new page
//    revealed with a transition. With the opt-in in site.css, phones lost
//    a race with the stylesheet load and logged the same error.
// 4. With reduced motion there are no transitions and no errors.
//
// Builds the site into a temp folder and serves it on 127.0.0.1 under the
// baseurl. Needs Playwright with Chromium, which is not a dependency of this
// repo: set PLAYWRIGHT_MODULE to a playwright package folder, or it tries the
// build box's copy. Without one the suite is skipped (CI has none); the
// markup checks in test/site-output.test.js still run there.

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { loadYamlFile } = require("../scripts/lib/yaml");

const root = path.join(__dirname, "..");
const baseurl = loadYamlFile(path.join(root, "_config.yml")).baseurl || "";
const FORWARD = `${baseurl}/pickup-delivery/`;
const PICKUP = `${baseurl}/pickup/`;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1280, height: 800 } };
const VIEWS = [
  ["phone, light", { ...PHONE, colorScheme: "light" }],
  ["phone, dark", { ...PHONE, colorScheme: "dark" }],
  ["desktop, light", { ...DESKTOP, colorScheme: "light" }],
  ["desktop, dark", { ...DESKTOP, colorScheme: "dark" }],
];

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
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

// Runs first in every page of the test's browser context. Notes each page
// reveal (with or without a transition), each page swap (whether the page
// being left offered one), and each skipTransition() call, in sessionStorage,
// which the tab keeps across the site's pages, so the test can read what
// happened on pages already gone. It adds no promise handlers, so it cannot
// hide an unhandled rejection.
function record() {
  function note(item) {
    try {
      const list = JSON.parse(sessionStorage.getItem("vt-log") || "[]");
      list.push(item);
      sessionStorage.setItem("vt-log", JSON.stringify(list));
    } catch {
      // about:blank has no storage
    }
  }
  addEventListener("pagereveal", (event) => {
    note({ reveal: location.pathname, transition: Boolean(event.viewTransition) });
  });
  addEventListener("pageswap", (event) => {
    const to = event.activation && event.activation.entry ? new URL(event.activation.entry.url).pathname : null;
    note({ swap: location.pathname, to, transition: Boolean(event.viewTransition) });
  });
  if (window.ViewTransition && ViewTransition.prototype.skipTransition) {
    const skip = ViewTransition.prototype.skipTransition;
    ViewTransition.prototype.skipTransition = function (...args) {
      note({ skipped: location.pathname });
      return skip.apply(this, args);
    };
  }
}

let dest;
let server;
let browser;
let origin;

describe("view transitions in a browser", { skip }, () => {
  before(async () => {
    dest = fs.mkdtempSync(path.join(os.tmpdir(), "view-transition-browser-"));
    execFileSync(
      "bundle",
      ["exec", "jekyll", "build", "--quiet", "--disable-disk-cache", "--destination", dest],
      { cwd: root, env: { ...process.env, JEKYLL_ENV: "production" }, stdio: ["ignore", "ignore", "inherit"] },
    );
    server = http.createServer((req, res) => {
      const rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (rel === "/favicon.ico") {
        // Outside the site (the host's root); answer so no browser logs a 404.
        res.writeHead(204);
        return res.end();
      }
      if (!rel.startsWith(`${baseurl}/`)) {
        res.writeHead(404);
        return res.end();
      }
      let file = path.join(dest, rel.slice(baseurl.length));
      if (!file.startsWith(dest)) {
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
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    origin = `http://127.0.0.1:${server.address().port}`;
    // Optional: PLAYWRIGHT_CHROMIUM_PATH points at an installed Chrome when
    // the playwright package has no browser download of its own.
    const chrome = process.env.PLAYWRIGHT_CHROMIUM_PATH;
    browser = await playwright.chromium.launch(chrome ? { executablePath: chrome, args: ["--no-sandbox"] } : {});
  });

  after(async () => {
    if (browser) await browser.close();
    if (server) await new Promise((resolve) => server.close(resolve));
    if (dest) fs.rmSync(dest, { recursive: true, force: true });
  });

  // A fresh tab that collects page errors, console errors, and crashes.
  async function open(options, reducedMotion = "no-preference") {
    const context = await browser.newContext({ ...options, reducedMotion });
    await context.addInitScript(record);
    const page = await context.newPage();
    const errors = [];
    const where = () => new URL(page.url()).pathname;
    page.on("pageerror", (error) => errors.push(`page error on ${where()}: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(`console error on ${where()}: ${message.text()}`);
    });
    page.on("crash", () => errors.push(`page crashed on ${where()}`));
    // Closing is clean-up: an error there must not replace the test's result.
    return { page, errors, close: () => context.close().catch(() => {}) };
  }

  // Waits for the page to load and its view transition (if any) to finish,
  // then a moment more so a late error has time to arrive.
  async function settle(page) {
    await page.waitForLoadState("load");
    await page.waitForFunction(
      () =>
        !document
          .getAnimations()
          .some((a) => a.effect && String(a.effect.pseudoElement || "").startsWith("::view-transition")),
      null,
      { timeout: 10000 },
    );
    await page.waitForTimeout(250);
  }

  const readLog = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem("vt-log") || "[]"));

  // Every reveal of the forwarding page and of /pickup/ came without a
  // transition, and /pickup/ was reached.
  function assertNoForwardTransition(log, where) {
    const reveals = log.filter((item) => item.reveal === FORWARD || item.reveal === PICKUP);
    assert.ok(reveals.some((item) => item.reveal === PICKUP), `${where}: /pickup/ was shown (${JSON.stringify(log)})`);
    assert.deepEqual(
      reveals.filter((item) => item.transition),
      [],
      `${where}: no transition into the forwarding page or out of it`,
    );
  }

  for (const [name, options] of VIEWS) {
    it(`a link from /events/ to /pickup-delivery/ lands on /pickup/ with no error and no transition (${name})`, async () => {
      const { page, errors, close } = await open(options);
      try {
        const response = await page.goto(`${origin}${baseurl}/events/`);
        assert.equal(response.status(), 200);
        await settle(page);
        await page.evaluate((href) => {
          const link = document.createElement("a");
          link.id = "old-pickup-link";
          link.href = href;
          link.textContent = "Pickup (old link)";
          document.querySelector("main").prepend(link);
        }, FORWARD);
        await page.click("#old-pickup-link");
        await page.waitForURL(`${origin}${PICKUP}`);
        await settle(page);
        const log = await readLog(page);
        assert.deepEqual(errors, [], `${name}: page and console errors`);
        assert.equal(new URL(page.url()).pathname, PICKUP);
        assert.equal(await page.locator("h1").textContent(), "Pickup");
        // Motion is allowed, so /events/ offered a transition, and skipped
        // it. Without the skip Chrome logs the error above, but only some of
        // the time on a desktop, so check the skip itself too.
        const swap = log.find((item) => item.swap === `${baseurl}/events/`);
        assert.ok(swap, `${name}: left /events/ (${JSON.stringify(log)})`);
        assert.equal(swap.to, FORWARD);
        assert.equal(swap.transition, true, `${name}: /events/ offered a transition`);
        assert.ok(
          log.some((item) => item.skipped === `${baseurl}/events/`),
          `${name}: /events/ skipped its transition to the forwarding page (${JSON.stringify(log)})`,
        );
        assertNoForwardTransition(log, name);
      } finally {
        await close();
      }
    });

    it(`loading /pickup-delivery/ directly lands on /pickup/ with no error and no transition (${name})`, async () => {
      const { page, errors, close } = await open(options);
      try {
        const response = await page.goto(`${origin}${FORWARD}`, { waitUntil: "commit" });
        assert.equal(response.status(), 200);
        await page.waitForURL(`${origin}${PICKUP}`);
        await settle(page);
        assert.deepEqual(errors, [], `${name}: page and console errors`);
        assert.equal(await page.locator("h1").textContent(), "Pickup");
        assertNoForwardTransition(await readLog(page), name);
      } finally {
        await close();
      }
    });

    it(`other tab links keep their transition, with no error (${name})`, async () => {
      const { page, errors, close } = await open(options);
      try {
        await page.goto(`${origin}${baseurl}/events/`);
        await settle(page);
        const stops = ["/shop/", "/about/", "/pickup/", "/contact/"];
        for (const stop of stops) {
          await page.click(`nav.tabs a[href="${baseurl}${stop}"]`);
          await page.waitForURL(`${origin}${baseurl}${stop}`);
          await settle(page);
        }
        const log = await readLog(page);
        assert.deepEqual(errors, [], `${name}: page and console errors`);
        const reveals = log.filter((item) => item.reveal && item.reveal !== `${baseurl}/events/`);
        assert.deepEqual(
          reveals.map((item) => [item.reveal, item.transition]),
          stops.map((stop) => [`${baseurl}${stop}`, true]),
          `${name}: each page revealed with a transition`,
        );
        assert.deepEqual(log.filter((item) => item.skipped), [], `${name}: no transition skipped`);
      } finally {
        await close();
      }
    });
  }

  it("runs no transitions when the visitor asks for reduced motion", async () => {
    const { page, errors, close } = await open({ ...PHONE, colorScheme: "light" }, "reduce");
    try {
      await page.goto(`${origin}${baseurl}/events/`);
      await settle(page);
      await page.click(`nav.tabs a[href="${baseurl}/shop/"]`);
      await page.waitForURL(`${origin}${baseurl}/shop/`);
      await settle(page);
      await page.goto(`${origin}${FORWARD}`, { waitUntil: "commit" });
      await page.waitForURL(`${origin}${PICKUP}`);
      await settle(page);
      const log = await readLog(page);
      assert.deepEqual(errors, [], "page and console errors");
      assert.deepEqual(log.filter((item) => item.transition), [], "no transition offered or run");
      assert.ok(log.some((item) => item.reveal === `${baseurl}/shop/`), JSON.stringify(log));
    } finally {
      await close();
    }
  });
});
