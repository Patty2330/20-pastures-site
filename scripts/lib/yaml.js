"use strict";

const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

// Ruby is already required to build the site, and its parser reads the same
// YAML that Jekyll does, however an editor quoted it.
const SCRIPT = [
  'text = STDIN.read.force_encoding("UTF-8")',
  "data = YAML.safe_load(text, permitted_classes: [Date, Time], aliases: true)",
  "print JSON.generate(data)",
].join("\n");

function loadYaml(text) {
  const json = execFileSync("ruby", ["-ryaml", "-rjson", "-rdate", "-e", SCRIPT], {
    input: String(text),
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(json);
}

function loadYamlFile(file) {
  return loadYaml(fs.readFileSync(file, "utf8"));
}

module.exports = { loadYaml, loadYamlFile };
