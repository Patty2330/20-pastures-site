"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { phoneDigits, telHref } = require("../scripts/lib/phone");

function rubyTel(input) {
  const code = `
    require "liquid"
    require "./_plugins/phone_filter"
    obj = Object.new
    obj.extend(Jekyll::PhoneFilter)
    puts obj.tel_href(ARGV[0])
  `;
  return execFileSync(
    "bundle",
    ["exec", "ruby", "-e", code, input == null ? "" : String(input)],
    { encoding: "utf8" }
  ).trim();
}

const CASES = [
  ["(555) 555-0100", "5555550100"],
  ["+1 (931) 555-0142", "19315550142"],
  ["931.555.0142", "9315550142"],
  ["931 555 0142", "9315550142"],
  ["931-555-0142", "9315550142"],
  ["", ""],
  ["   ", ""],
  ["() - .", ""],
  ["call 555-0100", "5550100"],
];

describe("tel: links", () => {
  for (const [input, digits] of CASES) {
    it(`formats ${JSON.stringify(input)}`, () => {
      assert.equal(phoneDigits(input), digits);
      const expected = digits ? `tel:${digits}` : "";
      assert.equal(telHref(input), expected);
      assert.equal(rubyTel(input), expected);
    });
  }
});
