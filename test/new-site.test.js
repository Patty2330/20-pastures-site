"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { listPresetSlugs } = require("../scripts/lib/niche");
const { createSite, toYaml } = require("../scripts/lib/site");

function run(args) {
  return execFileSync("node", ["scripts/new-site.js", ...args], {
    encoding: "utf8",
  });
}

describe("new-site", () => {
  it("writes a client file for a niche slug", () => {
    const out = path.join(os.tmpdir(), `site-plumb-${process.pid}.yml`);
    run([
      "--niche",
      "plumbing",
      "--name",
      "Ace Plumbing",
      "--phone",
      "(931) 555-0142",
      "--out",
      out,
    ]);
    const yaml = fs.readFileSync(out, "utf8");
    fs.unlinkSync(out);
    assert.match(yaml, /^name: "Ace Plumbing"$/m);
    assert.match(yaml, /^niche: "plumbing"$/m);
    assert.match(yaml, /^phone: "\(931\) 555-0142"$/m);
    assert.match(yaml, /^email: ""$/m);
    assert.match(yaml, /access_key: ""/);
    assert.match(yaml, /^footer_credit: ""$/m);
    const agency = ["Gate", "way Web"].join("");
    const river = ["Red", " River"].join("");
    assert.doesNotMatch(yaml, new RegExp(agency, "i"));
    assert.doesNotMatch(yaml, new RegExp(river, "i"));
    assert.match(yaml, /button_label: "Get a quote"/);
    assert.match(yaml, /^    image: ""\n    price: ""$/m);
  });

  it("accepts a lead category and escapes quotes in the name", () => {
    const site = createSite({
      niche: "Plumbing / home repair",
      name: 'Joe "Ace" Plumbing',
      phone: "931-555-0142",
      city: "Clarksville",
    });
    assert.equal(site.niche, "plumbing");
    assert.deepEqual(site.service_area, ["Clarksville"]);
    assert.equal(site.quote_form.access_key, "");
    assert.equal(site.footer_credit, "");
    const yaml = toYaml(site);
    assert.match(yaml, /name: "Joe \\"Ace\\" Plumbing"/);
    assert.match(yaml, /city: "Clarksville"/);
  });

  it("writes starter copy for every preset", () => {
    for (const slug of listPresetSlugs()) {
      const site = createSite({
        niche: slug,
        name: "Sample Co",
        phone: "(555) 555-0100",
      });
      assert.equal(site.niche, slug);
      assert.ok(site.hero.headline.length > 0);
      assert.ok(site.services.length > 0);
      assert.equal(site.quote_form.access_key, "");
      assert.equal(site.footer_credit, "");
      for (const service of site.services) {
        assert.equal(service.price, "", slug);
      }
      const yaml = toYaml(site);
      assert.equal(yaml.match(/^    price: ""$/gm).length, site.services.length);
      const agency = ["Gate", "way Web"].join("");
      const river = ["Red", " River"].join("");
      assert.doesNotMatch(yaml, new RegExp(`${agency}|${river}`, "i"));
      assert.doesNotMatch(yaml, /24\/7|licensed|\$\d/i);
    }
  });

  it("refuses an unknown niche without writing a file", () => {
    const out = path.join(os.tmpdir(), `site-unknown-${process.pid}.yml`);
    assert.throws(() =>
      run(["--niche", "dentist", "--name", "X", "--phone", "555", "--out", out])
    );
    assert.equal(fs.existsSync(out), false);
  });

  it("refuses a run that is missing a flag", () => {
    assert.throws(() => run(["--niche", "plumbing", "--name", "Ace"]));
  });
});
