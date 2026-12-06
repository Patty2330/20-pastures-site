"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const headInclude = read("_includes/theme-head.html");
const headScript = headInclude.match(/<script>([\s\S]*?)<\/script>/)[1];
const toggleScript = read("assets/js/theme.js");

/** Just enough DOM for the two theme scripts. */
function makeEnv({ saved = null, prefersDark = false, storageThrows = false } = {}) {
  const attrs = new Map();
  const store = new Map(saved ? [["theme", saved]] : []);
  const listeners = { media: [], window: {} };
  const element = (initial) => {
    const a = new Map(Object.entries(initial));
    const handlers = {};
    return {
      getAttribute: (k) => (a.has(k) ? a.get(k) : null),
      setAttribute: (k, v) => a.set(k, String(v)),
      addEventListener: (type, fn) => {
        (handlers[type] = handlers[type] || []).push(fn);
      },
      fire: (type) => (handlers[type] || []).forEach((fn) => fn({ type })),
    };
  };
  const metas = [
    element({ name: "theme-color", content: "#LIGHT0", "data-light": "#LIGHT0", "data-dark": "#DARK00" }),
    element({ name: "theme-color", content: "#DARK00", "data-light": "#LIGHT0", "data-dark": "#DARK00" }),
  ];
  const button = element({ "aria-label": "Switch to dark mode" });
  const media = {
    matches: prefersDark,
    addEventListener: (type, fn) => listeners.media.push(fn),
  };
  const storage = {
    getItem: (k) => {
      if (storageThrows) throw new Error("denied");
      return store.has(k) ? store.get(k) : null;
    },
    setItem: (k, v) => {
      if (storageThrows) throw new Error("denied");
      store.set(k, String(v));
    },
  };
  const window = {
    matchMedia: (q) => {
      assert.equal(q, "(prefers-color-scheme: dark)");
      return media;
    },
    addEventListener: (type, fn) => {
      listeners.window[type] = fn;
    },
  };
  const document = {
    documentElement: {
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute: (k, v) => attrs.set(k, String(v)),
    },
    querySelectorAll: (sel) => {
      if (sel === 'meta[name="theme-color"]') return metas;
      if (sel === "[data-theme-toggle]") return [button];
      return [];
    },
  };
  Object.defineProperty(window, "localStorage", {
    get() {
      if (storageThrows) throw new Error("denied");
      return storage;
    },
  });
  const context = vm.createContext({ window, document, localStorage: storage });
  return {
    run: (code) => vm.runInContext(code, context),
    theme: () => document.documentElement.getAttribute("data-theme"),
    label: () => button.getAttribute("aria-label"),
    metaContents: () => metas.map((m) => m.getAttribute("content")),
    click: () => button.fire("click"),
    saved: () => (store.has("theme") ? store.get("theme") : null),
    setSystemDark: (value) => {
      media.matches = value;
      listeners.media.forEach((fn) => fn());
    },
  };
}

describe("theme head script", () => {
  it("follows prefers-color-scheme when nothing is saved", () => {
    const light = makeEnv({ prefersDark: false });
    light.run(headScript);
    assert.equal(light.theme(), "light");
    assert.deepEqual(light.metaContents(), ["#LIGHT0", "#LIGHT0"]);
    const dark = makeEnv({ prefersDark: true });
    dark.run(headScript);
    assert.equal(dark.theme(), "dark");
    assert.deepEqual(dark.metaContents(), ["#DARK00", "#DARK00"]);
  });

  it("uses the saved choice over the system setting", () => {
    const env = makeEnv({ saved: "light", prefersDark: true });
    env.run(headScript);
    assert.equal(env.theme(), "light");
  });

  it("ignores a junk saved value and survives blocked storage", () => {
    const junk = makeEnv({ saved: "purple", prefersDark: true });
    junk.run(headScript);
    assert.equal(junk.theme(), "dark");
    const blocked = makeEnv({ storageThrows: true, prefersDark: false });
    blocked.run(headScript);
    assert.equal(blocked.theme(), "light");
  });
});

describe("theme toggle script", () => {
  it("sets an accurate label on load and after each switch, and saves the choice", () => {
    const env = makeEnv({ prefersDark: true });
    env.run(headScript);
    env.run(toggleScript);
    assert.equal(env.theme(), "dark");
    assert.equal(env.label(), "Switch to light mode");
    env.click();
    assert.equal(env.theme(), "light");
    assert.equal(env.label(), "Switch to dark mode");
    assert.equal(env.saved(), "light");
    assert.deepEqual(env.metaContents(), ["#LIGHT0", "#LIGHT0"]);
    env.click();
    assert.equal(env.theme(), "dark");
    assert.equal(env.label(), "Switch to light mode");
    assert.equal(env.saved(), "dark");
    assert.deepEqual(env.metaContents(), ["#DARK00", "#DARK00"]);
  });

  it("follows system changes only until the visitor chooses", () => {
    const env = makeEnv({ prefersDark: false });
    env.run(headScript);
    env.run(toggleScript);
    env.setSystemDark(true);
    assert.equal(env.theme(), "dark");
    env.click();
    assert.equal(env.theme(), "light");
    env.setSystemDark(false);
    env.setSystemDark(true);
    assert.equal(env.theme(), "light");
  });

  it("still toggles when storage is blocked", () => {
    const env = makeEnv({ storageThrows: true });
    env.run(headScript);
    env.run(toggleScript);
    env.click();
    assert.equal(env.theme(), "dark");
    assert.equal(env.label(), "Switch to light mode");
  });

  it("uses one generic storage key in both scripts", () => {
    assert.match(headScript, /localStorage\.getItem\("theme"\)/);
    assert.match(toggleScript, /var KEY = "theme";/);
  });
});

describe("theme templates", () => {
  const layout = read("_layouts/default.html");
  const toggle = read("_includes/theme-toggle.html");
  const css = read("assets/css/site.css");

  it("runs the head script before the stylesheet", () => {
    const head = layout.indexOf("include theme-head.html");
    const sheet = layout.indexOf("site.css");
    assert.ok(head > 0 && head < sheet);
    assert.ok(layout.indexOf("</head>") > sheet);
    assert.match(headInclude, /<meta name="color-scheme" content="light dark">/);
    assert.match(headInclude, /name="theme-color"[^>]*data-light="\{\{ light_bg \}\}"[^>]*data-dark="\{\{ dark_bg \}\}"/);
  });

  it("puts a real button in the header and loads the toggle script deferred", () => {
    const header = layout.slice(layout.indexOf("<header"), layout.indexOf("</header>"));
    assert.match(header, /include theme-toggle\.html/);
    assert.match(toggle, /<button type="button" class="theme-toggle" data-theme-toggle aria-label="Switch to dark mode">/);
    assert.match(toggle, /aria-hidden="true"/);
    assert.match(layout, /<script src="\{\{ '\/assets\/js\/theme\.js' \| relative_url \}\}" defer><\/script>/);
  });

  it("styles the button as a 48px target, motion only when allowed, no unchecked colors", () => {
    const rule = css.match(/\n\.theme-toggle\s*\{([^}]*)\}/)[1];
    assert.match(rule, /width:\s*48px/);
    assert.match(rule, /height:\s*48px/);
    assert.match(rule, /color:\s*var\(--color-text\)/);
    assert.match(rule, /border:\s*3px solid var\(--ink\)/);
    assert.match(css, /--ink:\s*var\(--color-text\)/);
    // Design 4a allows short transitions, only inside the no-preference block.
    const start = css.indexOf("@media (prefers-reduced-motion: no-preference)");
    assert.ok(start > 0, "no-preference block");
    let depth = 0;
    let end = css.indexOf("{", start);
    for (let i = end; i < css.length; i++) {
      if (css[i] === "{") depth++;
      if (css[i] === "}" && --depth === 0) {
        end = i;
        break;
      }
    }
    const outside = css.slice(0, start) + css.slice(end + 1);
    assert.doesNotMatch(outside, /transition|animation/);
    assert.match(css, /html:not\(\[data-theme\]\) \.theme-toggle/);
  });

  it("keeps the theme scripts off the editor page", () => {
    const admin = read("self-edit/admin/index.html");
    assert.doesNotMatch(admin, /theme\.js|data-theme|theme-toggle/);
  });

  it("keeps Decap off public pages", () => {
    for (const file of ["_layouts/default.html", "_includes/theme-head.html", "assets/js/theme.js"]) {
      assert.doesNotMatch(read(file), /decap|netlify-cms|unpkg|jsdelivr/i, file);
    }
  });
});
