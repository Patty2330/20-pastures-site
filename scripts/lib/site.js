"use strict";

const { matchNiche, loadPreset } = require("./niche");
const { HOURS, aboutText, seedFor } = require("./seeds");

function quote(value) {
  return `"${String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, "\\n")}"`;
}

function createSite(options) {
  const slug = matchNiche(options.niche);
  if (!slug) {
    const error = new Error(
      `Unknown niche "${options.niche}". Use a preset slug or a lead category from design/PRESETS-README.md.`
    );
    error.code = "UNKNOWN_NICHE";
    throw error;
  }

  loadPreset(slug);
  const seed = seedFor(slug);
  const city = String(options.city ?? "").trim();
  const serviceArea = options.serviceArea
    ? String(options.serviceArea)
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean)
    : city
      ? [city]
      : ["Your city"];

  return {
    name: String(options.name ?? "").trim(),
    niche: slug,
    phone: String(options.phone ?? "").trim(),
    email: String(options.email ?? "").trim(),
    address: {
      street: "",
      city,
      region: "",
      postal_code: "",
    },
    service_area: serviceArea,
    hours: HOURS,
    hero: {
      headline: seed.headline,
      highlight: "",
      subhead: seed.subhead,
      note: "",
      cta: seed.cta,
      image: "",
      image_alt: "",
    },
    services: seed.services.map(([name, summary]) => ({
      name,
      summary,
      image: "",
      price: "",
    })),
    photos: [],
    about: aboutText(String(options.name ?? "").trim()),
    faqs: [],
    announcement: "",
    quote_form: {
      access_key: "",
      subject: "New message from the website",
      button_label: "Get a quote",
      intro: "Tell us what you need and the best number to reach you.",
    },
    footer_credit: "",
    lang: "en",
  };
}

function toYaml(site) {
  const lines = [
    "# Site content. Edit this file or use Pages CMS.",
    "# quote_form.access_key stays empty until a Web3Forms key is added.",
    "# footer_credit stays empty unless you want a line under the copyright.",
    `name: ${quote(site.name)}`,
    `niche: ${quote(site.niche)}`,
    `phone: ${quote(site.phone)}`,
    `email: ${quote(site.email)}`,
    "address:",
    `  street: ${quote(site.address.street)}`,
    `  city: ${quote(site.address.city)}`,
    `  region: ${quote(site.address.region)}`,
    `  postal_code: ${quote(site.address.postal_code)}`,
  ];

  pushList(lines, "service_area", site.service_area);
  lines.push("hours:");
  for (const row of site.hours) {
    lines.push(`  - days: ${quote(row.days)}`);
    lines.push(`    time: ${quote(row.time)}`);
  }

  lines.push("hero:");
  lines.push(`  headline: ${quote(site.hero.headline)}`);
  lines.push(`  highlight: ${quote(site.hero.highlight)}`);
  lines.push(`  subhead: ${quote(site.hero.subhead)}`);
  lines.push(`  note: ${quote(site.hero.note)}`);
  lines.push(`  cta: ${quote(site.hero.cta)}`);
  lines.push(`  image: ${quote(site.hero.image)}`);
  lines.push(`  image_alt: ${quote(site.hero.image_alt)}`);

  lines.push("services:");
  for (const service of site.services) {
    lines.push(`  - name: ${quote(service.name)}`);
    lines.push(`    summary: ${quote(service.summary)}`);
    lines.push(`    image: ${quote(service.image)}`);
    lines.push(`    price: ${quote(service.price)}`);
  }

  pushList(lines, "photos", site.photos);
  lines.push(`about: ${quote(site.about)}`);
  pushList(lines, "faqs", site.faqs);
  lines.push(`announcement: ${quote(site.announcement)}`);
  lines.push("quote_form:");
  lines.push(`  access_key: ${quote(site.quote_form.access_key)}`);
  lines.push(`  subject: ${quote(site.quote_form.subject)}`);
  lines.push(`  button_label: ${quote(site.quote_form.button_label)}`);
  lines.push(`  intro: ${quote(site.quote_form.intro)}`);
  lines.push(`footer_credit: ${quote(site.footer_credit)}`);
  lines.push(`lang: ${quote(site.lang)}`);
  return `${lines.join("\n")}\n`;
}

function pushList(lines, key, values) {
  if (!values || values.length === 0) {
    lines.push(`${key}: []`);
    return;
  }
  lines.push(`${key}:`);
  for (const value of values) {
    lines.push(`  - ${quote(value)}`);
  }
}

module.exports = { createSite, toYaml, quote };
