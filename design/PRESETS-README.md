# Small-business website style library

Version 1.0 — 25 November 2026 (America/Chicago)

This library is the starting point for Two Forks Studio websites for local businesses in and around Clarksville, TN. Creative researched what is popular on small local-business sites in late 2026, then turned that into ready-to-use presets. Web Dev should treat a preset as the default visual and conversion system for a niche, then customize it with the client's real name, photos, hours, and voice.

Do not publish, purchase, or contact anyone from this folder. It is an internal design system.

## What's in this folder

| File | What it is |
| --- | --- |
| `README.md` | This guide |
| `trends-2026-11.md` | Short late-2026 trend report, with source URLs opened on 25 Nov 2026 |
| `presets.json` | All presets in one file |
| `presets/<niche>.json` | One file per niche, same content as the matching entry in `presets.json` |

There are 19 presets: the original eight niches, every additional category in `/workspace/leads/master_leads_v2.csv`, and `farm` (added 6 December 2026).

## How Web Dev should use a preset

1. Look up the lead's `category` in the mapping below and open that preset.
2. Load only the Google Fonts CSS URL in the preset (listed weights only).
3. Use the palette roles as named: `background` for the page, `text` for body copy, `primary` for headings and chrome, `cta` for the main button, `cta_text` for the label on that button. `secondary` and `accent` are supporting colors, not body text, unless the preset says otherwise.
4. Follow `layout.homepage_sections` for the homepage order. Add or drop a section only when the business does not offer that thing (for example, no catering, no online booking, no after-hours emergency line).
5. Build the hero from `hero`, not from a slider. The first screen should say what the business does, where (Clarksville or their actual towns), why to trust them, and the next step.
6. Start from `sample_copy`, then rewrite in the client's words. Keep the language plain and local. Do not invent licenses, 24/7 hours, prices, or reviews.
7. Shoot or request photos that match `photo_style`. Prefer the client's real crew, shop, truck, food, and finished jobs. Do not fill a site with stock or generic AI people.
8. Implement every item in `mobile_patterns`: a header `tel:` link, a sticky mobile bar with two actions after the hero, 48px-class tap targets, and `env(safe-area-inset-bottom)` so the bar clears the iOS toolbar.
9. Keep the `reference_sites` for inspiration only. Do not copy their layout, copy, or images.

If a client already has strong brand colors or a logo, keep the layout, type pairing, hero rules, and mobile patterns, and swap colors only after re-checking contrast (see below).

## Lead category → preset

From `master_leads_v2.csv` (61 leads, 24 category labels):

| Lead category | Preset file | Notes |
| --- | --- | --- |
| Landscaping / lawn care | `presets/lawn-care.json` | Also use for `Landscaping` |
| Landscaping | `presets/lawn-care.json` | |
| Plumbing | `presets/plumbing.json` | |
| Plumbing / home repair | `presets/plumbing.json` | |
| Restaurant | `presets/restaurant.json` | Also `Restaurant / cafe` and `Restaurant / bakery` |
| Restaurant / cafe | `presets/restaurant.json` | |
| Restaurant / bakery | `presets/restaurant.json` | Lean the gallery and menu toward bakery items if that's the business |
| Food truck | `presets/food-truck.json` | |
| Food truck / catering | `presets/food-truck.json` | Put catering higher on the page |
| Salon / barbershop | `presets/salon.json` | Hair-led mixed shops. If they are clearly a barbershop, use `barbershop` |
| Barbershop | `presets/barbershop.json` | Largest category in the current lead list (10 businesses) |
| Nail salon | `presets/nail-salon.json` | |
| Remodeling / general contractor | `presets/contractor.json` | Use `remodeling` instead when the work is mostly kitchens, baths, or decks |
| Remodeling / decks | `presets/remodeling.json` | |
| Daycare / preschool | `presets/preschool.json` | |
| Church | `presets/church.json` | |
| Auto repair | `presets/auto-repair.json` | |
| Auto repair / tires | `presets/auto-repair.json` | Mention tires in the hero and services |
| Tattoo | `presets/tattoo.json` | |
| Cleaning | `presets/cleaning.json` | |
| Auto detailing | `presets/auto-detailing.json` | |
| Electrician | `presets/electrician.json` | |
| Pressure washing | `presets/pressure-washing.json` | |
| HVAC | `presets/hvac.json` | |
| Farm / farm shop | `presets/farm.json` | Added 6 Dec 2026 for 20 Pastures (Minnesota), from Creative's idea 4a "Bold Pasture" |

If a future lead sits between two presets (for example a salon that is mostly a barbershop), pick the preset that matches the customer's first job-to-be-done, then borrow one accent from the other. Do not blend two full palettes.

## Contrast and accessibility

Every preset was checked on 25 November 2026 against WCAG 2.2 Level AA (normal text, 4.5:1). The computed pairs live in `contrast.pairs`:

- body `text` on `background`
- `cta_text` on `cta`
- `primary` used as a heading on `background`

All shipped pairs pass. If you change a hex, re-compute those three pairs before launch. Do not put small text on `accent` colors unless you check them. Do not put white type on yellow, gold, or pale cream (the tattoo and auto-detailing presets already use dark labels on cream buttons for this reason).

### Builder recheck

The site template recomputed contrast for every preset on 25 November 2026, separate from the stored ratios above:

- body `text` on `background` (4.5:1)
- `cta_text` on `cta` (4.5:1, button labels)
- `primary` on `background` (4.5:1 for links and headings, which also clears the 3:1 large-text bar)
- `cta` against `background` (3:1, the button fill as a UI component)

All 18 presets passed. No hex values were changed. `secondary` and `accent` are still not for small text, links, or button labels. Several of those pairs are under 4.5:1, and a few accent pairs are under 3:1. The templates do not paint text with them. Run `npm test` after any hex edit and record the change here.

### Light and dark modes (2 December 2026)

Each preset now has a `color_modes` entry for the mode its palette is not: `dark` for the 16 light presets, `light` for `tattoo` and `auto-detailing`. No palette hex or `cta_text` was changed. `scripts/derive-modes.js --write` makes the entry from the preset's own colors:

- page: the brand hue at 10% lightness, saturation capped at 30% (dark), or the palette `text` color (light)
- text: the palette `background` color (the page and text swap roles)
- `primary`: the same hue, lighter or darker until it reaches 7:1 on the new page
- `cta`: the same hue, moved the least it can so the fill reaches 3:1 on the page and a label reaches 4.5:1; the original `cta_text` is kept when it passes (it does for all 18)

`npm test` checks the same pairs as the builder recheck, plus the focus outline, in both modes, and fails if `color_modes` no longer matches the palette. If you change a hex, run `node scripts/derive-modes.js --write`, then `npm test`, and note it here.

Also required on every site, independent of the preset: visible focus states, keyboard access, labeled form fields, text (not image-only) for hours, menus, and prices, `prefers-reduced-motion` fallbacks, and no auto-rotating hero sliders.

## What not to copy from 2026 trend culture

Award galleries are full of 3D, kinetic type, and unusual navigation. Those are fine to study; they are usually wrong on a plumber, HVAC, or daycare site. Do not add hidden menus, heavy WebGL, or glass panels that sit behind text. Speed, a readable first screen, and a working phone number come first.

## Questions

If a preset is missing a section the client needs, keep the palette, type, and mobile patterns, and add the section in the same typographic system. If a new lead category appears that is not in the table above, ask Creative for a new preset rather than stretching an unrelated one too far.

### Farm preset (6 December 2026)

`farm` holds the exact hexes from Creative's idea 4a spec (`/workspace/web-business/creative/20-pastures/idea-4a-bold-pasture/spec.md`). Light: page `#F4F7F1`, text `#14231A`, primary (links) `#146240`, CTA `#1B6B47` with `#FFFFFF` labels, secondary `#4A5B50`, accent `#BFE0CB`. Dark: page `#0E1712`, text `#EAF2EA`, primary `#7FD3A3`, CTA `#62C690` with `#06130B` labels.

- The dark mode was taken from the spec, not derived. `"color_modes_locked": true` tells `scripts/derive-modes.js` to keep it and only re-check its contrast. The derivation tests skip locked presets, but every contrast test still covers both modes.
- The other 4a tokens (card surface, muted text, tab bar, mint pill, chips, focus ring) live in `assets/css/site.css`. `test/farm-tokens.test.js` pins them to the spec and checks every pair the stylesheet paints.
- Fonts are self-hosted (`fonts.self_hosted`, SIL OFL 1.1): Alfa Slab One 400 and Work Sans 400–700. The preset has no Google Fonts URL, and the contrast test accepts a preset with real font files instead of `google_fonts_css`.
- Checked ratios, light: text on page 15.11:1, label on CTA 6.48:1, links on page 6.81:1. Dark: 15.99:1, 9.04:1, 10.22:1. Every preset passes `npm test`.
