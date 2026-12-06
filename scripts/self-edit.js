#!/usr/bin/env node
"use strict";

const path = require("node:path");
const { parseArgs, enable, disable, status } = require("./lib/self-edit");

function main(argv, env = process.env) {
  const { command, options } = parseArgs(argv, env);
  const { root: rootOption, ...settings } = options;
  const root = path.resolve(rootOption ?? path.join(__dirname, ".."));

  if (command === "on") {
    const admin = enable(root, settings);
    process.stdout.write(`Self-edit is on. Wrote ${admin}\n`);
    if (settings.local) {
      process.stdout.write("Local test only. Do not commit admin/; run off when done.\n");
    } else {
      process.stdout.write("Commit admin/ and rebuild the site to publish the editing page at /admin/.\n");
    }
  } else if (command === "off") {
    const removed = disable(root);
    process.stdout.write(
      removed ? "Self-edit is off. Removed admin/. Commit and rebuild.\n" : "Self-edit was already off.\n"
    );
  } else {
    process.stdout.write(`${status(root)}\n`);
  }
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
}

module.exports = { main };
