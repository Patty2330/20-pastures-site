# Client site template

> **This copy is the 20 Pastures preview site** (design 4a, `farm` preset). It is noindex, the forms and payments are off, and it uses facts only: no chicken, no delivery or shipping, and the unconfirmed phone, location, and Facebook page are not shown. See the "20 Pastures" section in [`AGENTS.md`](AGENTS.md). The seven tab pages are Home, Shop (with a browser-only order list at `/shop/#order`), Kids Program, Events, About, Pickup, and Contact; the footer links to draft Privacy and Terms pages and to Credits. Stock photos and their credits are listed in [`IMAGE-CREDITS.md`](IMAGE-CREDITS.md). Everything is under the baseurl `/20-pastures-site`. Locally, run `bundle exec jekyll serve` and open `http://localhost:4000/20-pastures-site/`. Small UI pieces, all plain HTML and CSS with no new script or library: a "How ordering works" step list on Pickup and Shop (`_includes/order-steps.html`; the whole list shows only once a confirmed phone is set, like the order card), a hand-drawn underline under one hero phrase (optional `hero.highlight` in `site.yml`, copied exactly from the headline), the Kids Program photo-plus-text card, a decorative arrow beside the Shop order list on wide screens, and FAQ rows with a turning chevron (shown only when `faqs` has entries). Motion runs only with `prefers-reduced-motion: no-preference`. Tests: `test/ui-picks.test.js` and, with Playwright, `test/ui-picks-browser.test.js` (set `PLAYWRIGHT_MODULE`, plus `PLAYWRIGHT_CHROMIUM_PATH` if that package has no browser of its own). The template notes below about the sticky Call / quote bar, the footer credit, stock photos, and the second-niche check do not apply to this site.

A mobile-first [Jekyll](https://jekyllrb.com/) site for one local business. Pick a niche preset and you get colors, fonts, a homepage order, and a hero style. Edit the words, hours, and photos in [`_data/site.yml`](_data/site.yml) or in [Pages CMS](https://pagescms.org/).

The design library lives in [`design/`](design/PRESETS-README.md). The site does not ship with a studio name in the footer. `footer_credit` is empty until you set one.

## New client

1. Creative researches and compares the top sites in that industry, then makes or updates a matching preset under `design/presets/`. Do not start or continue the build until that comparison and the preset exist.
2. Scaffold the site (Ruby 3.2 and Node 22):

```bash
bundle install
node scripts/new-site.js --niche plumbing --name "Ace Plumbing" --phone "(931) 555-0142"
npm test
bundle exec jekyll serve --host 0.0.0.0 --port 4000
```

## Quick start

When the preset already exists, use the commands in New client step 2. Open `http://localhost:4000`. `npm test` runs the contrast, niche, phone, and scaffold tests. `npm run lint` syntax-checks the JavaScript with `node --check` (no packages). `npm run check` runs the lint and tests, then builds the site and checks the HTML.

Optional flags on `scripts/new-site.js`: `--email`, `--city`, `--service-area "Town A, Town B"`, `--out path.yml`. The default output is `_data/site.yml`. A niche can be a preset slug (`plumbing`) or a lead category from the design notes (`Plumbing / home repair`). An unknown niche is rejected. A blank or unknown niche in `site.yml` itself falls back to the **contractor** preset so the site still builds.

## Choosing a preset

Set `niche` in `_data/site.yml` to one of:

`auto-detailing`, `auto-repair`, `barbershop`, `church`, `cleaning`, `contractor`, `electrician`, `food-truck`, `hvac`, `lawn-care`, `nail-salon`, `plumbing`, `preschool`, `pressure-washing`, `remodeling`, `restaurant`, `salon`, `tattoo`.

Lead categories such as `Food truck / catering` or `Daycare / preschool` map to those slugs. The table is in [`design/PRESETS-README.md`](design/PRESETS-README.md) and in [`_data/niche_map.json`](_data/niche_map.json). `Remodeling / general contractor` uses **contractor**. Use the `remodeling` slug when the work is mostly kitchens, baths, or decks.

Each preset sets:

- palette, as CSS custom properties (`--color-bg`, `--color-text`, `--color-primary`, `--color-cta`, `--color-cta-text`, `--color-link`)
- Google Fonts, using the preset URL, which includes `display=swap`
- a layout variant: `service`, `studio`, `hospitality`, or `community` (homepage section order)
- a hero style: `panel`, `split`, `poster`, `editorial`, or `showroom`

`secondary` and `accent` are loaded as variables and are not used for text. Some of them fail WCAG AA. See the contrast note in the design readme.

## Light and dark mode

Every page has a light/dark button in the header. Visitors who have not chosen get their device setting (`prefers-color-scheme`). A choice is saved in the browser under the `theme` key. A small script in `<head>` sets the mode before the page paints, so there is no flash; `assets/js/theme.js` runs the button. Without JavaScript the page still follows the device setting and the button is hidden.

The preset palette is one mode (light for most presets, dark for `tattoo` and `auto-detailing`). The other mode is stored in the preset as `color_modes`, made from the same brand colors: a page tinted with the brand hue, and the primary and button colors moved lighter or darker until they pass WCAG AA. After you change any palette hex or `cta_text`, run:

```bash
node scripts/derive-modes.js --write
npm test
```

`npm test` checks both modes for every preset and fails if `color_modes` is out of date.

## Editing with Pages CMS

[`.pages.yml`](.pages.yml) points Pages CMS at `_data/site.yml` and at `images/` for uploads.

1. Push this repo to GitHub.
2. In the repo, go to **Settings → Pages → Build and deployment**, and choose **GitHub Actions**.
3. In [Pages CMS](https://pagescms.org/), connect the repo and the branch you edit.
4. Open **Business** and edit the business name, phone, hours, address, services, photos, and hero text.
5. Leave **Web3Forms access key** empty until you have a key. The page then shows the phone and email instead of a form. Leave **Footer credit** empty for no credit line.

Photos need a description. The hero can omit its photo; the page is typographic until you add a real one. Do not fill the site with stock photos.

The quote form posts to Web3Forms and includes their `botcheck` honeypot. It renders only when `quote_form.access_key` is set. The key is stored in git because Pages CMS commits `site.yml`. Add one only when you mean to publish it. There is no CLI flag for the key.

Set `url` in `_config.yml` (for example `https://example.com`) if you want the form to return to the on-site thank-you page. For a project site, also set `baseurl` to the repo path, such as `/client-site-template`.

## Optional editing page

A client can edit words, hours, prices, and photos at `/admin/` on their own site. It is off by default, and the template ships without `admin/`.

```bash
node scripts/self-edit.js on --repo owner/name --branch main --site-url https://example.com --auth-url https://auth.example.com
node scripts/self-edit.js off
```

Signing in needs a GitHub OAuth App and a small login worker. Setup, hosting, and the plain-words guide for the owner are in [`docs/SELF-EDIT-HANDOFF.md`](docs/SELF-EDIT-HANDOFF.md).

## Launch

1. Replace the placeholder name, phone, email, address, hours, service area, services, about text, and hero. Delete any service the business does not offer.
2. Add real photos of the crew, the shop, the truck, or the work.
3. Put a license line, prices, or reviews in only if they are real. The starter copy does not invent them.
4. Add a Web3Forms key, or leave it blank and keep the phone and email.
5. Read the sticky bar on a phone: **Call** and **Get a quote**, 48px targets, and the page still scrolls clear of the bar.
6. Tap the light/dark button in the header and read a page in both modes.
7. Run `npm run check`.
8. Turn on GitHub Pages with the Actions workflow. Deploys run by manual dispatch only (a merge or a push to `main` does not publish). Pull requests run tests and `bundle exec jekyll build`.

The call link is `tel:` plus the digits in the phone field. `(931) 555-0142` becomes `tel:9315550142`.

## Tests

```bash
npm test
bundle exec jekyll build
node scripts/check-build.js
```

Contrast tests require 4.5:1 for body text, button labels, and links, and 3:1 for large headings, the button against the page, and the focus outline, in both light and dark mode. `scripts/check-build.js` checks the header toggle and the head script on the home, contact, thanks, and 404 pages. It also rebuilds an auto-detailing sample and a form with a fake key, then restores `_data/site.yml` and rebuilds.
