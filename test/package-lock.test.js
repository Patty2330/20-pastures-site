"use strict";

// The site ships no npm packages. package.json declares no dependencies and
// package-lock.json holds only the root entry, so `npm ci` installs nothing
// (the browser tests take Playwright from outside the repo). Fails if a
// third-party package is added to either file.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (name) => JSON.parse(fs.readFileSync(path.join(root, name), "utf8"));
const pkg = read("package.json");
const lock = read("package-lock.json");
const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
  "bundleDependencies",
  "bundledDependencies",
];

describe("npm packages", () => {
  it("declares no dependencies in package.json", () => {
    for (const field of DEPENDENCY_FIELDS) {
      assert.equal(pkg[field], undefined, `package.json has ${field}`);
    }
  });

  it("locks only the root package in package-lock.json", () => {
    assert.equal(lock.name, pkg.name, "package-lock.json name");
    assert.ok(lock.packages, "package-lock.json has a packages list");
    assert.deepEqual(Object.keys(lock.packages), [""], "package-lock.json packages");
    assert.deepEqual(Object.keys(lock.dependencies || {}), [], "package-lock.json dependencies");
    for (const field of DEPENDENCY_FIELDS) {
      assert.equal(lock.packages[""][field], undefined, `package-lock.json root entry has ${field}`);
    }
  });
});
