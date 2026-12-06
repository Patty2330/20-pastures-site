#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { root } = require("./lib/niche");
const { createSite, toYaml } = require("./lib/site");

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      throw new Error(`Unexpected argument: ${token}`);
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      throw new Error(`Missing value for --${key}`);
    }
    args[key] = next;
    i += 1;
  }
  return args;
}

function main(argv) {
  const args = parseArgs(argv);
  if (!args.niche || !args.name || !args.phone) {
    throw new Error(
      'Missing --niche, --name, and --phone.\nExample: node scripts/new-site.js --niche plumbing --name "Ace Plumbing" --phone "(931) 555-0142"'
    );
  }

  const site = createSite({
    niche: args.niche,
    name: args.name,
    phone: args.phone,
    email: args.email,
    city: args.city,
    serviceArea: args["service-area"],
  });
  const yaml = toYaml(site);
  const out = args.out
    ? path.resolve(args.out)
    : path.join(root, "_data", "site.yml");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, yaml);
  process.stdout.write(`Wrote ${out} (${site.niche})\n`);
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
}

module.exports = { main, parseArgs };
