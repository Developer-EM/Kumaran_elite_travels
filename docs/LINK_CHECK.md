# Internal link check

Checker: `tests/links/link-check.ts` (`BASE_URL=<site> npm run test:links -- <label>`). It starts at
the 8 public pages and `/booking`, follows every internal link (so every `/packages/<slug>` page is
found too), opens each page in Chromium at **1440 px and 375 px**, and collects every `<a href>` in
the rendered page: header, mobile menu, footer, cards, and links added by scripts. Each internal
URL is requested (redirects followed), and every `#anchor` is looked up in the target page (an
element with that `id`). `/admin` and `/api` are skipped; `tel:`, `mailto:` and external links are
not checked. Raw results: `tests/links/out/<label>.json` (git-ignored).

## Before: live site, 2026-12-12

Base URL: `https://kumaranelitetravels.vercel.app` (the Next.js site; the `kumaranelitetravels.in`
domain still serves the old static site). 36 pages crawled (including the 404 pages linked to),
1,056 internal link instances, 47 distinct targets.

**19 broken targets (158 link instances), all HTTP 404. No missing anchors.**

| Broken target | Linked from (link text) | Instances |
|---|---|---|
| `/booking?service=airport` | footer "Airport Transfers" on every page; Services card "Book Airport Taxi" | 36 |
| `/booking?service=oneway` | footer "One Way Taxi" on every page; Services "Book One Way"; Destinations "Book One Way", "Book Cab" | 40 |
| `/booking?service=outstation` | footer "Outstation Trips" on every page; Services "Outstation"; Destinations "Book Outstation" | 38 |
| `/booking` | Services "Book Taxi Online"; Contact "Go to Taxi Booking" | 4 |
| `/services/airport-transfers`, `/services/one-way-outstation-taxi`, `/services/tour-packages-customized-trips`, `/services/hotel-accommodation-assistance`, `/services/group-family-temple-tours`, `/services/corporate-travel-vehicle-rentals` | the title of each service card on `/services` | 2 each |
| `/destinations/ooty`, `/destinations/kodaikanal`, `/destinations/munnar`, `/destinations/rameswaram`, `/destinations/madurai` | Home "Top Destinations" cards; the title of each destination card on `/destinations` | 4 each |
| `/destinations/kanyakumari`, `/destinations/nilgiris`, `/destinations/chennai`, `/destinations/coimbatore` | the title of each destination card on `/destinations` | 2 each |

Also checked: every anchor link already worked: `/services#svc-airport-transfers`,
`#svc-one-way-outstation-taxi`, `#svc-corporate-travel-vehicle-rentals`,
`#svc-tour-packages-customized-trips` (Services hero tiles, Home service cards), `/destinations`
hero cards `#dest-ooty`, `#dest-kodaikanal`, `#dest-munnar`, `#dest-rameswaram`, `/#home`,
`/vehicles#fleet-listing`. They were left unchanged.

Not broken, left as they are: the footer's Instagram, TripO and Facebook icons use `href="#"`
because no social links are set in **Contact settings** yet. They work as soon as the links are
entered there.

## Fixes

| Broken target | Fix |
|---|---|
| `/booking…` (4 URLs) | The Booking page now exists at `/booking` (it never existed in the Next.js site; see the summary). Each `?service=` key pre-selects its service. |
| `/services/<slug>` (6) | No service detail pages exist. Each card title now links to its own card, `#svc-<slug>` (the same jump the Services hero tiles use). Text and look unchanged. |
| `/destinations/<slug>` on `/destinations` (9) | No destination detail pages exist. Each card title now links to its own card, `#dest-<slug>` (as the Destinations hero cards already did). Text and look unchanged. |
| `/destinations/<slug>` on Home (5) | Each Home "Top Destinations" card now opens that destination's card on the Destinations page, `/destinations#dest-<slug>`. Text and look unchanged. |

## After: this branch, local production build, 2026-12-12

Base URL: `http://localhost:3100` (`next build && next start`, the real database). 21 pages crawled,
1,216 internal link instances, 39 distinct targets.

**0 broken links, 0 missing anchors.**

- `/booking`, `/booking?service=airport`, `/booking?service=oneway` and `/booking?service=outstation`
  return 200.
- All 17 anchor targets exist, including the 6 new `#svc-…` and 9 `#dest-…` title links.
- `/book.html` still redirects (308) to `/booking`, which now answers 200.

To repeat on the live site after deploying:

```sh
BASE_URL=https://kumaranelitetravels.vercel.app npx tsx tests/links/link-check.ts after-live
```
