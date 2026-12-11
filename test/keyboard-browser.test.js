"use strict";

// Keyboard checks in a real browser on phone widths:
//
// 1. Focus clears the fixed bottom tab bar. At 320 and 390px, pressing Tab
//    from the top of Home and of Shop, every Home tile, Shop order button,
//    order-list quantity, "Clear list", and footer link must end up fully on
//    screen and fully above `nav.tabs` once the browser has scrolled it into
//    view (html scroll-padding-bottom: var(--bar-offset) on phones).
// 2. Order-list quantities: whole numbers clamp to 1..99, and any other
//    entry (blank, letters, a decimal such as "1.5" or ".5", a ","), typed
//    or pasted, goes back to the last valid number without changing the
//    list. A number field silently dropped the "." ("1.5" became 51), so
//    the field is text with a numeric keypad.
//
// Builds the site into a temp folder and serves it on 127.0.0.1 under the
// baseurl. Needs Playwright with Chromium, which is not a dependency of this
// repo: set PLAYWRIGHT_MODULE to a playwright package folder, or it tries the
// build box's copy. Without one the suite is skipped (CI has none).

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
const PHONES = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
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

// Which focused elements count, and how to name them in failures. Runs in
// the page.
const TARGETS = String.raw`({
  ".tiles a.tile": (el) => "tile " + el.querySelector("small").textContent.trim(),
  "[data-order-add]": (el) => "add " + el.getAttribute("data-order-add"),
  "[data-order-qty]": (el) => "qty " + el.getAttribute("data-order-qty"),
  "[data-order-clear]": () => "Clear list",
  ".footer-links a": (el) => "footer " + el.textContent.trim(),
  ".studio-credit a": (el) => "footer " + el.textContent.trim(),
})`;

let dest;
let server;
let browser;
let origin;

describe("phone keyboard checks in a browser", { skip }, () => {
  before(async () => {
    dest = fs.mkdtempSync(path.join(os.tmpdir(), "keyboard-browser-"));
    execFileSync(
      "bundle",
      ["exec", "jekyll", "build", "--quiet", "--disable-disk-cache", "--destination", dest],
      { cwd: root, env: { ...process.env, JEKYLL_ENV: "production" }, stdio: ["ignore", "ignore", "inherit"] },
    );
    server = http.createServer((req, res) => {
      const rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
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

  async function open(viewport, url) {
    const page = await browser.newPage({ viewport, reducedMotion: "no-preference" });
    const response = await page.goto(origin + baseurl + url);
    assert.equal(response.status(), 200, url);
    return page;
  }

  // Resolves once the page has not scrolled for 6 animation frames in a row.
  function settled(page) {
    return page.evaluate(
      () =>
        new Promise((resolve) => {
          let last = window.scrollY;
          let still = 0;
          let frames = 0;
          (function tick() {
            frames += 1;
            still = window.scrollY === last ? still + 1 : 0;
            last = window.scrollY;
            if (still >= 6 || frames > 120) return resolve();
            requestAnimationFrame(tick);
          })();
        }),
    );
  }

  describe("focus is never hidden behind the phone tab bar", () => {
    for (const viewport of PHONES) {
      for (const url of ["/", "/shop/"]) {
        it(`Tab from the top of ${url} at ${viewport.width}px keeps each target above the bar`, async () => {
          const page = await open(viewport, url);
          try {
            // Every target on the page that the keyboard can reach.
            const expected = await page.evaluate((targets) => {
              const map = eval(targets);
              const out = [];
              for (const [sel, name] of Object.entries(map)) {
                for (const el of document.querySelectorAll(sel)) {
                  if (!el.disabled && el.getClientRects().length) out.push(name(el));
                }
              }
              return out.sort();
            }, TARGETS);
            assert.ok(expected.length >= (url === "/" ? 7 : 11), `${url}: found ${expected.join(", ")}`);

            const seen = [];
            const covered = [];
            for (let i = 0; i < 80; i += 1) {
              await page.keyboard.press("Tab");
              await settled(page);
              const got = await page.evaluate((targets) => {
                const map = eval(targets);
                const el = document.activeElement;
                if (!el || el === document.body) return { end: true };
                const bar = document.querySelector("nav.tabs");
                if (getComputedStyle(bar).position !== "fixed") return { notPhone: true };
                for (const [sel, name] of Object.entries(map)) {
                  if (el.matches(sel)) {
                    const box = el.getBoundingClientRect();
                    return {
                      name: name(el),
                      top: box.top,
                      bottom: box.bottom,
                      barTop: bar.getBoundingClientRect().top,
                      studio: sel === ".studio-credit a",
                    };
                  }
                }
                return {};
              }, TARGETS);
              assert.ok(!got.notPhone, `${viewport.width}px: the tab bar should be the fixed phone bar`);
              if (got.end) break;
              if (!got.name) continue;
              seen.push(got.name);
              if (!(got.top >= 0 && got.bottom <= got.barTop)) {
                covered.push(
                  `${got.name} (top ${got.top.toFixed(1)}, bottom ${got.bottom.toFixed(1)}, bar top ${got.barTop.toFixed(1)})`,
                );
              }
              if (got.studio) break; // last target on the page
            }
            const where = `${url} at ${viewport.width}x${viewport.height}`;
            assert.deepEqual([...seen].sort(), expected, `${where}: every target reached by Tab`);
            assert.deepEqual(covered, [], `${where}: focused targets not fully above the tab bar`);
          } finally {
            await page.close();
          }
        });
      }
    }
  });

  describe("order-list quantity input", () => {
    const viewport = { width: 390, height: 844 };

    async function setup() {
      const page = await open(viewport, "/shop/");
      await page.evaluate(() => localStorage.removeItem("order-list"));
      await page.reload();
      return page;
    }

    // Select the field's text, type with the real keyboard, then Tab away.
    async function typeInto(page, field, text) {
      await field.click();
      await field.evaluate((el) => el.select());
      if (text === "") await page.keyboard.press("Backspace");
      else await page.keyboard.type(text);
      await page.keyboard.press("Tab");
    }

    const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("order-list") || "{}").items || {});

    it("clamps numbers to 1..99 as before", async () => {
      const page = await setup();
      try {
        const qty = page.locator("#order-pork-qty");
        for (const [typed, want] of [["0", "1"], ["-1", "1"], ["-3", "1"], ["100", "99"], ["12", "12"]]) {
          await typeInto(page, qty, typed);
          assert.equal(await qty.inputValue(), want, `typed ${typed}`);
          assert.deepEqual(await stored(page), { pork: Number(want) }, `typed ${typed}`);
        }
      } finally {
        await page.close();
      }
    });

    it("an empty or unreadable entry goes back to the last valid number", async () => {
      const page = await setup();
      try {
        const qty = page.locator("#order-pork-qty");
        await typeInto(page, qty, "100");
        assert.equal(await qty.inputValue(), "99");

        // Letters.
        await typeInto(page, qty, "abc");
        assert.equal(await qty.inputValue(), "99", "letters keep 99");
        assert.deepEqual(await stored(page), { pork: 99 });

        // A lone "-" is not a number.
        await typeInto(page, qty, "-");
        assert.equal(await qty.inputValue(), "99", "- keeps 99");
        assert.deepEqual(await stored(page), { pork: 99 });

        // "5e" is not a whole number either. The "5" on the way does not
        // count: the whole entry goes back to 99.
        await typeInto(page, qty, "5e");
        assert.equal(await qty.inputValue(), "99", "5e keeps 99");
        assert.deepEqual(await stored(page), { pork: 99 });

        // An emptied field leaves room to type a new number.
        await qty.click();
        await qty.evaluate((el) => el.select());
        await page.keyboard.press("Backspace");
        await page.keyboard.type("7");
        await page.keyboard.press("Tab");
        assert.equal(await qty.inputValue(), "7", "clear then 7");
        assert.deepEqual(await stored(page), { pork: 7 });

        // Emptied and left: back to 7.
        await typeInto(page, qty, "");
        assert.equal(await qty.inputValue(), "7", "empty keeps 7");
        assert.deepEqual(await stored(page), { pork: 7 });

        // Unticked product: the field still goes back to its last number and
        // the bad entry does not tick it.
        await page.locator("#order-pork").uncheck();
        assert.deepEqual(await stored(page), {});
        await typeInto(page, qty, "");
        assert.equal(await qty.inputValue(), "7", "unticked, empty keeps 7");
        assert.deepEqual(await stored(page), {}, "unticked, empty does not tick");

        // Letters set in one go (autofill, a script) are read the same way.
        await qty.evaluate((el) => {
          el.focus();
          el.value = "abc";
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
        });
        assert.equal(await qty.inputValue(), "7", "unticked, letters keep 7");
        assert.deepEqual(await stored(page), {}, "unticked, letters do not tick");

        // Never typed in: falls back to 1.
        const beef = page.locator("#order-beef-qty");
        await typeInto(page, beef, "");
        assert.equal(await beef.inputValue(), "1", "fresh field, empty is 1");
        assert.deepEqual(await stored(page), {});
      } finally {
        await page.close();
      }
    });

    it("a decimal, typed or pasted, goes back to the last valid number", async () => {
      const page = await setup();
      try {
        const qty = page.locator("#order-pork-qty");
        await typeInto(page, qty, "5");
        assert.equal(await qty.inputValue(), "5");
        assert.deepEqual(await stored(page), { pork: 5 });

        // Clear the field, type, then Tab away. A number field dropped the
        // "." here ("1.5" became 51, "2.75" 99, ".5" 1).
        for (const typed of ["1.5", "2.75", ".5", "3.0", "5.", "1,5", ",", "."]) {
          await qty.click();
          await qty.evaluate((el) => el.select());
          await page.keyboard.press("Backspace");
          await page.keyboard.type(typed);
          await page.keyboard.press("Tab");
          assert.equal(await qty.inputValue(), "5", `typed ${typed}`);
          assert.deepEqual(await stored(page), { pork: 5 }, `typed ${typed}`);
        }

        // Pasted text (one insert, as a paste does) is read the same way.
        for (const pasted of ["3.2", "1.5", "12abc"]) {
          await qty.click();
          await qty.evaluate((el) => el.select());
          await page.keyboard.insertText(pasted);
          await page.keyboard.press("Tab");
          assert.equal(await qty.inputValue(), "5", `pasted ${pasted}`);
          assert.deepEqual(await stored(page), { pork: 5 }, `pasted ${pasted}`);
        }

        // While a bad entry is still being typed, the field keeps the text
        // and the list already shows the number it will go back to.
        await qty.click();
        await qty.evaluate((el) => el.select());
        await page.keyboard.type("1.");
        assert.equal(await qty.inputValue(), "1.", "the typed text stays while typing");
        assert.deepEqual(await stored(page), { pork: 5 }, "list during a bad entry");
        assert.match(await page.locator("[data-order-preview]").textContent(), /Pork x 5/);
        await page.keyboard.press("Tab");
        assert.equal(await qty.inputValue(), "5");

        // A whole number after all that still works.
        await typeInto(page, qty, "12");
        assert.equal(await qty.inputValue(), "12");
        assert.deepEqual(await stored(page), { pork: 12 });

        // An unticked product: a decimal does not tick it.
        const beef = page.locator("#order-beef-qty");
        await typeInto(page, beef, "2.5");
        assert.equal(await beef.inputValue(), "1", "fresh field keeps 1");
        assert.deepEqual(await stored(page), { pork: 12 }, "beef stays unticked");
        assert.equal(await page.locator("#order-beef").isChecked(), false);
      } finally {
        await page.close();
      }
    });
  });
});
