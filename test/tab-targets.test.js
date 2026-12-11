"use strict";

// Measures the phone tab bar in a real browser: at 320, 360, and 390px wide,
// every `.tabs a` on every tab page must be at least 44px wide and 44px tall,
// and the page must not scroll sideways. Builds the site into a temp folder
// and serves it on 127.0.0.1 under the baseurl.
//
// Needs Playwright with Chromium. It is not a dependency of this repo: set
// PLAYWRIGHT_MODULE to a playwright package folder, or it tries the build
// box's copy. Without one the suite is skipped (CI has none); the CSS math
// in test/templates.test.js still pins the 44px rule there.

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
const tabs = loadYamlFile(path.join(root, "_data", "tabs.yml"));
const WIDTHS = [320, 360, 390];
const MIN = 44;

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

let dest;
let server;
let browser;
let origin;

describe("phone tab bar targets in a browser", { skip }, () => {
  before(async () => {
    dest = fs.mkdtempSync(path.join(os.tmpdir(), "tab-targets-"));
    execFileSync(
      "bundle",
      ["exec", "jekyll", "build", "--quiet", "--disable-disk-cache", "--destination", dest],
      { cwd: root, env: { ...process.env, JEKYLL_ENV: "production" }, stdio: ["ignore", "ignore", "inherit"] },
    );
    server = http.createServer((req, res) => {
      let rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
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

  async function measure(width, url, colorScheme) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, colorScheme });
    try {
      const response = await page.goto(origin + baseurl + url);
      assert.equal(response.status(), 200, url);
      return await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        barPosition: getComputedStyle(document.querySelector(".tabs")).position,
        tabs: [...document.querySelectorAll(".tabs a")].map((a) => {
          const box = a.getBoundingClientRect();
          return { name: a.getAttribute("aria-label"), width: box.width, height: box.height };
        }),
      }));
    } finally {
      await page.close();
    }
  }

  for (const width of WIDTHS) {
    it(`keeps every tab at least ${MIN}x${MIN}px with no sideways scroll at ${width}px`, async () => {
      const runs = tabs.map((tab) => [tab.url, "light"]);
      runs.push(["/", "dark"]);
      for (const [url, scheme] of runs) {
        const got = await measure(width, url, scheme);
        const where = `${width}px ${scheme} ${url}`;
        assert.equal(got.barPosition, "fixed", `${where}: phone bar is the fixed bottom pill`);
        assert.equal(got.tabs.length, 7, `${where}: seven tabs`);
        for (const tab of got.tabs) {
          assert.ok(tab.width >= MIN, `${where}: ${tab.name} is ${tab.width.toFixed(2)}px wide`);
          assert.ok(tab.height >= MIN, `${where}: ${tab.name} is ${tab.height.toFixed(2)}px tall`);
        }
        assert.ok(
          got.scrollWidth <= got.innerWidth,
          `${where}: page is ${got.scrollWidth}px wide in a ${got.innerWidth}px viewport`,
        );
      }
    });
  }
});
