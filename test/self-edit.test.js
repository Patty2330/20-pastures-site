"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync, spawnSync } = require("node:child_process");
const { loadYaml, loadYamlFile } = require("../scripts/lib/yaml");
const { createSite } = require("../scripts/lib/site");
const { parseArgs, validate, loadPin, render, status } = require("../scripts/lib/self-edit");

const root = path.join(__dirname, "..");
const script = path.join(root, "scripts", "self-edit.js");
const GOOD = [
  "--repo", "acme/site",
  "--branch", "main",
  "--site-url", "https://example.com",
  "--auth-url", "https://auth.example.com",
];
const SETTINGS = {
  repo: "acme/site",
  branch: "main",
  siteUrl: "https://example.com",
  authUrl: "https://auth.example.com",
};

const temps = [];

function tempSite() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "self-edit-"));
  fs.writeFileSync(path.join(dir, "_config.yml"), "title: \"\"\n");
  temps.push(dir);
  return dir;
}

function run(args, env = {}) {
  const clean = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith("SELF_EDIT_"))
  );
  return spawnSync("node", [script, ...args], { encoding: "utf8", env: { ...clean, ...env } });
}

function ok(args, env) {
  const result = run(args, env);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

/** Key paths of a data tree. List items are merged, so order does not matter. */
function dataPaths(value, prefix = "", found = new Set()) {
  if (Array.isArray(value)) {
    for (const item of value) dataPaths(item, prefix, found);
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      const name = prefix ? `${prefix}.${key}` : key;
      found.add(name);
      dataPaths(child, name, found);
    }
  }
  return found;
}

/** Field path to field definition, for Decap or Pages CMS field lists. */
function fieldMap(fields, prefix = "", found = new Map()) {
  for (const field of fields) {
    const name = prefix ? `${prefix}.${field.name}` : field.name;
    found.set(name, field);
    if (field.fields) fieldMap(field.fields, name, found);
  }
  return found;
}

// Kept apart from the suite below, whose setup cannot run with a bad pin.
describe("self-edit pin", () => {
  it("names one exact Decap release", () => {
    const pin = JSON.parse(fs.readFileSync(path.join(root, "self-edit", "decap.json"), "utf8"));
    assert.match(pin.version, /^\d+\.\d+\.\d+$/);
    assert.equal(pin.url, `https://cdn.jsdelivr.net/npm/decap-cms@${pin.version}/dist/decap-cms.js`);
    assert.match(pin.integrity, /^sha384-[A-Za-z0-9+/]{64}$/);
  });

  it("rejects a pin that floats or does not match its version", () => {
    const pin = loadPin();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "self-edit-pin-"));
    const file = path.join(dir, "decap.json");
    const bad = [
      { version: "^3.0.0", url: "https://cdn.jsdelivr.net/npm/decap-cms@^3.0.0/dist/decap-cms.js" },
      { version: "3", url: "https://cdn.jsdelivr.net/npm/decap-cms@3/dist/decap-cms.js" },
      { url: "https://cdn.jsdelivr.net/npm/decap-cms/dist/decap-cms.js" },
      { integrity: "" },
    ];
    for (const change of bad) {
      fs.writeFileSync(file, JSON.stringify({ ...pin, ...change }));
      assert.throws(() => loadPin(file), /decap\.json/, JSON.stringify(change));
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe("self-edit", () => {
  let site;
  let page;
  let config;
  let fields;

  before(() => {
    site = tempSite();
    ok(["on", ...GOOD, "--root", site]);
    page = fs.readFileSync(path.join(site, "admin", "index.html"), "utf8");
    config = loadYamlFile(path.join(site, "admin", "config.yml"));
    fields = fieldMap(config.collections[0].files[0].fields);
  });

  after(() => {
    for (const dir of temps) fs.rmSync(dir, { recursive: true, force: true });
  });

  it("keeps the editor sources and the docs out of the built site", () => {
    const { exclude } = loadYamlFile(path.join(root, "_config.yml"));
    assert.ok(exclude.includes("self-edit"));
    assert.ok(exclude.includes("docs"));
    assert.ok(!exclude.includes("admin"));
  });

  it("is off in the template", () => {
    const data = loadYamlFile(path.join(root, "_data", "site.yml"));
    if (data.name === "Your Business Name") {
      assert.equal(fs.existsSync(path.join(root, "admin")), false);
    }
    assert.equal(status(tempSite()), "off");
  });

  it("writes an unindexed editing page", () => {
    assert.match(page, /<meta name="robots" content="noindex, nofollow">/);
    assert.match(page, /<html lang="en">/);
    assert.match(page, /<title>Site editor<\/title>/);
    assert.doesNotMatch(page, /__[A-Z_]+__/);
  });

  it("loads one script, at an exact version, with integrity", () => {
    const sources = [...page.matchAll(/<script[^>]*\ssrc="([^"]*)"[^>]*>/g)];
    assert.equal(sources.length, 1);
    const [tag, src] = sources[0];
    assert.match(src, /^https:\/\/cdn\.jsdelivr\.net\/npm\/decap-cms@\d+\.\d+\.\d+\/dist\/decap-cms\.js$/);
    assert.match(tag, /integrity="sha384-[A-Za-z0-9+/]{64}"/);
    assert.match(tag, /crossorigin="anonymous"/);
    const pin = loadPin();
    assert.equal(src, pin.url);
    assert.ok(tag.includes(pin.integrity));
  });

  it("points the editor at the client's repo and login worker", () => {
    assert.deepEqual(config.backend, {
      name: "github",
      repo: "acme/site",
      branch: "main",
      base_url: "https://auth.example.com",
      auth_scope: "public_repo",
    });
    assert.equal(config.local_backend, false);
    assert.equal(config.site_url, "https://example.com");
    assert.equal(config.collections.length, 1);
    assert.equal(config.collections[0].files[0].file, "_data/site.yml");
  });

  it("covers every key in site.yml and invents none", () => {
    const data = loadYamlFile(path.join(root, "_data", "site.yml"));
    const generated = createSite({ niche: "plumbing", name: "Sample Co", phone: "(555) 555-0100" });
    const pages = loadYamlFile(path.join(root, ".pages.yml"));
    const pageFields = fieldMap(pages.content[0].fields);
    for (const key of [...dataPaths(data), ...dataPaths(generated)]) {
      assert.ok(fields.has(key), `config.yml has no field for ${key}`);
    }
    // photos and faqs start empty, so their item keys come from Pages CMS.
    const empty = ["photos.src", "photos.alt", "faqs.question", "faqs.answer"];
    const known = new Set([...dataPaths(generated), ...empty]);
    for (const key of fields.keys()) {
      assert.ok(known.has(key), `config.yml field ${key} is not a site.yml key`);
    }
    assert.deepEqual([...fields.keys()].sort(), [...pageFields.keys()].sort());
  });

  it("keeps the price field in both editors", () => {
    const pages = loadYamlFile(path.join(root, ".pages.yml"));
    assert.equal(fieldMap(pages.content[0].fields).get("services.price").type, "string");
    const price = fields.get("services.price");
    assert.equal(price.widget, "string");
    assert.equal(price.required, false);
    assert.equal(price.default, undefined);
  });

  it("does not let a client change the preset or the language", () => {
    assert.equal(fields.get("niche").widget, "hidden");
    assert.equal(fields.get("lang").widget, "hidden");
  });

  it("stores uploads where the templates look, with no outside image links", () => {
    assert.equal(config.media_folder, "images");
    assert.equal(config.public_folder, "/images");
    const pages = loadYamlFile(path.join(root, ".pages.yml"));
    assert.equal(config.media_folder, pages.media.input);
    assert.equal(config.public_folder, pages.media.output);
    const images = [...fields].filter(([, field]) => field.widget === "image");
    assert.deepEqual(images.map(([key]) => key).sort(), ["hero.image", "photos.src", "services.image"]);
    for (const [key, field] of images) {
      assert.equal(field.choose_url, false, key);
      assert.equal(field.media_library.config.max_file_size, 2000000, key);
    }
  });

  it("requires a photo and a description for every gallery item", () => {
    // Decap treats a field as required unless it says otherwise.
    assert.equal(fields.get("photos.src").required, true);
    assert.equal(fields.get("photos.alt").required, true);
    const [pattern] = fields.get("photos.alt").pattern;
    assert.equal(new RegExp(pattern).test("   "), false);
    assert.equal(new RegExp(pattern).test("The shop front"), true);
  });

  it("refuses to save a hero photo without a description", () => {
    let listener;
    const inline = page.match(/<script>([\s\S]*?)<\/script>/)[1];
    vm.runInNewContext(inline, {
      window: { CMS: { registerEventListener: (value) => (listener = value) } },
    });
    assert.equal(listener.name, "preSave");
    const save = (hero) =>
      listener.handler({
        entry: { get: () => ({ getIn: ([, key]) => hero[key] }) },
      });
    assert.throws(() => save({ image: "/images/a.jpg" }), /description/);
    assert.throws(() => save({ image: "/images/a.jpg", image_alt: "  " }), /description/);
    assert.equal(save({ image: "/images/a.jpg", image_alt: "Shop front" }), undefined);
    assert.equal(save({ image: "", image_alt: "" }), undefined);
  });

  it("rejects bad repos, branches, scopes, and addresses", () => {
    const bad = [
      { repo: "acme" },
      { repo: "acme/site/extra" },
      { repo: "https://github.com/acme/site" },
      { repo: "acme/.." },
      { branch: "a..b" },
      { branch: "-x" },
      { branch: "main\nlocal_backend: true" },
      { scope: "admin:org" },
      { siteUrl: "http://example.com" },
      { siteUrl: "http://localhost:4000" },
      { siteUrl: "example.com" },
      { siteUrl: "https://user:pass@example.com" },
      { authUrl: "http://auth.example.com" },
      { authUrl: "https://auth.example.com/path" },
      { authUrl: "https://auth.example.com/?token=x" },
      { repo: undefined },
      { authUrl: undefined },
    ];
    for (const change of bad) {
      assert.throws(() => validate({ ...SETTINGS, ...change }), Error, JSON.stringify(change));
    }
    assert.throws(() => validate({ local: true, siteUrl: "http://example.com" }), /https/);
    const dir = tempSite();
    const result = run(["on", ...GOOD, "--site-url", "http://example.com", "--root", dir]);
    assert.notEqual(result.status, 0);
    assert.equal(fs.existsSync(path.join(dir, "admin")), false);
  });

  it("has no way to pass a secret, and does not echo one", () => {
    const fake = "not-a-real-value-123";
    for (const extra of [
      ["--client-secret", fake],
      ["--token", fake],
      ["--client-id", fake],
      ["--access-key", fake],
      [`--client-secret=${fake}`],
      [fake],
    ]) {
      const dir = tempSite();
      const result = run(["on", ...GOOD, "--root", dir, ...extra]);
      assert.notEqual(result.status, 0, extra[0]);
      assert.ok(!`${result.stdout}${result.stderr}`.includes(fake), extra[0]);
      assert.equal(fs.existsSync(path.join(dir, "admin")), false);
    }
    const files = render(SETTINGS);
    assert.doesNotMatch(Object.values(files).join("\n"), /client_secret|client_id|app_id/i);
  });

  it("reads settings from the environment, except in a local test", () => {
    const env = { SELF_EDIT_REPO: "env/site", SELF_EDIT_BRANCH: "live" };
    assert.equal(parseArgs(["on"], env).options.repo, "env/site");
    assert.equal(parseArgs(["on", "--repo", "flag/site"], env).options.repo, "flag/site");
    assert.equal(parseArgs(["on", "--local"], env).options.repo, undefined);
  });

  it("marks a local test and reports it", () => {
    const dir = tempSite();
    ok(["on", "--local", "--root", dir]);
    assert.equal(ok(["status", "--root", dir]), "on (local)\n");
    assert.equal(loadYaml(fs.readFileSync(path.join(dir, "admin", "config.yml"), "utf8")).local_backend, true);
    ok(["on", ...GOOD, "--root", dir]);
    assert.equal(ok(["status", "--root", dir]), "on\n");
  });

  it("removes only what it wrote", () => {
    const dir = tempSite();
    ok(["on", ...GOOD, "--root", dir]);
    ok(["off", "--root", dir]);
    assert.equal(fs.existsSync(path.join(dir, "admin")), false);
    assert.equal(ok(["status", "--root", dir]), "off\n");
    ok(["off", "--root", dir]);

    const admin = path.join(dir, "admin");
    fs.mkdirSync(admin);
    fs.writeFileSync(path.join(admin, "index.html"), "<p>hand made</p>\n");
    assert.equal(ok(["status", "--root", dir]), "unmanaged\n");
    for (const args of [["off"], ["on", ...GOOD]]) {
      assert.notEqual(run([...args, "--root", dir]).status, 0);
      assert.equal(fs.readFileSync(path.join(admin, "index.html"), "utf8"), "<p>hand made</p>\n");
    }

    fs.rmSync(admin, { recursive: true });
    ok(["on", ...GOOD, "--root", dir]);
    fs.writeFileSync(path.join(admin, "notes.txt"), "keep me\n");
    assert.notEqual(run(["off", "--root", dir]).status, 0);
    assert.equal(fs.existsSync(path.join(admin, "notes.txt")), true);
  });

  it("ships no admin folder in git for the template", () => {
    const data = loadYamlFile(path.join(root, "_data", "site.yml"));
    if (data.name !== "Your Business Name") return;
    const tracked = execFileSync("git", ["ls-files", "admin"], { cwd: root, encoding: "utf8" });
    assert.equal(tracked, "");
  });
});
