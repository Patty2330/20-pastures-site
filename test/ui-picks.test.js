"use strict";

// The five UI picks (plain HTML and CSS, no new library):
// 1. "How ordering works" steps on Pickup and Shop (_includes/order-steps.html),
//    only once a confirmed phone is set (like the order card)
// 2. Hero underline swash under one headline phrase (_includes/hero-headline.html)
// 3. Kids Program photo-plus-text split with the placeholder donate button
// 4. Decorative squiggle arrow beside the Shop order list (wide screens only)
// 5. FAQ rows with a turning chevron (CSS only; nothing renders without FAQs)
//
// Builds the site as it is (phone empty) and a temp copy with a test phone
// and one test FAQ, so the repo's _data files are never touched. Business
// details come from _data, so no business name is written here.

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { loadYamlFile } = require("../scripts/lib/yaml");
const { telHref } = require("../scripts/lib/phone");

const root = path.join(__dirname, "..");
const baseurl = loadYamlFile(path.join(root, "_config.yml")).baseurl || "";
const site = loadYamlFile(path.join(root, "_data", "site.yml"));
const farm = loadYamlFile(path.join(root, "_data", "farm.yml"));
const css = fs.readFileSync(path.join(root, "assets", "css", "site.css"), "utf8");

// A test-only number in the 555 range (as in test/phone.test.js). It goes
// into a temp copy of the site, never into the repo's _data.
const TEST_PHONE = "(555) 555-0100";
const TEST_FAQ = { question: "Fixture question for the test build", answer: "Fixture answer for the test build." };

const temps = [];
const plain = {};
const phoned = {};

function build(source, dest) {
  execFileSync("bundle", ["exec", "jekyll", "build", "--quiet", "--source", source, "--destination", dest], {
    cwd: root,
    env: { ...process.env, JEKYLL_ENV: "production" },
    stdio: ["ignore", "ignore", "inherit"],
  });
}

function tempDir(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

const SKIP_COPY = new Set([".git", "vendor", "node_modules", "_site", ".jekyll-cache", ".bundle"]);

function read(dir, rel) {
  return fs.readFileSync(path.join(dir, rel), "utf8");
}

/** The steps section of a built page, or null. */
function stepsOf(page) {
  const m = page.match(/<section class="wrap band order-steps"[\s\S]*?<\/section>/);
  return m ? m[0] : null;
}

/** Render the hero headline include with real Liquid. */
function renderHeadline(text, highlight) {
  const script = [
    'require "liquid"',
    'require "json"',
    'source = File.read("_includes/hero-headline.html", encoding: "UTF-8")',
    'data = JSON.parse(STDIN.read.force_encoding("UTF-8"))',
    "print Liquid::Template.parse(source).render!(data)",
  ].join("\n");
  const include = {};
  if (text !== undefined) include.text = text;
  if (highlight !== undefined) include.highlight = highlight;
  return execFileSync("bundle", ["exec", "ruby", "-e", script], {
    cwd: root,
    input: JSON.stringify({ include }),
    encoding: "utf8",
    stdio: ["pipe", "pipe", "ignore"],
  });
}

/** Render an include on its own with real Liquid and the given variables. */
function renderInclude(name, vars) {
  const script = [
    'require "liquid"',
    'require "json"',
    `source = File.read("_includes/${name}", encoding: "UTF-8")`,
    'data = JSON.parse(STDIN.read.force_encoding("UTF-8"))',
    "print Liquid::Template.parse(source).render!(data)",
  ].join("\n");
  return execFileSync("bundle", ["exec", "ruby", "-e", script], {
    cwd: root,
    input: JSON.stringify(vars),
    encoding: "utf8",
    stdio: ["pipe", "pipe", "ignore"],
  });
}

/** Visible text of an HTML fragment (tags dropped, entities decoded). */
function textOf(html) {
  return html
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

/** CSS with every prefers-reduced-motion: no-preference block removed. */
function cssOutsideMotionBlocks(text) {
  let out = text;
  const marker = "@media (prefers-reduced-motion: no-preference) {";
  for (let at = out.indexOf(marker); at >= 0; at = out.indexOf(marker)) {
    let depth = 0;
    let end = at + marker.length - 1;
    for (; end < out.length; end++) {
      if (out[end] === "{") depth++;
      else if (out[end] === "}" && --depth === 0) break;
    }
    out = out.slice(0, at) + out.slice(end + 1);
  }
  return out;
}

/** The body of the first rule whose selector line is exactly `selector`. */
function rule(text, selector) {
  const re = new RegExp(`(?:^|\\n)\\s*${selector.replace(/[.*+?^${}()|[\]\\:]/g, "\\$&")}\\s*\\{([^}]*)\\}`);
  const m = text.match(re);
  return m ? m[1] : null;
}

/** The body of the @media block that starts with `head`. */
function mediaBlock(text, head) {
  const at = text.indexOf(head);
  assert.ok(at >= 0, `missing ${head}`);
  let depth = 0;
  for (let i = at + head.length - 1; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0) return text.slice(at + head.length, i);
  }
  throw new Error(`unclosed ${head}`);
}

before(() => {
  const dest = tempDir("ui-picks-plain-");
  build(root, dest);
  for (const rel of ["index.html", "shop/index.html", "pickup/index.html", "kids-program/index.html"]) {
    plain[rel] = read(dest, rel);
  }

  // Temp copy with a test phone and one test FAQ.
  const src = tempDir("ui-picks-src-");
  fs.cpSync(root, src, { recursive: true, filter: (from) => !SKIP_COPY.has(path.basename(from)) });
  const sitePath = path.join(src, "_data", "site.yml");
  let yml = fs.readFileSync(sitePath, "utf8");
  const withPhone = yml.replace(/^phone: ""$/m, `phone: "${TEST_PHONE}"`);
  assert.notEqual(withPhone, yml, "site.yml has an empty phone line");
  const withFaq = withPhone.replace(
    /^faqs: \[\]$/m,
    `faqs:\n  - question: "${TEST_FAQ.question}"\n    answer: "${TEST_FAQ.answer}"`
  );
  assert.notEqual(withFaq, withPhone, "site.yml has an empty faqs list");
  fs.writeFileSync(sitePath, withFaq);
  const dest2 = tempDir("ui-picks-phone-");
  build(src, dest2);
  for (const rel of ["shop/index.html", "pickup/index.html"]) phoned[rel] = read(dest2, rel);
});

after(() => {
  for (const dir of temps) fs.rmSync(dir, { recursive: true, force: true });
});

describe("pick 1: how ordering works", () => {
  it("shows no steps on Pickup or Shop while the phone is empty, like the order card", () => {
    assert.equal(site.phone, "", "the repo's phone stays empty");
    for (const rel of ["pickup/index.html", "shop/index.html"]) {
      const page = plain[rel];
      assert.equal(stepsOf(page), null, `${rel}: no steps block`);
      assert.doesNotMatch(page, /order-steps|How ordering works|class="steps"|class="step"/, `${rel}: no steps markup`);
      assert.doesNotMatch(page, /Get in touch to order/, `${rel}: no contact invitation`);
      assert.doesNotMatch(page, /class="order-card"/, `${rel}: no order card either`);
    }
  });

  it("keeps no no-phone branch in the include: it renders nothing without a phone", () => {
    const source = fs.readFileSync(path.join(root, "_includes", "order-steps.html"), "utf8");
    assert.doesNotMatch(source, /Get in touch|contact_placeholder/, "no fallback wording");
    assert.match(source, /^\{%- comment -%\}[\s\S]*?\{%- endcomment -%\}\n\{%- if call_href\.size > 0 -%\}/, "guarded first");
    assert.match(source, /\{%- endif -%\}\n$/, "guard closes the file");
    for (const call_href of ["", null]) {
      assert.equal(renderInclude("order-steps.html", { call_href, farm }), "", `call_href ${JSON.stringify(call_href)}`);
    }
    for (const rel of ["pickup.html", "shop.html"]) {
      const page = fs.readFileSync(path.join(root, rel), "utf8");
      assert.match(page, /\{%- if call_href\.size > 0 -%\}\s*\{%- include order-steps\.html/, `${rel}: guarded include`);
    }
  });

  it("renders three numbered steps on Pickup and Shop once a phone is set", () => {
    for (const rel of ["pickup/index.html", "shop/index.html"]) {
      const steps = stepsOf(phoned[rel]);
      assert.ok(steps, `${rel}: steps block`);
      assert.match(steps, /<h2 id="[a-z-]+-title">How ordering works<\/h2>/, rel);
      assert.match(steps, /<ol class="steps">/, `${rel}: an ordered list`);
      assert.equal((steps.match(/<li class="step">/g) || []).length, 3, `${rel}: three steps`);
      assert.ok(steps.includes("Ask what is available and for current prices."), `${rel}: step 2`);
      assert.ok(steps.includes(farm.pickup.line), `${rel}: step 3 pickup line`);
      assert.doesNotMatch(steps, /Get in touch|undefined|null|NaN|href=""|href="#"|<a\b[^>]*>\s*<\/a>/, rel);
      // Numbers come from CSS counters, so the copy (less the phone) has no digits.
      assert.doesNotMatch(textOf(steps).split(TEST_PHONE).join(" "), /\d/, `${rel}: no numbers in the step copy`);
      for (const [, href] of steps.matchAll(/href="([^"]*)"/g)) {
        assert.ok(/^(tel|sms):\d+$/.test(href) || href.startsWith(`${baseurl}/`), `${rel}: ${href}`);
      }
    }
    // The Shop version links to the Pickup page with a 44px target.
    assert.ok(stepsOf(phoned["shop/index.html"]).includes(`<a class="step__more" href="${baseurl}/pickup/">`));
    assert.doesNotMatch(stepsOf(phoned["pickup/index.html"]), /step__more/);
    assert.match(rule(css, ".step__more"), /min-height:\s*44px/);
  });

  it("adds Text and Call links to step 1 on Shop, but not on Pickup under its order card", () => {
    const tel = telHref(TEST_PHONE);
    assert.equal(tel, "tel:5555550100");
    const sms = tel.replace("tel:", "sms:");
    for (const rel of ["pickup/index.html", "shop/index.html"]) {
      const steps = stepsOf(phoned[rel]);
      const first = steps.match(/<li class="step">([\s\S]*?)<\/li>/)[1];
      assert.ok(first.includes(farm.order_line.replace(/&/g, "&amp;")), `${rel}: order line in step 1`);
      const hrefs = [...steps.matchAll(/href="((?:tel|sms):[^"]*)"/g)].map((m) => m[1]);
      if (rel === "shop/index.html") {
        assert.deepEqual(hrefs, [sms, tel], `${rel}: text then call, digits only`);
        assert.ok(first.includes(TEST_PHONE), `${rel}: the number is shown`);
        assert.match(first, /class="step__links"/, rel);
      } else {
        assert.deepEqual(hrefs, [], `${rel}: no repeat of the order card links`);
        assert.doesNotMatch(first, /step__links|btn/, rel);
        // The order card right above still has them.
        const card = phoned[rel].match(/<section class="order-card"[\s\S]*?<\/section>/);
        assert.ok(card, `${rel}: order card`);
        assert.ok(card[0].includes(`href="${sms}"`) && card[0].includes(`href="${tel}"`), `${rel}: card links`);
        assert.ok(phoned[rel].indexOf("order-card") < phoned[rel].indexOf("order-steps"), `${rel}: card above steps`);
      }
    }
  });

  it("stacks on phones and sits in a row of three on wider screens, in 4a style", () => {
    const step = rule(css, ".step");
    assert.match(step, /border:\s*var\(--line\)/);
    assert.match(step, /box-shadow:\s*4px 4px 0 var\(--shadow\)/);
    const badge = rule(css, ".step::before");
    assert.match(badge, /content:\s*counter\(step\)/);
    assert.match(badge, /background:\s*var\(--color-cta\)/);
    assert.match(badge, /color:\s*var\(--color-cta-text\)/);
    assert.match(badge, /border:\s*3px solid var\(--ink\)/);
    assert.match(rule(css, ".steps"), /display:\s*grid/);
    assert.doesNotMatch(rule(css, ".steps"), /grid-template-columns/, "one column on phones");
    const wide = mediaBlock(css, "@media (min-width: 48rem) {");
    assert.match(rule(wide, ".steps"), /grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/);
  });
});

describe("pick 2: hero underline swash", () => {
  const SVG = /<svg class="swash__line" aria-hidden="true" focusable="false"[^>]*>[\s\S]*?<\/svg>/;

  it("wraps the configured phrase in the built hero headline", () => {
    assert.ok(site.hero.highlight, "site.yml sets hero.highlight");
    assert.ok(site.hero.headline.includes(site.hero.highlight), "the phrase is part of the headline");
    const h1 = plain["index.html"].match(/<h1 id="hero-title">([\s\S]*?)<\/h1>/)[1];
    assert.equal(textOf(h1), site.hero.headline, "the heading reads as the headline");
    const esc = site.hero.highlight.replace(/&/g, "&amp;");
    assert.ok(h1.includes(`<span class="swash">${esc}<svg class="swash__line"`), h1);
    assert.match(h1, SVG);
    assert.equal((h1.match(/<span/g) || []).length, (h1.match(/<\/span>/g) || []).length);
  });

  it("marks only the first match and escapes every part", () => {
    const out = renderHeadline("A & B <i> & B again", "& B");
    assert.equal((out.match(/class="swash"/g) || []).length, 1);
    assert.ok(out.startsWith('A <span class="swash">&amp; B<svg'), out);
    assert.ok(out.endsWith("</svg></span> &lt;i&gt; &amp; B again"), out);
    assert.doesNotMatch(out, /<i>/);
    assert.equal(textOf(out), "A & B <i> & B again");
    const lead = renderHeadline('<b>"x"</b> & B', "B");
    assert.ok(lead.startsWith("&lt;b&gt;&quot;x&quot;&lt;/b&gt; &amp; <span class=\"swash\">B<svg"), lead);
  });

  it("handles a phrase at the start, at the end, and as the whole headline", () => {
    assert.ok(renderHeadline("Fresh eggs here.", "Fresh").startsWith('<span class="swash">Fresh<svg'));
    assert.match(renderHeadline("Fresh eggs here.", "here."), /^Fresh eggs <span class="swash">here\.<svg[\s\S]*<\/svg><\/span>$/);
    assert.match(renderHeadline("Fresh eggs", "Fresh eggs"), /^<span class="swash">Fresh eggs<svg[\s\S]*<\/svg><\/span>$/);
  });

  it("prints the headline unchanged when the phrase is empty, blank, missing, or not found", () => {
    const headline = "Fresh & local <b>eggs</b>";
    const escaped = "Fresh &amp; local &lt;b&gt;eggs&lt;/b&gt;";
    for (const hl of [undefined, null, "", "   ", "fresh", "Not here", "eggs!"]) {
      const out = renderHeadline(headline, hl);
      assert.equal(out, escaped, `highlight ${JSON.stringify(hl)}`);
    }
    assert.equal(renderHeadline(undefined, "x"), "");
  });

  it("keeps the field in step in Pages CMS, the editor config, and the scaffold", () => {
    const pages = loadYamlFile(path.join(root, ".pages.yml"));
    const hero = pages.content[0].fields.find((f) => f.name === "hero");
    const field = hero.fields.find((f) => f.name === "highlight");
    assert.ok(field, ".pages.yml hero.highlight");
    assert.equal(field.type, "string");
    assert.ok(!field.required, "optional");
    const decap = fs.readFileSync(path.join(root, "self-edit", "admin", "config.yml"), "utf8");
    assert.match(decap, /- name: "highlight"\n\s+label: "Underlined phrase"\n\s+widget: string\n\s+required: false/);
    const { createSite, toYaml } = require("../scripts/lib/site");
    const generated = createSite({ niche: "plumbing", name: "Sample Co", phone: "" });
    assert.equal(generated.hero.highlight, "");
    assert.match(toYaml(generated), /\n {2}highlight: ""\n/);
  });

  it("draws the stroke in a checked color, static unless motion is allowed", () => {
    assert.match(css, /--swash:\s*var\(--pill\);/);
    assert.match(rule(css, ".swash__line path"), /stroke:\s*var\(--swash\)/);
    assert.match(rule(css, ".swash__line"), /pointer-events:\s*none/);
    const motion = mediaBlock(css, "@media (prefers-reduced-motion: no-preference) {");
    assert.match(motion, /\.swash__line path \{[^}]*animation:\s*swash-draw[^;]*\bboth;/);
    assert.doesNotMatch(motion, /swash-draw[^;]*infinite/, "draws once, no loop");
    const outside = cssOutsideMotionBlocks(css);
    assert.doesNotMatch(outside, /stroke-dashoffset|swash-draw/, "no hidden stroke when motion is reduced");
  });
});

describe("pick 3: kids program split", () => {
  it("puts the text, the placeholder donate button, and the credited photo in one split card", () => {
    const kids = plain["kids-program/index.html"];
    const split = kids.match(/<div class="split split--photo">([\s\S]*?)<\/section>/);
    assert.ok(split, "split card");
    const [textAt, photoAt] = [split[1].indexOf('class="split__text"'), split[1].indexOf('class="split__photo"')];
    assert.ok(textAt >= 0 && photoAt > textAt, "text then photo");
    assert.match(split[1], /<span class="sample-label">Sample photo<\/span>/);
    assert.match(split[1], /<figcaption class="photo-credit">Photo: [^<]+ \/ Unsplash<\/figcaption>/);
    const buttons = [...kids.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g)].filter((m) => /Donat/i.test(m[2]));
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0][2], "Donations coming soon");
    assert.match(buttons[0][1], /type="button"/);
    assert.match(buttons[0][1], /aria-disabled="true"/);
  });

  it("has no payment or giving controls", () => {
    const main = plain["kids-program/index.html"].match(/<main[\s\S]*<\/main>/)[0];
    assert.doesNotMatch(main, /<form|<input|<select|<progress|role="progressbar"|role="radio/i);
    assert.doesNotMatch(main, /stripe|paypal|venmo|cash\.app|gofundme|donorbox|givebutter/i);
    for (const [, href] of main.matchAll(/href="([^"]*)"/g)) {
      assert.doesNotMatch(href, /donat|pay|checkout|give/i, href);
    }
    assert.doesNotMatch(main, /\$|\bgoal\b|amount/i);
  });

  it("stacks on phones and splits side by side on wider screens", () => {
    assert.match(rule(css, ".split"), /border:\s*var\(--line\)/);
    assert.doesNotMatch(rule(css, ".split"), /grid-template-columns/);
    const wide = mediaBlock(css, "@media (min-width: 48rem) {");
    assert.match(rule(wide, ".split--photo"), /grid-template-columns:/);
  });
});

describe("pick 4: squiggle arrow", () => {
  it("is a decorative, text-free SVG beside the Shop order list", () => {
    const shop = plain["shop/index.html"];
    const order = shop.match(/<section class="wrap band order-band" id="order"[\s\S]*?<\/section>/);
    assert.ok(order, "order section");
    const svgs = order[0].match(/<svg class="squiggle-arrow"[^>]*>[\s\S]*?<\/svg>/g) || [];
    assert.equal(svgs.length, 1);
    const [svg] = svgs;
    assert.match(svg, /aria-hidden="true"/);
    assert.match(svg, /focusable="false"/);
    assert.match(svg, /stroke="currentColor"/);
    assert.doesNotMatch(svg, /<title|<text|<desc|<a\b|<animate/);
    assert.equal(textOf(svg).trim(), "");
    for (const rel of ["index.html", "pickup/index.html", "kids-program/index.html"]) {
      assert.doesNotMatch(plain[rel], /squiggle-arrow/, rel);
    }
  });

  it("is hidden by CSS below the desktop breakpoint and never takes pointer events", () => {
    const outside = css.replace(/@media \(min-width: 64rem\) \{[\s\S]*?\n\}\n/, "");
    assert.match(rule(outside, ".squiggle-arrow"), /display:\s*none/);
    assert.equal((outside.match(/\.squiggle-arrow\s*\{/g) || []).length, 1, "shown only inside the desktop block");
    const desktop = mediaBlock(css, "@media (min-width: 64rem) {");
    const shown = rule(desktop, ".squiggle-arrow");
    assert.match(shown, /display:\s*block/);
    assert.match(shown, /pointer-events:\s*none/);
    assert.match(shown, /color:\s*var\(--color-text\)/);
    assert.match(rule(desktop, ".order-band"), /grid-template-columns:\s*minmax\(0, 48rem\) auto/, "own column, no overlap");
  });
});

describe("pick 5: FAQ chevrons", () => {
  it("renders no FAQ section while there are no FAQs", () => {
    assert.deepEqual(site.faqs, []);
    for (const [rel, page] of Object.entries(plain)) {
      assert.doesNotMatch(page, /class="faqs?|faq-title|<details/, rel);
    }
  });

  it("renders a FAQ as a native details row when one is added", () => {
    const pickup = phoned["pickup/index.html"];
    assert.ok(
      pickup.includes(
        `<details class="faq card"><summary>${TEST_FAQ.question}</summary><p>${TEST_FAQ.answer}</p></details>`
      )
    );
  });

  it("draws a chevron that turns on open, with the turn animated only when motion is allowed", () => {
    assert.match(rule(css, ".faq summary"), /list-style:\s*none/);
    assert.match(rule(css, ".faq summary"), /min-height:\s*56px/);
    assert.match(rule(css, ".faq summary::-webkit-details-marker"), /display:\s*none/);
    const chevron = rule(css, ".faq summary::after");
    assert.match(chevron, /border-right:\s*3px solid currentColor/);
    assert.match(chevron, /border-bottom:\s*3px solid currentColor/);
    assert.match(chevron, /rotate\(45deg\)/);
    assert.match(rule(css, ".faq[open] summary::after"), /rotate\(-135deg\)/);
    const motion = mediaBlock(css, "@media (prefers-reduced-motion: no-preference) {");
    assert.match(motion, /\.faq summary::after \{\s*transition:\s*transform/);
  });
});

describe("motion guards", () => {
  it("keeps every transition and animation inside prefers-reduced-motion: no-preference", () => {
    const outside = cssOutsideMotionBlocks(css);
    assert.doesNotMatch(outside, /(?:^|[\s;{])(?:transition|animation)(?:-[a-z-]+)?\s*:/, "motion outside the guard");
    assert.doesNotMatch(outside, /@keyframes/, "keyframes outside the guard");
  });
});
