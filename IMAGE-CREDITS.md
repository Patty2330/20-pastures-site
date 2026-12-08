# Image credits

This file is for the repo only (it is excluded from the built site). The
public site shows the same stock-photo credits at `/credits/`, linked from the
footer of every page, and a "Photo: <name> / Unsplash" line under each stock
photo.

## Stock photos

The farm has no product photos yet, so these free stock photos stand in. Each
one shows a visible "Sample photo" label on the site. Stock photos must be
free-licensed (Unsplash or Pexels) and listed here. Resized to 1200px wide and
re-saved as JPEG for the site.

| Repo path | What it shows | Where it is used | Photographer | Source | License |
|---|---|---|---|---|---|
| `images/stock/stock-pork.jpg` | Sliced raw pork on a pale green tray | Shop and Home: Pork placeholder card | KWON JUNHO (@juno1412) | https://unsplash.com/photos/raw-meat-on-white-plastic-container-RAoX-N4ZcK4 | Unsplash License, https://unsplash.com/license |
| `images/stock/stock-beef.jpg` | Two raw steaks on a dark board with garlic, rosemary, and a knife | Shop and Home: Beef placeholder card | Sergey Kotenev (@sergeykotenev) | https://unsplash.com/photos/two-steaks-on-a-cutting-board-next-to-garlic-garlic-and-a-knife-sV8Cl0_3UcY | Unsplash License, https://unsplash.com/license |
| `images/stock/stock-eggs.jpg` | Rows of brown eggs in a cardboard egg tray | Shop and Home: Eggs placeholder card | Erol Ahmed | https://unsplash.com/photos/brown-chicken-eggs-in-carton-leOh1CzRZVQ | Unsplash License, https://unsplash.com/license |
| `images/stock/stock-kids-goat.jpg` | A hand offering food to a small white and brown goat with a red collar at a wooden fence | Kids Program page | @thorai9akira | https://unsplash.com/photos/goat-being-fed-by-person-4pxSWyBQKmg | Unsplash License, https://unsplash.com/license |

The public `/credits/` page links to the same Unsplash photo pages using the
short form of each URL (`https://unsplash.com/photos/<id>`), which Unsplash
redirects to the full page. The list for that page lives in
`_data/photo_credits.yml`; keep it in step with this table.

## Farm photos

`images/cattle.jpg`, `images/eggs.jpg`, `images/logo.jpg`, `images/piglets.jpg`,
and `images/rooster.jpg` are the farm's own photos and logo, taken from its
Facebook page. They are **pending the owner's written OK** to use them on the
site. They are kept byte-for-byte unchanged (sha256 pinned in
`test/site-output.test.js`). They are not used on the product cards. If the
owner does not give permission, remove them.

## Fonts

Alfa Slab One and Work Sans, SIL Open Font License 1.1, self-hosted in
`assets/fonts/`.
