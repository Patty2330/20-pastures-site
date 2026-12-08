"use strict";

// Syntax check for the repo's JavaScript with `node --check`: the browser
// scripts, the build scripts and their helpers, the tests, and the login
// worker. No packages needed. Run with `npm run lint`.

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..");
const DIRS = ["assets/js", "scripts", "scripts/lib", "test", "self-edit/oauth-worker"];

const files = DIRS.flatMap((dir) =>
  fs
    .readdirSync(path.join(root, dir))
    .filter((name) => /\.[cm]?js$/.test(name))
    .sort()
    .map((name) => path.join(dir, name))
);

let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], { cwd: root, encoding: "utf8" });
  if (result.status !== 0) {
    failed += 1;
    process.stderr.write(`${file}\n${result.stderr || result.error}\n`);
  }
}
console.log(`lint: node --check on ${files.length} files, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
