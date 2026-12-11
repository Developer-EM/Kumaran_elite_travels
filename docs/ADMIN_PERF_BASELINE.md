# Admin performance: baseline

Measured 2026-12-11 on http://localhost:3200 (a local production build: `next build` + `next start`, signed in, warm), by `tests/perf/admin-perf.ts`. Each page: median of 3 loads in a fresh browser context (empty cache). "Usable" = from the navigation start until the page heading is on screen; "First rows" = until the first list row (or image tile) is on screen. Supabase calls are the server's requests to Supabase (database, auth, storage) for that page, logged by `tests/perf/fetch-log.cjs`; "wait" counts overlapping calls once.

The middleware runs in Next.js' edge sandbox, whose requests the log cannot see: its Supabase calls are listed per page in the text, from the code. Access tokens are signed with ES256 (asymmetric: a signature can be checked without asking Supabase Auth).

Fast 4G = Chrome's preset (165 ms latency, about 8.1 Mbps down, 1.35 Mbps up).

## Page loads, no throttling

| Page | TTFB (ms) | Usable (ms) | Load (ms) | First rows (ms) | Requests | Transfer | JS | Images | Supabase calls | Supabase wait (ms) | Slowest call (ms) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Dashboard | 865 | 1865 | 1743 | – | 24 | 1603 KB | 110 KB | 1474 KB | 14 | 962 | 450 |
| Home hero | 854 | 2295 | 3720 | – | 30 | 1763 KB | 119 KB | 1537 KB | 7 | 2501 | 1492 |
| Vehicles | 855 | 1831 | 1671 | 1842 | 36 | 2785 KB | 121 KB | 2640 KB | 3 | 675 | 275 |
| Packages | 746 | 1703 | 1847 | 1718 | 44 | 6021 KB | 121 KB | 5870 KB | 3 | 590 | 203 |
| Services | 774 | 1757 | 1677 | 1790 | 40 | 4394 KB | 121 KB | 4245 KB | 3 | 690 | 249 |
| Gallery | 746 | 1672 | 5484 | 1693 | 48 | 1633 KB | 121 KB | 1474 KB | 4 | 820 | 247 |
| Destinations | 1577 | 2513 | 2775 | 2526 | 44 | 2452 KB | 121 KB | 2301 KB | 3 | 1428 | 633 |
| About | 918 | 1954 | 2098 | – | 29 | 4518 KB | 121 KB | 4371 KB | 3 | 836 | 301 |
| Images | 973 | 1919 | 1957 | – | 67 | 1628 KB | 112 KB | 1474 KB | 3 | 875 | 407 |
| Enquiries | 950 | 1882 | 1915 | 1895 | 25 | 1604 KB | 110 KB | 1474 KB | 3 | 1197 | 511 |
| Contact | 858 | 1766 | 1679 | – | 25 | 1619 KB | 119 KB | 1474 KB | 5 | 801 | 313 |

## Page loads, Fast 4G

| Page | TTFB (ms) | Usable (ms) | Load (ms) | First rows (ms) | Requests | Transfer | JS | Images | Supabase calls | Supabase wait (ms) | Slowest call (ms) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Dashboard | 844 | 1747 | 2849 | – | 24 | 1603 KB | 110 KB | 1474 KB | 14 | 1096 | 595 |
| Home hero | 1257 | 2774 | 7151 | – | 30 | 1763 KB | 119 KB | 1537 KB | 7 | 2472 | 784 |
| Vehicles | 948 | 1938 | 4132 | 1949 | 36 | 2785 KB | 121 KB | 2640 KB | 3 | 884 | 303 |
| Packages | 887 | 2872 | 7918 | 2884 | 44 | 6021 KB | 121 KB | 5870 KB | 3 | 872 | 302 |
| Services | 874 | 1988 | 5779 | 2019 | 40 | 4394 KB | 121 KB | 4245 KB | 3 | 789 | 312 |
| Gallery | 2000 | 3962 | 15901 | 3980 | 38 | 1633 KB | 121 KB | 1474 KB | 4 | 1970 | 925 |
| Destinations | 1224 | 2142 | 6316 | 2155 | 44 | 2452 KB | 121 KB | 2301 KB | 3 | 1040 | 430 |
| About | 1070 | 2410 | 6020 | – | 29 | 4518 KB | 121 KB | 4371 KB | 3 | 1203 | 510 |
| Images | 1527 | 2432 | 21916 | – | 59 | 1628 KB | 112 KB | 1474 KB | 3 | 1183 | 504 |
| Enquiries | 1288 | 2267 | 3281 | 2280 | 25 | 1604 KB | 110 KB | 1474 KB | 3 | 1187 | 603 |
| Contact | 894 | 1978 | 2923 | – | 25 | 1619 KB | 119 KB | 1474 KB | 5 | 870 | 307 |

## Moving between modules (sidebar)

| From → to | Normal (ms) | Fast 4G (ms) |
|---|---|---|
| Dashboard → Home hero | 1469 | 2469 |
| Home hero → Vehicles | 1422 | 2458 |
| Vehicles → Packages | 1425 | 1440 |
| Packages → Services | 1420 | 2008 |
| Services → Gallery | 1925 | 2476 |
| Gallery → Destinations | 1451 | 7112 |
| Destinations → About | 1402 | 3432 |
| About → Images | 1436 | 2431 |
| Images → Enquiries | 1415 | 1911 |
| Enquiries → Contact | 1408 | 1897 |

## Saves

| Save | Normal (ms) | Fast 4G (ms) |
|---|---|---|
| Home hero (PUT /api/admin/hero) | 882 | 1443 |
| Contact settings (server action) | 1972 | 4568 |

## Supabase calls per page (no throttling)

**Dashboard** (14 calls):

- `GET /auth/v1/user 288ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.334e4bb4-f40b-466e-b863-7d514cefd8f 213ms`
- `HEAD /rest/v1/packages?select=id 191ms`
- `HEAD /rest/v1/packages?select=id&is_published=eq.true 193ms`
- `HEAD /rest/v1/vehicles?select=id&is_published=eq.true 197ms`
- `HEAD /rest/v1/vehicles?select=id 288ms`
- `HEAD /rest/v1/services?select=id 401ms`
- `HEAD /rest/v1/testimonials?select=id 402ms`
- `HEAD /rest/v1/gallery_items?select=id 411ms`
- `HEAD /rest/v1/testimonials?select=id&is_published=eq.true 408ms`
- `HEAD /rest/v1/gallery_items?select=id&is_published=eq.true 417ms`
- `HEAD /rest/v1/places?select=id 415ms`
- `HEAD /rest/v1/services?select=id&is_published=eq.true 450ms`
- `HEAD /rest/v1/places?select=id&is_published=eq.true 436ms`

**Home hero** (7 calls):

- `GET /auth/v1/user 206ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.334e4bb4-f40b-466e-b863-7d514cefd8f 281ms`
- `GET /rest/v1/hero_section?select=*&id=eq.1 248ms`
- `GET /rest/v1/page_content?select=data&key=eq.home_sections 251ms`
- `GET /rest/v1/gallery_items?select=image&is_published=eq.true&show_in_home_carousel=eq. 313ms`
- `GET /auth/v1/user 1492ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.334e4bb4-f40b-466e-b863-7d514cefd8f 205ms`

**Vehicles** (3 calls):

- `GET /auth/v1/user 275ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.334e4bb4-f40b-466e-b863-7d514cefd8f 197ms`
- `GET /rest/v1/vehicles?select=id%2Cis_published%2Cname%2Csort_order%2Cimage%2Ccate 203ms`

**Packages** (3 calls):

- `GET /auth/v1/user 187ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.334e4bb4-f40b-466e-b863-7d514cefd8f 200ms`
- `GET /rest/v1/packages?select=id%2Cis_published%2Ctitle%2Csort_order%2Cimage%2Ccat 203ms`

**Services** (3 calls):

- `GET /auth/v1/user 249ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.334e4bb4-f40b-466e-b863-7d514cefd8f 236ms`
- `GET /rest/v1/services?select=id%2Cis_published%2Ctitle%2Csort_order%2Cimage%2Ctag 205ms`

**Gallery** (4 calls):

- `GET /auth/v1/user 170ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.334e4bb4-f40b-466e-b863-7d514cefd8f 247ms`
- `GET /rest/v1/gallery_items?select=id%2Cis_published%2Ctitle%2Csort_order%2Cimage%2Ccat 204ms`
- `GET /rest/v1/page_content?select=data&key=eq.site_settings 199ms`

**Destinations** (3 calls):

- `GET /auth/v1/user 390ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.334e4bb4-f40b-466e-b863-7d514cefd8f 405ms`
- `GET /rest/v1/places?select=id%2Cis_published%2Cname%2Csort_order%2Cimage%2Ckick 633ms`

**About** (3 calls):

- `GET /auth/v1/user 278ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.334e4bb4-f40b-466e-b863-7d514cefd8f 301ms`
- `GET /rest/v1/page_content?select=data&key=eq.about 257ms`

**Images** (3 calls):

- `GET /auth/v1/user 177ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.334e4bb4-f40b-466e-b863-7d514cefd8f 291ms`
- `POST /storage/v1/object/list/media 407ms`

**Enquiries** (3 calls):

- `GET /auth/v1/user 288ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.334e4bb4-f40b-466e-b863-7d514cefd8f 398ms`
- `GET /rest/v1/enquiries?select=id%2Ccreated_at%2Csource%2Cname%2Cphone%2Cemail%2Cse 511ms`

**Contact** (5 calls):

- `GET /auth/v1/user 189ms`
- `GET /rest/v1/admin_users?select=email&user_id=eq.334e4bb4-f40b-466e-b863-7d514cefd8f 299ms`
- `GET /rest/v1/page_content?select=data&key=eq.contact 217ms`
- `GET /rest/v1/page_content?select=data&key=eq.site_settings 307ms`
- `GET /rest/v1/contact_info?select=*&id=eq.1 313ms`

## Causes found

Checked against the brief's list, from these measurements and the code:

| Suspect | Finding |
| --- | --- |
| Images loaded at full size | **Main cause of slow loads.** Every admin page loaded the 1.5 MB original logo for a 34 px slot and again as the favicon (the 1474 KB in every row above). List thumbnails, the Images page and image-field previews used the original files: Packages 5.9 MB, About 4.4 MB, Images 22 s to finish on Fast 4G, Gallery 16 s. |
| Repeated sign-in checks | Every navigation: the middleware asked Supabase Auth (getUser), then the page asked again (getUser), then read admin_users after it, one after the other. That is three round trips (about 200–300 ms each from here) before any page data. The panel layout and the page each call requireAdmin, but Next.js already shares identical GET requests within one render, so that pair cost one round trip, not two. |
| Waterfalls | The Gallery list loaded its cover only after its rows. The sign-in check and the admin_users read ran one after the other. |
| No pagination | The Vehicles, Packages, Services, Gallery, Destinations and Reviews lists loaded every row; Images listed up to 500 files. Enquiries was already paginated. |
| Live preview eager | The preview request (with its own sign-in check) started as soon as the page loaded, even off screen. On Home hero it was the slowest call (1.5 s). |
| Big JavaScript | No: 110–121 KB gzipped per admin page, under the 200 KB target. |
| Slow queries / indexes | No slow queries: each call is about 200–300 ms, which is the network round trip from this machine to Supabase. The lists already have (is_published, sort_order) indexes. |
| force-dynamic | Correct for signed-in pages (each one is per user); not a cause. |
| Region / pooling | supabase-js talks to Supabase over HTTPS (no database connection pool to tune). Each call pays one round trip from the server to the Supabase region: the host should run in the same region as the Supabase project. |
| Loading states | Present (the panel's loading screen); unchanged. |
| Cold starts | Not measurable locally (a warm `next start`). Check on the live host. |
