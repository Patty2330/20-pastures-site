# AGENTS.md

Guidance for anyone changing this client-site template.

## Rules

- Read this file and `design/PRESETS-README.md` before changing the builder or a preset.
- Business content lives in `_data/site.yml`. Do not hardcode a business, agency, studio, or product name in templates, styles, scripts, tests, or starter copy.
- `footer_credit` stays empty unless the owner sets it. Do not add a default credit line.
- Do not invent licenses, insurance, years in business, 24/7 hours, prices, or reviews in seeded copy or fixtures.
- Preset choice goes through `_data/niche_map.json`. Lead categories follow `design/PRESETS-README.md`. `Remodeling / general contractor` maps to `contractor`. Unknown niches in a built site use the default preset (`contractor`). `scripts/new-site.js` rejects an unknown niche instead of writing the default.
- Text, links, and buttons must pass WCAG AA: 4.5:1 for normal text, 3:1 for large text and UI. The pairs that count are body text on the page, button text on the button, primary (links and headings) on the page, and the button fill against the page. Re-run `npm test` after any hex change and record the change in `design/PRESETS-README.md`.
- Do not use `secondary` or `accent` for text, links, or button labels unless a contrast test covers that pair. Several presets fail AA on those roles.
- Never commit live Web3Forms keys, API tokens, or customer secrets. The access key field ships empty. Do not add a CLI flag that takes the key.
- The sticky mobile bar is small screens only: Call and the quote label, at least 44px targets (the CSS uses 48px), visible focus, `env(safe-area-inset-bottom)`, and page padding so the bar does not cover content.
- Keep the site static and mobile-first. No JS framework. Google Fonts URLs must include `display=swap`.
- Do not render `meta.library`, `reference_sites`, or other design-library notes on the public site.
- Phone links are `tel:` plus digits only. Keep `scripts/lib/phone.js` and `_plugins/phone_filter.rb` in sync.
- Custom Liquid in `_plugins` means deploys use the GitHub Actions Pages workflow, not the legacy Jekyll builder.
- The self-edit page is off by default. The template never commits `admin/`. Only `scripts/self-edit.js` writes or removes it; change the sources in `self-edit/admin/`.
- Never put an OAuth client id, client secret, or sign-in token in the repo, the editor config, or a CLI flag. They belong in the login worker's secrets.
- `self-edit/decap.json` is the only Decap pin: one exact version, its jsDelivr URL, and the sha384 of that file. Never use a version range. Recompute the hash from the downloaded file when bumping.
- Keep the fields in `_data/site.yml`, `scripts/lib/site.js`, `.pages.yml`, and `self-edit/admin/config.yml` in step. Photo descriptions stay required.
- Public pages load no editor script. Decap loads only on `/admin/` when self-edit is on. Do not add a push trigger to this template's deploy workflow; a client repo that needs one adds its own.
- Every public page has the header light/dark toggle and the inline theme script in `<head>`. The saved choice uses the generic `theme` localStorage key. The opposite mode's colors live in each preset's `color_modes`; after any palette or `cta_text` change run `node scripts/derive-modes.js --write`, then `npm test`. Keep the theme script and toggle off `/admin/`.
- Keep these Rules and Lessons / corrections sections when you update this file.

## 20 Pastures (this repo)

This repo is the 20 Pastures farm site, built on design 4a (Bold Pasture) and the `farm` preset. These points add to the template rules above. Where they differ, they win for this repo only.

- Facts only. Use only what the owner has confirmed: the name, "Meat & eggs", "Know Thy Farmer", pork, beef, and eggs, "The 20 Pastures Breakfast Experience" egg cartons and bag, a kids program (no details yet), and "Pickups are as scheduled." No chicken anywhere (data, copy, meta, tests, CMS hints). Hours, pickup days and times, events, email, products, prices, people's names, kids program details, and how the animals are raised are unknown; show them as clearly labeled "coming soon" placeholders. Do not claim organic, grass-fed, pasture-raised, certified, years in business, awards, reviews, or follower counts. No `mailto:`.
- Pending owner confirmation, so nothing renders: the phone (and texting), the Minnesota location, and the Facebook page came from public listings. `phone`, `address.region`, and `facebook_url` stay empty (the found values are kept as comments in `_data/site.yml` and `_data/farm.yml`). No `tel:`, `sms:`, phone number, state, city, or Facebook link on any page; Contact says "Phone, email and hours coming soon." Fill them back in only after the owner confirms them in writing.
- Pickup only. The tab and page are "Pickup" at `/pickup/`, with "Pickups are as scheduled." and "Pickup days and times: coming soon". No delivery or shipping anywhere on the public site, and no map or address. `/pickup-delivery/` is only a forwarding stub to `/pickup/`.
- This is a noindex preview. While `preview.enabled` in `_data/farm.yml` is true, every page has `<meta name="robots" content="noindex, nofollow">` and a preview note in the footer. Every page's footer has "Built by Two Forks Studio" linking to https://twoforksstudio.com (`farm.credit`), plus links to Privacy, Terms, and Credits. No Two Forks pricing, care plan, or sales copy. No analytics, sitemap, or refund page until launch. `/privacy/` and `/terms/` are drafts marked "Draft — to be reviewed before launch" for Legal Review.
- Forms and payments stay off. The contact form is disabled with a preview note, and `quote_form.access_key` stays empty until the studio owner OKs a Web3Forms key. The Shop order list is browser-only (localStorage `order-list`): it sends nothing, and its send step is a disabled "Online ordering coming soon" button. The Kids Program donate button is a placeholder only (`aria-disabled`, "Donations coming soon"): no payment links, Stripe, donation platform, or money form.
- Photos. The farm's own photos in `images/` (cattle, eggs, logo, piglets, rooster) are from its Facebook page and are pending the owner's written OK. Keep them byte-for-byte unchanged (sha256 pinned in `test/site-output.test.js`) and off the product cards. The farm has no product photos, so product cards and the Kids Program page use free stock photos in `images/stock/`, only from Unsplash or Pexels, each listed in `IMAGE-CREDITS.md` and `_data/photo_credits.yml` (shown on `/credits/`), with a visible "Sample photo" label and a "Photo: name / Unsplash" line. No AI photos. Every photo needs a real description.
- The floating pill tab bar has seven tabs in this order (`_data/tabs.yml`): Home, Shop, Kids Program ("Kids" on phones), Events, About, Pickup, Contact. It replaces the template's sticky Call / quote bar. The seven tabs must fit at 360px with no horizontal overflow and at least 44px targets. The order strip and order cards show only once a confirmed phone is set.
- Content lives in `_data/site.yml`, `farm.yml` (including the Kids Program and Pickup words), `products.yml`, `events.yml`, and `photo_credits.yml`, all editable in Pages CMS (`.pages.yml`). An empty `events` list shows "Events coming soon". Decap stays off.
- `baseurl` is `/20-pastures-site` (the GitHub Pages project path). Every internal link uses `relative_url`; `test/site-output.test.js` checks that each one resolves.

## Client build order

Short order for a Two Forks Studio client site, built from this static Jekyll template and hosted on GitHub Pages. The full write-up lives on the shared box at `/workspace/web-business/clients/build-flow.md`. Site plans are saved at `/workspace/web-business/clients/<client-slug>/site-plan.md`.

1. Intake answers come in (Client Success).
2. Research on real sites in that industry (and make or update a matching preset if needed).
3. In parallel: Creative makes 2–3 design ideas, and Web Planner writes a site plan covering pages, features, integrations, how each piece plugs into this static Jekyll stack on GitHub Pages (Web3Forms; GoatCounter, added at launch and not in the template; Pages CMS as the usual editor; Decap CMS optional and off by default, sources under `self-edit/`, served at `/admin/` only when turned on, pick one editor per client), monthly costs, and what the client must provide. Web Planner plans only and does not build. Next.js, Render, Neon, and Resend are only for the Two Forks marketing site; a custom Next.js client build needs the studio owner's approval.
4. The studio owner picks a design and approves the plan at the same time.
5. Two Forks Dev builds from the chosen design plus the approved plan. No building before that.
6. Web Tester testing, Code Reviewer, then a preview for the studio owner.

The industry comparison must exist before any build. The site plan stays a draft until the studio owner approves it. Every site needs a light/dark toggle; the plan should note it. If code is needed, it goes through Claude Code on a branch with a pull request.

## Lessons / corrections

- (Nov 25, 2026, from the studio owner) No agent may call work done. Every branch or PR goes to Code Reviewer, which builds and tests it, checks it in a real browser, and gives a PASS with proof (commands, output, screenshots). Web Chief merges or shows the studio owner only after that PASS.
- 2026-11-25 (studio owner, via Web Chief): For every client site, Creative must first research and compare top sites in that industry and make or update a matching preset before any build work starts. Don't start or continue building until that comparison and preset exist.
- The input commit message named this file, but it was not in the tree. This copy was added with the site builder.
- A full contrast recheck on 25 November 2026 passed for all 18 presets on the pairs in the Rules. No preset hex values were changed. `secondary` and `accent` were left alone because the templates do not paint text with them; a few of those pairs fail 3:1 or 4.5:1 on the page background.
- The remodeling preset also lists "Remodeling / general contractor" in `lead_categories`. The README wins: that phrase maps to `contractor`.
- Jekyll reads presets through `_plugins/preset_data.rb` from `design/presets/`. Do not copy the JSON into `_data` or the two copies will drift.
- `scripts/check-build.js` rewrites `_data/site.yml` while it tests other niches and a fake form key, then restores the original bytes and rebuilds. If it is killed mid-run, restore `site.yml` from git before committing.
- Sample copy in the design files mentions a specific town and, in some niches, a license. The generator does not copy those lines. Owners type a license or a review only when it is true.
- `scripts/check-build.js` also switches self-edit on and off again in a repo where it is off. If it is killed mid-run, run `node scripts/self-edit.js off`. In a repo where the editor is already on, it leaves `admin/` alone.
- 2 December 2026: added light/dark mode. `color_modes` was generated for all 18 presets; no palette hex changed. Without JavaScript the page follows `prefers-color-scheme` and the toggle is hidden. `tattoo` and `auto-detailing` are dark presets, so visitors whose device prefers light see their derived light mode by default.
- Dec 6, 2026 (studio owner, via Web Chief / Grok Bot): "at some point around the time creative is developing project sketches I want @Web Planner to work everything that the website will need and how to incorporate it via software used." [@Web Planner is Web Planner, 1f2622a6-0040-4a72-81d8-d2dae01e78cc.] After intake and industry research, Creative's 2–3 design ideas and Web Planner's site plan run in parallel. The studio owner picks a design and approves the plan together. Two Forks Dev then builds; no building before that. Web Planner plans only and does not build; any code goes through Claude Code on a branch with a pull request. The full order is in the Client build order section above.
- Dec 6, 2026 (Web Planner correction, via Web Chief): Client sites use the static Jekyll template (`Patty2330/client-site-template`), not the marketing site's Next.js / Render / Neon / Resend stack. A custom Next.js client build needs the studio owner's approval.
- 6 December 2026: added the `farm` preset from Creative's idea 4a spec. Its dark mode is hand-set from the spec (`color_modes_locked`), so `scripts/derive-modes.js` keeps it and only re-checks contrast. The extra 4a tokens are pinned and contrast-checked in `test/farm-tokens.test.js`.
- Dec 7, 2026 (studio owner, via Web Chief): New-client order is intake, then industry research, then Creative's design ideas plus Web Planner's site plan, then the studio owner picks and approves, then Two Forks Dev builds, then Web Tester, then Code Reviewer, then a preview.
- Dec 7, 2026 (studio owner, via Web Chief): Stock images must be free-licensed (Unsplash or Pexels) with credits listed in IMAGE-CREDITS.md; never use client photos without the client's permission.
- Dec 7, 2026 (Code Reviewer, PR #2): View-transition opt-outs must cover both sides of a navigation (source and destination), or the transition aborts with a page error; number inputs must be tested with decimals (type=number silently drops '.'), which must fall back to the last valid value.
